"use client";

import { useState } from "react";
import { Money } from "@/components/freedoms/money";
import { Button } from "@/components/ui/button";
import type { IsoOptionAccountSummary } from "@/lib/db/queries/types";
import {
  AccountDetailsForm,
  GrantCreateForm,
  GrantEditForm,
  ValuationForm,
  ExerciseForm,
  ValuationList,
} from "./iso-option-forms";

type IsoActionMode = "grant" | "valuation" | "exercise";

export function IsoOptionsPanel({
  summary,
  currency,
  readOnly,
}: {
  summary: IsoOptionAccountSummary;
  currency: string;
  readOnly: boolean;
}) {
  const [mode, setMode] = useState<IsoActionMode | null>(null);
  const { grants, valuations } = summary;
  return (
    <div className="space-y-4">
      {readOnly ? (
        <p className="text-sm text-[color:var(--color-ink-soft)]">Archived account · read only</p>
      ) : (
        <>
          <div aria-label="Equity entry actions" className="flex flex-wrap gap-2">
            <Button
              variant={mode === "valuation" ? "primary" : "default"}
              aria-expanded={mode === "valuation"}
              onClick={() => setMode(mode === "valuation" ? null : "valuation")}
            >
              Add valuation
            </Button>
            <Button
              variant={mode === "exercise" ? "primary" : "default"}
              disabled={!grants.length}
              aria-expanded={mode === "exercise"}
              onClick={() => setMode(mode === "exercise" ? null : "exercise")}
            >
              Record exercise
            </Button>
            <Button
              variant={mode === "grant" ? "primary" : "default"}
              aria-expanded={mode === "grant"}
              onClick={() => setMode(mode === "grant" ? null : "grant")}
            >
              Add grant
            </Button>
          </div>
          {mode ? (
            <div className="daybreak-inset p-4">
              {mode === "grant" ? <GrantCreateForm accountId={summary.accountId} /> : null}
              {mode === "valuation" ? <ValuationForm accountId={summary.accountId} /> : null}
              {mode === "exercise" ? <ExerciseForm grants={grants} /> : null}
            </div>
          ) : null}
        </>
      )}
      {grants.length === 0 ? (
        <p className="text-sm text-[color:var(--color-ink-soft)]">No grants recorded.</p>
      ) : (
        <ul aria-label="Grants" className="divide-y divide-[color:var(--color-border)]">
          {grants.map((grant) => (
            <li key={grant.id}>
              <GrantDetails grant={grant} currency={currency} readOnly={readOnly} />
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-2 border-t border-[color:var(--color-border)] pt-2">
        {valuations.length > 0 ? (
          <details>
            <summary className="min-h-11 cursor-pointer py-3 text-sm">Valuation history</summary>
            <ValuationList valuations={valuations} currency={currency} />
          </details>
        ) : null}
        {!readOnly ? (
          <AccountDetailsForm
            accountId={summary.accountId}
            accountName={summary.accountName}
            summary={summary}
          />
        ) : null}
      </div>
    </div>
  );
}

function GrantDetails({
  grant,
  currency,
  readOnly,
}: {
  grant: IsoOptionAccountSummary["grants"][number];
  currency: string;
  readOnly: boolean;
}) {
  const details = [
    ["Granted shares", grant.totalShares.toLocaleString()],
    ["Vested shares", grant.vestedShares.toLocaleString()],
    ["Owned vested", grant.ownedVestedShares.toLocaleString()],
    ["Owned unvested", grant.ownedUnvestedShares.toLocaleString()],
    ["Vested options remaining", grant.outstandingVestedShares.toLocaleString()],
    ["Exercisable", grant.exercisableShares.toLocaleString()],
    ["Forfeited", grant.forfeitedShares.toLocaleString()],
    ["Strike per share", <Money key="strike" value={grant.strikePrice} currency={currency} />],
    ["Exercise cost paid", <Money key="cost" value={grant.exerciseCost} currency={currency} />],
    [
      "Value of vested shares owned",
      <Money key="owned" value={grant.exercisedShareValue} currency={currency} />,
    ],
    [
      "Option spread after strike",
      <Money key="spread" value={grant.optionIntrinsicValue} currency={currency} />,
    ],
  ];
  return (
    <details className="py-1">
      <summary className="min-h-11 cursor-pointer py-2 text-sm">
        <span className="font-semibold [overflow-wrap:anywhere]">{grant.label}</span>{" "}
        <span className="text-[color:var(--color-ink-soft)]">
          · {grant.ownedVestedShares.toLocaleString()} owned vested
        </span>
      </summary>
      <div className="space-y-3 pb-4 pl-3 text-sm">
        <p>
          {grant.vestingSchedule.type} vesting over {grant.vestingSchedule.durationMonths} months ·{" "}
          {grant.vestingSchedule.cliffMonths}-month cliff
        </p>
        <p className="text-[color:var(--color-ink-soft)]">
          Granted {grant.grantDate ?? "—"} · Vesting starts {grant.vestingStartDate ?? "—"} ·
          Expiration {grant.expirationDate ?? "—"}
          {grant.isExerciseWindowExpired ? " · Exercise window closed" : ""}
        </p>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {details.map(([label, value], index) => (
            <div
              key={index}
              className="flex justify-between gap-2 border-b border-[color:var(--color-border)] pb-1"
            >
              <dt>{label}</dt>
              <dd className="text-right tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {grant.exercises.length > 0 ? (
          <ul aria-label="Recorded exercises" className="space-y-1">
            {grant.exercises.map((exercise) => (
              <li key={exercise.id} className="flex flex-wrap justify-between gap-x-2 tabular-nums">
                <span>
                  {exercise.exerciseDate} · {exercise.shares.toLocaleString()} shares
                </span>
                <span>
                  <Money value={exercise.exercisePrice ?? grant.strikePrice} currency={currency} />{" "}
                  per share
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {!readOnly ? <GrantEditForm grant={grant} /> : null}
      </div>
    </details>
  );
}
