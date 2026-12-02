import assert from "node:assert/strict";

export async function verifyStatementsPage({ api, state, month, last }) {
  const householdId = "statements-household";
  const render = (selectedMonth) =>
    api.renderStatements({ householdId, baseCurrency: "USD", selectedMonth });
  const older = api.shiftMonth(month, -2);
  const accountId = "Current employer equity";
  const grantId = "statement-grant";
  const account = (id, type, isArchived) => ({
    id,
    householdId,
    name: id,
    type,
    subtype: null,
    currency: "USD",
    isArchived,
  });
  state.tables.financialAccounts.push(
    account(accountId, "iso_options", false),
    account("Closed brokerage", "brokerage", true),
  );
  state.tables.monthlyStatements.push({
    id: "closed-brokerage-statement",
    householdId,
    accountId: "Closed brokerage",
    month: last,
    endingBalance: "100000",
    employeeContribution: "0",
    employerMatch: "0",
  });
  assert.doesNotMatch(await render(), /Closed brokerage|Current employer equity/);
  state.tables.isoOptionGrants.push({
    id: grantId,
    householdId,
    accountId,
    label: "Statement grant",
    grantDate: older,
    vestingStartDate: older,
    vestingSchedule: { type: "monthly", durationMonths: 2, cliffMonths: 0 },
    totalShares: 100,
    strikePrice: "2",
  });
  const valuation = {
    id: "statement-valuation",
    householdId,
    accountId,
    asOf: month,
    fmv: "10",
    sharePrice: null,
  };
  state.tables.isoOptionValuations.push(valuation);
  state.tables.isoOptionExercises.push({
    id: "statement-exercise",
    householdId,
    grantId,
    exerciseDate: month,
    shares: 25,
    exercisePrice: null,
    fmvAtExercise: null,
  });

  // Prior month is the latest saved month. Nothing is entered for this equity account.
  assert.equal((await api.listStatementMonths(householdId))[0], last);
  const currentPage = await render();
  assert.match(currentPage, /Current employer equity/);
  assert.match(currentPage, /\$850/); // 25 × $10 + 75 × ($10 − $2)
  assert.doesNotMatch(currentPage, /Closed brokerage/);
  assert.match(currentPage, /Totals reflect only available balances/);
  assert.match(currentPage, /Seed month/);
  const current = await api.computeMonthlyRollup(householdId, month);
  assert.equal(current.netWorth, 100850);
  assert.equal(current.rows.find((r) => r.accountId === accountId).gainUnavailable, true);
  assert.equal(
    (await api.getCompositionHistory(householdId, month, 2))
      .find((s) => s.klass === "investments")
      .points.at(-1).value,
    100850,
  );
  const historicalPage = await render(last);
  assert.match(historicalPage, /Current employer equity/);
  assert.match(historicalPage, /No valuation/);
  assert.doesNotMatch(historicalPage, /\$850|Closed brokerage/);
  assert.equal((await api.computeMonthlyRollup(householdId, last)).netWorth, 100000);

  // A valuation at strike establishes an actual zero, not missing data.
  state.tables.isoOptionValuations.push({ ...valuation, id: "at-strike", asOf: last, fmv: "2" });
  const pricedZeroPage = await render(last);
  assert.match(pricedZeroPage, /Current employer equity/);
  assert.doesNotMatch(pricedZeroPage, /No valuation/);
  assert.equal(
    (await api.computeMonthlyRollup(householdId, last)).rows.find((r) => r.accountId === accountId)
      .endingBalance,
    0,
  );
  return { current: currentPage, historical: historicalPage, zero: pricedZeroPage };
}
