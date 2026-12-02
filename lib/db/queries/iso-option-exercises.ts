import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  financialAccounts,
  isoOptionAccountDetails,
  isoOptionExercises,
  isoOptionGrants,
} from "@/lib/db/schema";
import { exerciseFits } from "@/lib/freedoms/iso-option-math";

type ExerciseEntry = {
  grantId: string;
  exerciseDate: string;
  shares: number;
  exercisePrice: number | null;
  fmvAtExercise: number | null;
  notes?: string;
};

type IsoTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function lockIsoGrant(tx: IsoTransaction, householdId: string, grantId: string) {
  return tx
    .select()
    .from(isoOptionGrants)
    .where(and(eq(isoOptionGrants.id, grantId), eq(isoOptionGrants.householdId, householdId)))
    .for("update");
}

function recordedExercises(tx: IsoTransaction, householdId: string, grantId: string) {
  return tx
    .select({ exerciseDate: isoOptionExercises.exerciseDate, shares: isoOptionExercises.shares })
    .from(isoOptionExercises)
    .where(
      and(eq(isoOptionExercises.grantId, grantId), eq(isoOptionExercises.householdId, householdId)),
    );
}

type GrantUpdate = Pick<
  typeof isoOptionGrants.$inferSelect,
  | "label"
  | "grantDate"
  | "vestingStartDate"
  | "vestingSchedule"
  | "earlyExerciseAllowed"
  | "expirationDate"
  | "totalShares"
  | "strikePrice"
>;

export function updateIsoGrantTerms(householdId: string, grantId: string, terms: GrantUpdate) {
  return db.transaction(async (tx) => {
    const [grant] = await lockIsoGrant(tx, householdId, grantId);
    if (!grant) return "ISO grant not found.";
    if (terms.totalShares < grant.totalShares) {
      const exercises = await recordedExercises(tx, householdId, grant.id);
      const exercisedShares = exercises.reduce((sum, exercise) => sum + exercise.shares, 0);
      if (terms.totalShares < exercisedShares)
        return "Grant shares cannot be below recorded exercises.";
    }
    await tx
      .update(isoOptionGrants)
      .set({ ...terms, updatedAt: new Date() })
      .where(and(eq(isoOptionGrants.id, grant.id), eq(isoOptionGrants.householdId, householdId)));
    return null;
  });
}

export function recordIsoOptionExercise(householdId: string, entry: ExerciseEntry) {
  return db.transaction(async (tx) => {
    // Serialize writes on the grant so two entries cannot spend the same options.
    const [grant] = await lockIsoGrant(tx, householdId, entry.grantId);
    if (!grant) return "ISO grant not found.";

    const [account] = await tx
      .select({
        id: financialAccounts.id,
        employerRelationship: isoOptionAccountDetails.employerRelationship,
        employmentEndDate: isoOptionAccountDetails.employmentEndDate,
        postTerminationExerciseDays: isoOptionAccountDetails.postTerminationExerciseDays,
      })
      .from(financialAccounts)
      .leftJoin(
        isoOptionAccountDetails,
        and(
          eq(isoOptionAccountDetails.accountId, financialAccounts.id),
          eq(isoOptionAccountDetails.householdId, householdId),
        ),
      )
      .where(
        and(
          eq(financialAccounts.id, grant.accountId),
          eq(financialAccounts.householdId, householdId),
          eq(financialAccounts.isArchived, false),
          or(
            eq(financialAccounts.type, "iso_options"),
            and(eq(financialAccounts.type, "equity_comp"), eq(financialAccounts.subtype, "iso")),
          ),
        ),
      );
    if (!account) return "ISO account not found or archived.";

    const [legacy] = await tx
      .select()
      .from(isoOptionGrants)
      .where(
        and(
          eq(isoOptionGrants.accountId, grant.accountId),
          eq(isoOptionGrants.householdId, householdId),
        ),
      )
      .orderBy(isoOptionGrants.grantDate, isoOptionGrants.label, isoOptionGrants.id)
      .limit(1);
    const employer = {
      employerRelationship:
        account.employerRelationship ?? legacy?.employerRelationship ?? "current",
      employmentEndDate: account.employerRelationship
        ? account.employmentEndDate
        : (legacy?.employmentEndDate ?? null),
      postTerminationExerciseDays:
        account.postTerminationExerciseDays ?? legacy?.postTerminationExerciseDays ?? 90,
    };
    const existing = await recordedExercises(tx, householdId, grant.id);
    if (!exerciseFits(grant, employer, existing, entry)) {
      return "Exercise exceeds the shares available on this date or conflicts with a later exercise.";
    }

    await tx.insert(isoOptionExercises).values({
      id: randomUUID(),
      householdId,
      ...entry,
      exercisePrice: entry.exercisePrice?.toFixed(6) ?? null,
      fmvAtExercise: entry.fmvAtExercise?.toFixed(6) ?? null,
    });
    return null;
  });
}
