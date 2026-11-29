"use client";

import { useActionState } from "react";
import { saveTriage, type SaveState } from "@/app/actions";
import { TRIAGE_STATUSES, type TriageStatus } from "@/db/schema";

export function TriageForm(props: { billId: string; status: TriageStatus; hearingDate: string | null; notes: string }) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveTriage, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="billId" value={props.billId} />
      <fieldset>
        <legend className="text-sm text-slate">What we're doing</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {TRIAGE_STATUSES.map((s) => (
            <label key={s} className="cursor-pointer">
              <input type="radio" name="status" value={s} defaultChecked={s === props.status} className="peer sr-only" />
              <span className="inline-block rounded border border-rule bg-white px-3 py-1.5 text-sm peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-st-new">
                {s}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm">
        <span className="text-slate">Hearing date (enter manually)</span>
        <input type="date" name="hearingDate" defaultValue={props.hearingDate ?? ""} className="mt-1 block rounded border border-rule bg-white px-2 py-1" />
      </label>
      <label className="block text-sm">
        <span className="text-slate">Notes</span>
        <textarea name="notes" rows={5} defaultValue={props.notes} className="mt-1 block w-full rounded border border-rule bg-white px-2 py-1.5" />
      </label>
      <div className="flex items-center gap-3">
        <button disabled={pending} className="rounded bg-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-ink/85 disabled:opacity-60">
          {pending ? "Saving…" : "Save"}
        </button>
        {state && <span role="status" className={`text-sm ${state.ok ? "text-st-letter" : "text-red-700"}`}>{state.message}</span>}
      </div>
    </form>
  );
}
