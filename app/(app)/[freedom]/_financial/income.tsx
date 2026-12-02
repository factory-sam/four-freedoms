import Link from "next/link";
import { listPaystubsForYear } from "@/lib/db/queries/statements";
import { listAccounts, toNumber } from "@/lib/db/queries/financial";
import { listIsoOptionCompensationForYear } from "@/lib/db/queries/iso-options";
import { PaystubKind } from "@/lib/freedoms/enums";
import { totalPaystubTaxes } from "@/lib/freedoms/paystub-math";
import { Money } from "@/components/freedoms/money";
import { TabNav, TabNavLink } from "@/components/ui/tab-nav";
import { IncomeGrid } from "./income-grid";
import { IncomeEquity } from "./income-equity";
import type { MonthlyIncomeSummary, PaystubRow } from "./types";

function incomeHref(view: string, year: number) {
  return `/financial/income?view=${view}&year=${year}`;
}

export async function FinancialIncomeTab({
  householdId,
  baseCurrency,
  selectedYear,
  selectedView,
}: {
  householdId: string;
  baseCurrency: string;
  selectedYear?: string;
  selectedView?: string;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const year =
    selectedYear && /^\d{4}$/.test(selectedYear) ? Number(selectedYear) : Number(today.slice(0, 4));
  const view = selectedView === "equity" ? "equity" : "pay";
  const [paystubs, equity, accounts] = await Promise.all([
    listPaystubsForYear(householdId, year),
    listIsoOptionCompensationForYear(householdId, year, today),
    listAccounts(householdId, { includeArchived: true }),
  ]);
  const rows = paystubs.map(toPaystubRow);
  const totals = totalRows(rows);
  const accountCurrencies = new Map(accounts.map((account) => [account.id, account.currency]));
  const mixedCurrency = equity.vestingAccountIds.some(
    (accountId) => accountCurrencies.get(accountId) !== baseCurrency,
  );
  const missingPrice = equity.monthly.some((month) => month.unpricedVestedShares > 0);
  const period = year === Number(today.slice(0, 4)) ? `${year} year to date` : String(year);
  const recordedPay = rows.filter((row) => row.payDate <= today);
  const gross = recordedPay.reduce((sum, row) => sum + row.gross + row.employerMatch, 0);

  return (
    <div className="min-w-0 space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--color-border)] pb-4">
        <div className="space-y-3">
          <h2 className="font-display text-3xl tracking-tight">Income</h2>
          <TabNav aria-label="Income views">
            <TabNavLink href={incomeHref("pay", year)} active={view === "pay"}>
              Pay
            </TabNavLink>
            <TabNavLink href={incomeHref("equity", year)} active={view === "equity"}>
              Equity
            </TabNavLink>
          </TabNav>
        </div>
        <nav aria-label="Income year" className="flex items-center gap-2 tabular-nums">
          <Link
            className="daybreak-button inline-grid size-11 place-items-center"
            href={incomeHref(view, year - 1)}
            aria-label={`Show ${year - 1}`}
          >
            ←
          </Link>
          <span className="font-display text-lg">{year}</span>
          <Link
            className="daybreak-button inline-grid size-11 place-items-center"
            href={incomeHref(view, year + 1)}
            aria-label={`Show ${year + 1}`}
          >
            →
          </Link>
        </nav>
      </header>
      <CompensationSummary
        period={period}
        currency={baseCurrency}
        pay={recordedPay.length > 0 ? gross : null}
        equity={equity.compensation}
        hasVesting={equity.vestingAccountIds.length > 0}
        mixedCurrency={mixedCurrency}
        missingPrice={missingPrice}
      />
      {view === "equity" ? (
        <IncomeEquity
          householdId={householdId}
          today={today}
          currency={baseCurrency}
          accounts={accounts}
          compensation={equity}
          mixedCurrency={mixedCurrency}
        />
      ) : (
        <PayView rows={rows} year={year} currency={baseCurrency} totals={totals} />
      )}
    </div>
  );
}

function CompensationSummary({
  period,
  currency,
  pay,
  equity,
  hasVesting,
  mixedCurrency,
  missingPrice,
}: {
  period: string;
  currency: string;
  pay: number | null;
  equity: number;
  hasVesting: boolean;
  mixedCurrency: boolean;
  missingPrice: boolean;
}) {
  const equityValue = mixedCurrency || missingPrice ? null : hasVesting ? equity : 0;
  const total =
    equityValue === null || (pay === null && !hasVesting) ? null : (pay ?? 0) + equityValue;
  return (
    <section
      aria-label={`Compensation summary for ${period}`}
      className="daybreak-panel space-y-3 p-5 sm:p-6"
    >
      <h3 className="font-display text-lg font-semibold">Compensation summary · {period}</h3>
      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Estimated total compensation", value: total, primary: true },
          { label: "Gross pay + employer match", value: pay },
          { label: "Equity vested (estimated)", value: hasVesting ? equityValue : null },
        ].map(({ label, value, primary }) => (
          <div key={label} className="border-t border-[color:var(--color-border)] pt-2">
            <dt className="text-sm text-[color:var(--color-ink-soft)]">{label}</dt>
            <dd
              className={
                primary
                  ? "font-display text-2xl font-semibold tabular-nums"
                  : "font-display text-lg tabular-nums"
              }
            >
              <Money value={value} currency={currency} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-[color:var(--color-ink-soft)]">
        {mixedCurrency
          ? "Equity vested in a different or unknown currency, so a combined total is unavailable."
          : missingPrice
            ? "Some options vested without a valuation for that month, so a combined total is unavailable."
            : "Based on recorded pay and equity vested in this period, not take-home pay or the current value of holdings."}
      </p>
    </section>
  );
}

function PayView({
  rows,
  year,
  currency,
  totals,
}: {
  rows: PaystubRow[];
  year: number;
  currency: string;
  totals: ReturnType<typeof totalRows>;
}) {
  const items = [
    { label: "Gross pay", value: totals.gross },
    { label: "Taxes withheld", value: totals.taxes },
    { label: "Employer match", value: totals.employerMatch },
  ];
  return (
    <div className="space-y-8">
      {rows.length > 0 ? (
        <section
          aria-label={`Pay summary for ${year}`}
          className="daybreak-panel grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:p-6"
        >
          <div>
            <p className="text-sm text-[color:var(--color-ink-soft)]">Take-home pay · {year}</p>
            <p className="font-display text-3xl font-semibold tabular-nums">
              <Money value={totals.net} currency={currency} />
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {items.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-sm text-[color:var(--color-ink-soft)]">{label}</dt>
                <dd className="tabular-nums">
                  <Money value={value} currency={currency} />
                </dd>
              </div>
            ))}
            <div>
              <dt className="text-sm text-[color:var(--color-ink-soft)]">Effective tax rate</dt>
              <dd className="tabular-nums">
                {totals.gross > 0 ? `${((totals.taxes / totals.gross) * 100).toFixed(1)}%` : "—"}
              </dd>
            </div>
          </dl>
        </section>
      ) : null}
      <IncomeGrid
        key={year}
        rows={rows}
        year={year}
        currency={currency}
        monthly={buildMonthly(rows)}
      />
    </div>
  );
}

function toPaystubRow(p: Awaited<ReturnType<typeof listPaystubsForYear>>[number]): PaystubRow {
  return {
    id: p.id,
    payDate: p.payDate as unknown as string,
    kind: p.kind as PaystubKind,
    employer: p.employer,
    gross: toNumber(p.gross),
    federalIncomeTax: toNumber(p.federalIncomeTax),
    socialSecurity: toNumber(p.socialSecurity),
    medicare: toNumber(p.medicare),
    additionalMedicare: toNumber(p.additionalMedicare),
    benefits: toNumber(p.benefits),
    otherIncome: toNumber(p.otherIncome),
    net: toNumber(p.net),
    employee401k: toNumber(p.employee401k),
    employeeRoth401k: toNumber(p.employeeRoth401k),
    employerMatch: toNumber(p.employerMatch),
    hsa: toNumber(p.hsa),
    otherPretax: toNumber(p.otherPretax),
    otherPosttax: toNumber(p.otherPosttax),
    stateTaxes: p.stateTaxes,
    netOverridden: p.netOverridden,
    notes: p.notes,
  };
}

function buildMonthly(rows: PaystubRow[]): MonthlyIncomeSummary[] {
  const byMonth = new Map<string, MonthlyIncomeSummary>();
  for (const row of rows) {
    const month = row.payDate.slice(0, 7) + "-01";
    const current = byMonth.get(month) ?? {
      month,
      count: 0,
      gross: 0,
      net: 0,
      taxes: 0,
      effectiveTax: 0,
    };
    current.count += 1;
    current.gross += row.gross;
    current.net += row.net;
    current.taxes += totalRowTaxes(row);
    current.effectiveTax = current.gross > 0 ? (current.taxes / current.gross) * 100 : 0;
    byMonth.set(month, current);
  }
  return [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
}

function totalRows(rows: PaystubRow[]) {
  return rows.reduce(
    (sum, row) => ({
      gross: sum.gross + row.gross,
      net: sum.net + row.net,
      taxes: sum.taxes + totalRowTaxes(row),
      employerMatch: sum.employerMatch + row.employerMatch,
    }),
    { gross: 0, net: 0, taxes: 0, employerMatch: 0 },
  );
}

function totalRowTaxes(row: PaystubRow): number {
  return totalPaystubTaxes(row);
}
