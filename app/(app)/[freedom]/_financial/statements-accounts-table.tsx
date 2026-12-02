import type { MonthlyRollup } from "@/lib/freedoms/types";
import { acceptsContribution, acceptsEmployerMatch } from "@/lib/freedoms/account-subtypes";
import { AccountClass } from "@/lib/freedoms/enums";
import { Money } from "@/components/freedoms/money";

export function StatementsAccountsTable({
  rollup,
  currency,
  monthLabel,
}: {
  rollup: MonthlyRollup;
  currency: string;
  monthLabel: string;
}) {
  // Group by klass for editorial readability.
  const order = [
    AccountClass.Cash,
    AccountClass.Investments,
    AccountClass.Equity,
    AccountClass.Debt,
    AccountClass.Other,
  ] as const;
  // Keep archive history in the rollup, not in the visible account list.
  const visibleRows = rollup.rows.filter(
    (r) => !r.isArchived && (r.endingBalance !== 0 || r.vestedEquity),
  );
  if (visibleRows.length === 0) return null;
  const groups = order
    .map((klass) => ({
      klass,
      rows: visibleRows.filter((r) => r.klass === klass),
    }))
    .filter((g) => g.rows.length > 0);

  // Section-wide decision so column widths stay aligned across groups: only
  // render Match if at least one visible row this month is eligible.
  const showMatchCol = visibleRows.some((r) => acceptsEmployerMatch(r.type, r.subtype));
  const cols = showMatchCol
    ? "grid-cols-[1.4fr_1fr_1fr_1fr_1.4fr]"
    : "grid-cols-[1.4fr_1fr_1fr_1.4fr]";

  return (
    <section className="flex flex-col gap-4">
      <h3 className="font-sans text-xs tracking-normal text-[color:var(--color-ink-soft)]">
        Accounts · {monthLabel}
      </h3>

      <div className="flex flex-col gap-6">
        {groups.map((g) => {
          return (
            <div key={g.klass} className="flex flex-col gap-1">
              <div
                className={`grid ${cols} gap-3 border-b border-[color:var(--color-border)] pb-1 text-xs text-[color:var(--color-ink-soft)]`}
              >
                <span>{g.klass}</span>
                <span className="text-right">Ending</span>
                <span className="text-right">Contribution</span>
                {showMatchCol ? <span className="text-right">Match</span> : null}
                <span className="text-right">Gain · flags</span>
              </div>
              {g.rows.map((r) => (
                <div
                  key={r.accountId}
                  className={`grid ${cols} gap-3 border-b border-dashed border-[color:var(--color-border)] py-2 text-sm`}
                >
                  <div className="flex flex-col">
                    <span className="font-display">{r.accountName}</span>
                    {r.subtype ? (
                      <span className="font-sans text-xs tracking-normal text-[color:var(--color-ink-soft)]">
                        {r.subtype.replace(/_/g, " ")}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-right tabular-nums">
                    {r.vestedEquity === "unpriced" ? (
                      "No valuation"
                    ) : (
                      <Money value={r.endingBalance} currency={currency} fractionDigits={0} />
                    )}
                  </span>
                  <span className="text-right tabular-nums">
                    {acceptsContribution(r.type) ? (
                      <Money
                        value={r.employeeContribution}
                        currency={currency}
                        fractionDigits={0}
                      />
                    ) : (
                      <span className="text-[color:var(--color-ink-soft)]">—</span>
                    )}
                  </span>
                  {showMatchCol ? (
                    <span className="text-right tabular-nums">
                      {acceptsEmployerMatch(r.type, r.subtype) ? (
                        <Money value={r.employerMatch} currency={currency} fractionDigits={0} />
                      ) : (
                        <span className="text-[color:var(--color-ink-soft)]">—</span>
                      )}
                    </span>
                  ) : null}
                  <div className="flex flex-col items-end gap-1 tabular-nums">
                    <span
                      className={
                        r.gain >= 0
                          ? "font-display text-[color:var(--color-freedom-financial,#065f46)]"
                          : "font-display text-[color:var(--color-accent-warning,#9a3412)]"
                      }
                    >
                      {r.gainUnavailable ? (
                        "—"
                      ) : (
                        <>
                          {r.gain >= 0 ? "+" : ""}
                          <Money value={r.gain} currency={currency} fractionDigits={0} />
                        </>
                      )}
                    </span>
                    {r.flags.length > 0 ? (
                      <span className="flex flex-wrap justify-end gap-1">
                        {r.flags.map((f, i) => (
                          <span
                            key={`${f.kind}:${i}`}
                            title={`expected ${f.expected.toFixed(2)} · actual ${f.actual.toFixed(
                              2,
                            )} · Δ ${f.delta.toFixed(2)}`}
                            className="font-sans text-xs tracking-normal text-[color:var(--color-accent-warning,#9a3412)]"
                          >
                            ⚠ {labelFlag(f.kind)}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function labelFlag(kind: string): string {
  switch (kind) {
    case "balance_drift":
      return "balance";
    case "contribution_drift":
      return "contrib";
    case "paystub_match_drift":
      return "match";
    default:
      return kind;
  }
}
