"use client";

import { useState } from "react";
import { Money } from "@/components/freedoms/money";
import { Button } from "@/components/ui/button";
import { PaystubKind } from "@/lib/freedoms/enums";
import { totalPaystubTaxes } from "@/lib/freedoms/paystub-math";
import { PaystubModal } from "./income-modal";
import type { MonthlyIncomeSummary, PaystubRow } from "./types";

const monthName = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const dateName = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
const kinds: Record<PaystubKind, string> = {
  [PaystubKind.Regular]: "Regular pay",
  [PaystubKind.Bonus]: "Bonus",
  [PaystubKind.Rsu]: "RSU",
  [PaystubKind.Correction]: "Correction",
  [PaystubKind.Final]: "Final pay",
};

export function IncomeGrid({
  rows,
  year,
  currency,
  monthly,
}: {
  rows: PaystubRow[];
  year: number;
  currency: string;
  monthly: MonthlyIncomeSummary[];
}) {
  const [editor, setEditor] = useState<PaystubRow | null | undefined>();
  const byMonth = Map.groupBy(rows, (row) => row.payDate.slice(0, 7));
  return (
    <section aria-label="Paystubs" className="min-w-0 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-xl font-semibold">Paystubs</h3>
        <Button onClick={() => setEditor(null)}>Add paystub</Button>
      </header>
      {rows.length === 0 ? (
        <p className="daybreak-panel p-5 text-sm text-[color:var(--color-ink-soft)]">
          No paystubs for {year}. Add one to see your take-home pay and tax totals.
        </p>
      ) : (
        <div className="space-y-5">
          {[...monthly].reverse().map((month) => (
            <section key={month.month} className="border-t border-[color:var(--color-border)] pt-3">
              <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-2">
                <h4 className="font-display font-semibold">
                  {monthName.format(new Date(month.month + "T00:00:00Z"))}
                </h4>
                <p className="text-sm text-[color:var(--color-ink-soft)] tabular-nums">
                  {month.count} {month.count === 1 ? "paystub" : "paystubs"} · Take-home{" "}
                  <Money value={month.net} currency={currency} />
                </p>
              </header>
              <ul className="divide-y divide-[color:var(--color-border)]">
                {byMonth.get(month.month.slice(0, 7))?.map((row) => (
                  <PaystubEntry
                    key={row.id}
                    row={row}
                    currency={currency}
                    onEdit={() => setEditor(row)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {editor !== undefined ? (
        <PaystubModal
          key={editor?.id ?? "new"}
          open
          onClose={() => setEditor(undefined)}
          row={editor}
          year={year}
          currency={currency}
        />
      ) : null}
    </section>
  );
}

function PaystubEntry({
  row,
  currency,
  onEdit,
}: {
  row: PaystubRow;
  currency: string;
  onEdit: () => void;
}) {
  const date = dateName.format(new Date(row.payDate + "T00:00:00Z"));
  return (
    <li className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2 py-3 sm:items-center">
      <button
        type="button"
        onClick={onEdit}
        className="min-h-11 min-w-0 rounded-sm text-left hover:underline"
        aria-label={`Edit ${row.employer ?? kinds[row.kind]} paystub dated ${date}`}
      >
        <span className="block font-medium [overflow-wrap:anywhere]">
          {row.employer ?? kinds[row.kind]}
        </span>
        <span className="text-sm text-[color:var(--color-ink-soft)]">
          {date}
          {row.employer ? ` · ${kinds[row.kind]}` : ""}
        </span>
      </button>
      <div className="self-center text-right tabular-nums">
        <p className="font-semibold">
          <Money value={row.net} currency={currency} />{" "}
          <span className="text-xs font-normal">net</span>
        </p>
        <p className="text-xs text-[color:var(--color-ink-soft)]">
          <Money value={row.gross} currency={currency} /> gross
        </p>
      </div>
      <details className="col-span-2 text-sm">
        <summary className="min-h-11 w-fit cursor-pointer py-2 text-[color:var(--color-ink-soft)]">
          Pay breakdown
        </summary>
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 pl-4 tabular-nums">
          <dt>Taxes withheld</dt>
          <dd className="text-right">
            <Money value={totalPaystubTaxes(row)} currency={currency} />
          </dd>
          <dt>Employer match</dt>
          <dd className="text-right">
            <Money value={row.employerMatch} currency={currency} />
          </dd>
          <dt>Effective tax rate</dt>
          <dd className="text-right">
            {row.gross > 0 ? `${((totalPaystubTaxes(row) / row.gross) * 100).toFixed(1)}%` : "—"}
          </dd>
        </dl>
      </details>
    </li>
  );
}
