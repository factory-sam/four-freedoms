import assert from "node:assert/strict";

export async function verifyIsoCalculations({ api, state, householdId, account, form }) {
  const accountId = "Active options";
  state.tables.financialAccounts.push(account(accountId, "iso_options"));
  const { isoOptionGrants: grants, isoOptionValuations: valuations } = state.tables;
  const grant = {
    id: "test-iso",
    householdId,
    accountId,
    label: "Test grant",
    totalShares: 1000,
    strikePrice: "2",
    grantDate: "2024-01-01",
    vestingStartDate: "2024-01-01",
    vestingSchedule: { type: "monthly", durationMonths: 10, cliffMonths: 0 },
    earlyExerciseAllowed: false,
    expirationDate: "2025-01-01",
  };
  grants.push(grant);
  const quote = (asOf, fmv) =>
    valuations.push({ id: asOf, asOf, fmv, sharePrice: null, householdId, accountId });
  const summary = async (asOf) =>
    (await api.listIsoOptionSummaries(householdId, asOf)).find(
      (row) => row.accountId === accountId,
    );
  const position = async (asOf) => (await summary(asOf)).grants[0];
  const record = (exerciseDate, shares, exercisePrice = "") =>
    api.addIsoOptionExercise(
      null,
      form({ grantId: grant.id, exerciseDate, shares, exercisePrice }),
    );

  quote("2024-01-01", "10");
  assert.equal((await record("2024-01-02", 100)).ok, false, "No early exercise");
  assert.equal((await record("2024-12-15", 100)).ok, true);
  assert.equal((await record("2024-12-15", 901)).ok, false, "Reject cumulative over-exercise");
  assert.equal((await record("2025-01-02", 1)).ok, false, "Reject exercise after expiry");
  assert.equal((await position("2025-01-01")).exercisableShares, 900);
  const expired = await position("2025-01-02");
  assert.deepEqual(
    [expired.exercisableShares, expired.optionIntrinsicValue, expired.totalValue],
    [0, 0, 1000],
  );
  assert.equal((await api.isoOptionAccountValues(householdId, "2025-01-02")).get(accountId), 1000);

  quote("2024-07-01", "12");
  const annual = (await api.listIsoOptionCompensationForYear(householdId, 2024)).compensation;
  assert.equal(annual, 9000, "Five vesting months at each of the two historical spreads");
  quote("2025-01-01", "20");
  assert.equal(
    (await api.listIsoOptionCompensationForYear(householdId, 2024)).compensation,
    annual,
  );
  const partialYear = await api.listIsoOptionCompensationForYear(householdId, 2024, "2024-07-15");
  assert.equal(partialYear.monthly.length, 7, "Future months do not appear as zeros");
  assert.equal(partialYear.monthly.at(-1).month, "2024-07-01");
  assert.equal(partialYear.monthly.at(-1).compensation, 1000);
  assert.equal(partialYear.compensation, 5000);
  assert.deepEqual(partialYear.vestingAccountIds, [accountId]);
  assert.equal(partialYear.monthly.at(-1).unpricedVestedShares, 0);
  const initialQuote = valuations.shift();
  const incomplete = await api.listIsoOptionCompensationForYear(householdId, 2024, "2024-07-15");
  assert.equal(incomplete.monthly[1].unpricedVestedShares, 100);
  assert.equal(incomplete.monthly.at(-1).unpricedVestedShares, 0);
  assert.equal(incomplete.compensation, 1000, "Only priced vesting contributes to the subtotal");
  valuations.unshift(initialQuote);
  const futureYear = await api.listIsoOptionCompensationForYear(householdId, 2025, "2024-07-15");
  assert.deepEqual(futureYear.monthly, []);
  assert.deepEqual(futureYear.accounts, []);

  grant.grantDate = "2024-06-01";
  grant.earlyExerciseAllowed = true;
  assert.deepEqual((await summary("2024-05-01")).grants, []);
  assert.equal((await summary("2024-05-01")).totalValue, 0);
  assert.equal((await record("2024-05-01", 1)).ok, false, "Reject exercise before grant");

  grant.grantDate = "2024-01-01";
  grant.vestingStartDate = "2024-01-31";
  assert.equal((await position("2024-02-28")).vestedShares, 0);
  assert.equal((await position("2024-02-29")).vestedShares, 100);
  assert.equal((await record("2024-02-01", 120, 3)).ok, true);
  const beforeVest = await position("2024-02-01");
  assert.equal(beforeVest.exerciseCost, 360);
  assert.equal(beforeVest.totalValue, 0, "No unvested share value even when already exercised");
  assert.equal(
    (await record("2024-11-01", 800)).ok,
    false,
    "A backdated exercise cannot exceed the later balance",
  );
  assert.equal(
    (await position("2024-02-29")).exercisedShareValue,
    1000,
    "Only 100 vested shares at $10, not the cost of the 20 unvested shares",
  );
  const mixed = await position("2024-03-31");
  assert.deepEqual(
    [mixed.exercisedShareValue, mixed.optionIntrinsicValue, mixed.totalValue],
    [1200, 640, 1840],
  );
  assert.equal((await api.isoOptionAccountValues(householdId, "2024-03-31")).get(accountId), 1840);
  const edit = form({ id: grant.id, label: grant.label, totalShares: 219, strikePrice: 2 });
  assert.equal((await api.updateIsoOptionGrant(null, edit)).ok, false);
  assert.equal((await position("2024-02-29")).totalShares, 1000);

  grant.vestingStartDate = "2024-01-01";
  grant.vestingSchedule = { type: "quarterly", durationMonths: 14, cliffMonths: 0 };
  assert.equal((await position("2025-02-28")).vestedShares, 800);
  assert.equal((await position("2025-03-01")).vestedShares, 1000);
  assert.equal((await position("2026-03-01")).vestedShares, 1000);

  grant.expirationDate = null;
  state.tables.isoOptionAccountDetails.push({
    accountId,
    householdId,
    employerRelationship: "former",
    employmentEndDate: "2025-03-10",
    postTerminationExerciseDays: 10,
  });
  assert.equal((await position("2025-03-20")).exercisableShares, 780);
  assert.equal((await position("2025-03-21")).exercisableShares, 0);
  assert.equal((await record("2025-03-21", 1)).ok, false);
  assert.equal((await record("2025-03-20", 780)).ok, true);
}
