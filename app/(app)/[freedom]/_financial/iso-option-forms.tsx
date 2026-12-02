"use client";

import { startTransition, useActionState } from "react";
import { Money } from "@/components/freedoms/money";
import { InlineConfirmDelete } from "@/components/ui/inline-confirm-delete";
import type { IsoOptionAccountSummary } from "@/lib/db/queries/types";
import {
  addIsoOptionExercise,
  addIsoOptionGrant,
  addIsoOptionValuation,
  deleteIsoOptionGrant,
  updateIsoOptionAccountDetails,
  updateIsoOptionGrant,
} from "./accounts-actions";
import type { ActionResult } from "./types";

const inputBase =
  "daybreak-field min-h-11 w-full rounded-[var(--radius-sm)] border border-[color:var(--color-border)] bg-[color:var(--glass-control)] px-2 text-sm focus:border-[color:var(--color-foreground)]";
const labelCls = "font-sans text-xs tracking-normal text-[color:var(--color-ink-soft)]";
const textButtonCls =
  "font-sans text-xs tracking-normal text-[color:var(--color-ink-soft)] hover:text-[color:var(--color-foreground)] disabled:opacity-50";
const solidButtonCls =
  "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-sm)] border border-[color:var(--color-border)] px-3 font-sans text-xs tracking-normal hover:bg-[color:var(--color-surface-muted,transparent)] disabled:opacity-50";
export function AccountDetailsForm({
  accountId,
  accountName,
  summary,
}: {
  accountId: string;
  accountName: string;
  summary?: IsoOptionAccountSummary;
}) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(
    updateIsoOptionAccountDetails,
    null,
  );
  const relationship = summary?.employerRelationship ?? "current";
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className={labelCls}>Employer terms</span>
          <span className="font-display text-xl tracking-tight">
            {summary?.employerName ?? accountName}
          </span>
          <span className="font-sans text-xs tracking-normal text-[color:var(--color-ink-soft)] tabular-nums">
            {relationship === "former" ? "Former employer" : "Current employer"}
            {relationship === "former" && summary?.employmentEndDate
              ? ` · last day ${summary.employmentEndDate}`
              : ""}
            {summary?.postTerminationExerciseDeadline
              ? ` · exercise by ${summary.postTerminationExerciseDeadline}`
              : ""}
          </span>
        </div>
        <span className={`${textButtonCls} pt-1 group-open:hidden`}>Edit terms</span>
        <span className={`${textButtonCls} hidden pt-1 group-open:inline`}>Close terms</span>
      </summary>
      <form
        action={action}
        className="mt-4 grid gap-3 border-t border-dashed border-[color:var(--color-border)] pt-4 md:grid-cols-[minmax(0,1fr)_11rem_10rem_9rem_auto]"
      >
        <input type="hidden" name="accountId" value={accountId} />
        <Field
          name="employerName"
          label="Employer"
          defaultValue={summary?.employerName ?? accountName}
          required
        />
        <label className="flex flex-col gap-1">
          <span className={labelCls}>Relationship</span>
          <select name="employerRelationship" defaultValue={relationship} className={inputBase}>
            <option value="current">Current</option>
            <option value="former">Former</option>
          </select>
        </label>
        <Field
          name="employmentEndDate"
          label="Last day"
          type="date"
          defaultValue={summary?.employmentEndDate ?? ""}
        />
        <Field
          name="postTerminationExerciseDays"
          label="Window days"
          type="number"
          defaultValue={String(summary?.postTerminationExerciseDays ?? 90)}
          required
        />
        <button type="submit" disabled={pending} className={solidButtonCls}>
          {pending ? "Saving…" : "Save"}
        </button>
        <div className="md:col-span-5">
          <FormState state={state} />
        </div>
      </form>
    </details>
  );
}

export function GrantCreateForm({ accountId }: { accountId: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(
    addIsoOptionGrant,
    null,
  );
  return (
    <FormPanel title="Add grant" action={action} state={state}>
      <input type="hidden" name="accountId" value={accountId} />
      <GrantFields />
      <Submit pending={pending}>Add grant</Submit>
    </FormPanel>
  );
}

export function GrantEditForm({ grant }: { grant: IsoOptionAccountSummary["grants"][number] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(
    updateIsoOptionGrant,
    null,
  );
  const [deleteState, deleteAction] = useActionState<ActionResult | null, FormData>(
    deleteIsoOptionGrant,
    null,
  );
  return (
    <details>
      <summary className="cursor-pointer font-sans text-xs tracking-normal text-[color:var(--color-ink-soft)] select-none hover:text-[color:var(--color-foreground)]">
        Edit grant terms
      </summary>
      <form
        action={action}
        className="mt-3 flex flex-col gap-3 border-l border-dashed border-[color:var(--color-border)] pl-3"
      >
        <input type="hidden" name="id" value={grant.id} />
        <GrantFields grant={grant} />
        <Submit pending={pending}>Save terms</Submit>
        <FormState state={state} />
      </form>
      <InlineConfirmDelete
        id={grant.id}
        action={deleteAction}
        armLabel="Delete grant"
        confirmLabel="Permanently delete grant?"
      />
      <FormState state={deleteState} />
    </details>
  );
}

function GrantFields({ grant }: { grant?: IsoOptionAccountSummary["grants"][number] }) {
  return (
    <>
      <Field name="label" label="Grant label" defaultValue={grant?.label} required />
      <div className="grid gap-2 sm:grid-cols-2">
        <Field
          name="grantDate"
          label="Grant date"
          type="date"
          defaultValue={grant?.grantDate ?? ""}
        />
        <Field
          name="vestingStartDate"
          label="Vesting start"
          type="date"
          defaultValue={grant?.vestingStartDate ?? ""}
        />
        <Field
          name="expirationDate"
          label="Expiration"
          type="date"
          defaultValue={grant?.expirationDate ?? ""}
        />
        <Field
          name="totalShares"
          label="Shares"
          type="number"
          defaultValue={grant ? String(grant.totalShares) : ""}
          required
        />
        <Field
          name="strikePrice"
          label="Strike"
          type="number"
          step="0.000001"
          defaultValue={grant ? String(grant.strikePrice) : ""}
          required
        />
        <Field
          name="vestingDurationMonths"
          label="Vesting duration (months)"
          type="number"
          defaultValue={String(grant?.vestingSchedule.durationMonths ?? 48)}
          required
        />
        <Field
          name="vestingCliffMonths"
          label="Cliff (months)"
          type="number"
          defaultValue={String(grant?.vestingSchedule.cliffMonths ?? 12)}
          required
        />
        <label className="flex items-center gap-2 pt-5 text-sm">
          <input
            type="checkbox"
            name="earlyExerciseAllowed"
            defaultChecked={grant?.earlyExerciseAllowed ?? false}
            className="daybreak-field h-4 w-4 accent-[color:var(--color-foreground)]"
          />
          <span className="text-[color:var(--color-ink-soft)]">Early exercise allowed</span>
        </label>
        <label className="flex flex-col gap-1">
          <span className={labelCls}>Cadence</span>
          <select
            name="vestingType"
            defaultValue={grant?.vestingSchedule.type ?? "monthly"}
            className={inputBase}
          >
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="annual">Annual</option>
          </select>
        </label>
      </div>
    </>
  );
}

export function ValuationForm({ accountId }: { accountId: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(
    addIsoOptionValuation,
    null,
  );
  return (
    <FormPanel title="Add valuation" action={action} state={state}>
      <input type="hidden" name="accountId" value={accountId} />
      <Field name="asOf" label="As of" type="date" required />
      <div className="grid gap-2 sm:grid-cols-2">
        <Field
          name="fmv"
          label="Fair market value per share"
          type="number"
          step="0.000001"
          required
        />
        <Field
          name="sharePrice"
          label="Share price override (optional)"
          type="number"
          step="0.000001"
        />
      </div>
      <Field name="notes" label="Notes" />
      <Submit pending={pending}>Add valuation</Submit>
    </FormPanel>
  );
}

export function ExerciseForm({ grants }: { grants: IsoOptionAccountSummary["grants"] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(
    addIsoOptionExercise,
    null,
  );
  return (
    <FormPanel title="Record exercise" action={action} state={state}>
      <label className="flex flex-col gap-1">
        <span className={labelCls}>Grant</span>
        <select
          name="grantId"
          required
          defaultValue={grants.length === 1 ? grants[0]?.id : ""}
          disabled={grants.length === 0}
          className={inputBase}
        >
          <option value="">{grants.length === 0 ? "Add a grant first" : "Select grant"}</option>
          {grants.map((grant) => (
            <option key={grant.id} value={grant.id}>
              {grant.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field name="exerciseDate" label="Exercise date" type="date" required />
        <Field name="shares" label="Shares" type="number" required />
        <Field name="exercisePrice" label="Exercise price" type="number" step="0.000001" />
        <Field name="fmvAtExercise" label="FMV at exercise" type="number" step="0.000001" />
      </div>
      <Field name="notes" label="Notes" />
      <Submit pending={pending || grants.length === 0}>Record exercise</Submit>
    </FormPanel>
  );
}

export function ValuationList({
  valuations,
  currency,
}: {
  valuations: IsoOptionAccountSummary["valuations"];
  currency: string;
}) {
  return (
    <div className="flex flex-col gap-2 border-t border-[color:var(--color-border)] pt-4">
      <h4 className="font-sans text-xs tracking-normal text-[color:var(--color-ink-soft)]">
        Recent valuations
      </h4>
      <ul className="flex flex-col divide-y divide-[color:var(--color-border)] text-sm">
        {valuations.map((valuation) => (
          <li key={valuation.id} className="flex justify-between gap-3 py-2">
            <span className="font-sans text-xs text-[color:var(--color-ink-soft)] tabular-nums">
              {valuation.asOf}
            </span>
            <span>
              <Money
                value={valuation.sharePrice ?? valuation.fmv}
                currency={currency}
                fractionDigits={2}
              />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FormPanel({
  title,
  action,
  state,
  children,
}: {
  title: string;
  action: (payload: FormData) => void;
  state: ActionResult | null;
  children: React.ReactNode;
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-3 border-t border-[color:var(--color-border)] pt-4 first:border-t-0 first:pt-0"
    >
      <h4 className="font-display font-semibold">{title}</h4>
      {children}
      <FormState state={state} />
    </form>
  );
}

function Field({
  name,
  label,
  type = "text",
  step,
  defaultValue,
  required = false,
}: {
  name: string;
  label: string;
  type?: string;
  step?: string;
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className={labelCls}>{label}</span>
      <input
        name={name}
        type={type}
        step={step}
        defaultValue={defaultValue}
        required={required}
        className={inputBase}
      />
    </label>
  );
}

function Submit({ pending, children }: { pending: boolean; children: string }) {
  return (
    <button type="submit" disabled={pending} className={solidButtonCls}>
      {pending ? "Saving…" : children}
    </button>
  );
}

function FormState({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={
        state.ok
          ? "text-xs text-[color:var(--color-ink-soft)]"
          : "text-xs text-[color:var(--color-accent-warning,#9a3412)]"
      }
    >
      {state.ok ? (state.message ?? "Saved.") : state.error}
    </p>
  );
}
