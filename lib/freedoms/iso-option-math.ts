import type { IsoEmployerTerms, IsoGrantTerms } from "./types";

export function employmentEnd(terms: IsoEmployerTerms): string | null {
  return terms.employerRelationship === "former" ? terms.employmentEndDate : null;
}

export function postTerminationDeadline(terms: IsoEmployerTerms): string | null {
  const end = employmentEnd(terms);
  if (!end) return null;
  const deadline = new Date(`${end}T00:00:00Z`);
  deadline.setUTCDate(deadline.getUTCDate() + terms.postTerminationExerciseDays);
  return deadline.toISOString().slice(0, 10);
}

export function hasGranted(grant: IsoGrantTerms, asOf: string): boolean {
  return grant.grantDate === null || grant.grantDate <= asOf;
}

export function vestedShares(grant: IsoGrantTerms, employer: IsoEmployerTerms, asOf: string) {
  if (!hasGranted(grant, asOf) || !grant.vestingStartDate) return 0;
  const end = employmentEnd(employer);
  const vestingAsOf = end && end < asOf ? end : asOf;
  if (vestingAsOf < grant.vestingStartDate) return 0;
  const elapsed = elapsedMonths(grant.vestingStartDate, vestingAsOf);
  const { type, durationMonths, cliffMonths } = grant.vestingSchedule;
  if (elapsed >= durationMonths) return grant.totalShares;
  if (elapsed < cliffMonths) return 0;
  const interval = type === "annual" ? 12 : type === "quarterly" ? 3 : 1;
  const tranches = Math.ceil(durationMonths / interval);
  return Math.floor((grant.totalShares * Math.floor(elapsed / interval)) / tranches);
}

function elapsedMonths(start: string, asOf: string): number {
  const [startYear, startMonth, startDay] = start.split("-").map(Number);
  const [endYear, endMonth, endDay] = asOf.split("-").map(Number);
  const lastDay = new Date(`${asOf.slice(0, 7)}-01T00:00:00Z`);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  const anniversaryDay = Math.min(startDay!, lastDay.getUTCDate());
  return (
    (endYear! - startYear!) * 12 + endMonth! - startMonth! - (endDay! < anniversaryDay ? 1 : 0)
  );
}

export function exerciseWindowExpired(
  grant: IsoGrantTerms,
  employer: IsoEmployerTerms,
  asOf: string,
) {
  const deadline = postTerminationDeadline(employer);
  return (
    (grant.expirationDate !== null && asOf > grant.expirationDate) ||
    (deadline !== null && asOf > deadline)
  );
}

export function exerciseLimit(grant: IsoGrantTerms, employer: IsoEmployerTerms, asOf: string) {
  if (!hasGranted(grant, asOf) || exerciseWindowExpired(grant, employer, asOf)) return 0;
  const end = employmentEnd(employer);
  return grant.earlyExerciseAllowed && (!end || asOf <= end)
    ? grant.totalShares
    : vestedShares(grant, employer, asOf);
}

export function exerciseFits(
  grant: IsoGrantTerms,
  employer: IsoEmployerTerms,
  existing: { exerciseDate: string; shares: number }[],
  proposed: { exerciseDate: string; shares: number },
) {
  const ordered = [...existing, proposed].sort((a, b) =>
    a.exerciseDate.localeCompare(b.exerciseDate),
  );
  let exercised = 0;
  return ordered.every(({ exerciseDate, shares }) => {
    exercised += shares;
    return (
      exerciseDate < proposed.exerciseDate ||
      exercised <= exerciseLimit(grant, employer, exerciseDate)
    );
  });
}

export function exercisePosition(
  exercises: { shares: number; exercisePrice: string | null }[],
  totalShares: number,
  vested: number,
  strike: number,
) {
  let exercisedShares = 0;
  let exerciseCost = 0;
  let ownedUnvestedCost = 0;
  for (const exercise of exercises) {
    const price = exercise.exercisePrice === null ? strike : Number(exercise.exercisePrice);
    exerciseCost += exercise.shares * price;
    const next = Math.min(totalShares, exercisedShares + exercise.shares);
    // Assign vesting to the earliest lots first.
    ownedUnvestedCost += (next - Math.max(exercisedShares, Math.min(vested, next))) * price;
    exercisedShares = next;
  }
  return { exercisedShares, exerciseCost, ownedUnvestedCost };
}
