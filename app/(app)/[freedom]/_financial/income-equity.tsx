import Link from "next/link";
import { Money } from "@/components/freedoms/money";
import type { listAccounts } from "@/lib/db/queries/financial";
import { listIsoOptionSummaries } from "@/lib/db/queries/iso-options";
import type { IsoOptionAccountSummary, IsoOptionYearCompensation } from "@/lib/db/queries/types";
import { IsoOptionsPanel } from "./iso-options-panel";

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const dateLabel = (date: string) => dateFormat.format(new Date(date + "T00:00:00Z"));

export async function IncomeEquity({
  householdId,
  today,
  currency,
  accounts,
  compensation,
  mixedCurrency,
}: {
  householdId: string;
  today: string;
  currency: string;
  accounts: Awaited<ReturnType<typeof listAccounts>>;
  compensation: IsoOptionYearCompensation;
  mixedCurrency: boolean;
}) {
  const holdings = await listIsoOptionSummaries(householdId, today);
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  return (
    <div className="space-y-8">
      <section aria-label="Current equity holdings" className="space-y-4">
        <header>
          <h3 className="font-display text-xl font-semibold">Current equity holdings</h3>
          <p className="text-sm text-[color:var(--color-ink-soft)]">
            Share counts as of {dateLabel(today)}. The year filter applies to vesting below.
          </p>
        </header>
        {holdings.length > 0 ? (
          holdings.map((holding) => {
            const account = accountsById.get(holding.accountId);
            const accountCurrency = account?.currency ?? currency;
            return (
              <article
                key={holding.accountId}
                id={`equity-${holding.accountId}`}
                className="daybreak-panel min-w-0 space-y-5 p-4 sm:p-6"
              >
                <HoldingBreakdown holding={holding} currency={accountCurrency} />
                <IsoOptionsPanel
                  summary={holding}
                  currency={accountCurrency}
                  readOnly={!account || account.isArchived}
                />
              </article>
            );
          })
        ) : (
          <div className="daybreak-panel space-y-2 p-5 text-sm">
            <p>
              No ISO accounts yet. Add an equity compensation account with the ISO subtype to track
              grants and exercises.
            </p>
            <Link
              href="/financial/accounts"
              className="inline-flex min-h-11 items-center underline underline-offset-4"
            >
              Go to Accounts
            </Link>
          </div>
        )}
      </section>
      {holdings.length > 0 ? (
        <VestingLedger
          compensation={compensation}
          currency={currency}
          mixedCurrency={mixedCurrency}
        />
      ) : null}
    </div>
  );
}

function HoldingBreakdown({
  holding,
  currency,
}: {
  holding: IsoOptionAccountSummary;
  currency: string;
}) {
  const price = holding.latestSharePrice ?? holding.latestFmv;
  const priceDate = holding.latestValuationDate;
  const lines = [
    {
      label: "Vested shares you own",
      shares: holding.ownedVestedShares,
      value: holding.exercisedShareValue,
    },
    {
      label: "Vested options not exercised",
      shares: holding.outstandingVestedShares,
      value: holding.optionIntrinsicValue,
    },
  ];
  return (
    <div className="grid gap-4 border-b border-[color:var(--color-border)] pb-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <div className="min-w-0">
        <h4 className="font-display text-lg font-semibold [overflow-wrap:anywhere]">
          {holding.accountName}
        </h4>
        <p className="mt-3 text-sm text-[color:var(--color-ink-soft)]">Estimated vested value</p>
        <p className="font-display text-3xl font-semibold tabular-nums">
          <Money value={price === null ? null : holding.totalValue} currency={currency} />
        </p>
        <p className="mt-1 text-sm text-[color:var(--color-ink-soft)]">
          {priceDate ? (
            <>
              Price: <Money value={price} currency={currency} fractionDigits={2} /> per share ·{" "}
              {dateLabel(priceDate)}
            </>
          ) : (
            "Add a valuation to estimate what these holdings are worth."
          )}
        </p>
      </div>
      <div className="min-w-0">
        <dl className="divide-y divide-[color:var(--color-border)] text-sm">
          {lines.map(({ label, shares, value }) => (
            <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-2">
              <dt>
                {label}
                <span className="block text-xs text-[color:var(--color-ink-soft)]">
                  {shares.toLocaleString()} shares
                </span>
              </dt>
              <dd className="text-right font-medium tabular-nums">
                <Money value={price === null ? null : value} currency={currency} />
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs text-[color:var(--color-ink-soft)]">
          Options are valued after strike. The total excludes unvested shares and does not deduct
          exercise costs already paid.
        </p>
      </div>
    </div>
  );
}

function VestingLedger({
  compensation,
  currency,
  mixedCurrency,
}: {
  compensation: IsoOptionYearCompensation;
  currency: string;
  mixedCurrency: boolean;
}) {
  const { year, monthly } = compensation;
  const latest = monthly.at(-1);
  return (
    <section aria-label={`Vesting compensation for ${year}`} className="space-y-3">
      <h3 className="font-display text-xl font-semibold">Vesting compensation · {year}</h3>
      <p className="text-sm text-[color:var(--color-ink-soft)]">
        Estimated non-cash compensation, separate from pay. Each month uses the latest price
        available at its close, or today for the current month.
      </p>
      {mixedCurrency ? (
        <p className="text-sm">A combined vesting estimate isn’t available across currencies.</p>
      ) : latest ? (
        <div className="daybreak-panel p-4 sm:p-5">
          <dl className="grid grid-cols-2 gap-3 tabular-nums">
            <div>
              <dt className="text-sm">Period total</dt>
              <dd className="text-xl font-semibold">
                <Money
                  value={
                    monthly.some((entry) => entry.unpricedVestedShares > 0)
                      ? null
                      : compensation.compensation
                  }
                  currency={currency}
                />
              </dd>
            </div>
            <div>
              <dt className="text-sm">
                {monthFormat.format(new Date(latest.month + "T00:00:00Z"))}
              </dt>
              <dd className="text-xl font-semibold">
                <Money
                  value={latest.unpricedVestedShares > 0 ? null : latest.compensation}
                  currency={currency}
                />
              </dd>
            </div>
          </dl>
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer py-3 text-sm">
              Monthly vesting estimates
            </summary>
            <dl className="divide-y divide-[color:var(--color-border)] text-sm tabular-nums">
              {monthly.map((entry) => (
                <div key={entry.month} className="flex justify-between gap-3 py-2">
                  <dt>{monthFormat.format(new Date(entry.month + "T00:00:00Z"))}</dt>
                  <dd>
                    <Money
                      value={entry.unpricedVestedShares > 0 ? null : entry.compensation}
                      currency={currency}
                    />
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        </div>
      ) : (
        <p className="text-sm">No elapsed months in {year}.</p>
      )}
    </section>
  );
}
