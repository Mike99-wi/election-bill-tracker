"use client";

import { useActionState } from "react";
import { saveHearingDate, toggleHidden, type SaveState } from "@/app/actions";

function Result({ state }: { state: SaveState }) {
  if (!state) return null;
  return <span role="status" className={`text-sm ${state.ok ? "text-st-letter" : "text-red-700"}`}>{state.message}</span>;
}

export function BillControls({ billId, hearingDate, hidden }: { billId: string; hearingDate: string | null; hidden: boolean }) {
  const [hearingState, hearingAction, hearingPending] = useActionState<SaveState, FormData>(saveHearingDate, null);
  const [hideState, hideAction, hidePending] = useActionState<SaveState, FormData>(toggleHidden, null);
  return (
    <div className="space-y-6">
      <form action={hearingAction} className="space-y-2">
        <input type="hidden" name="billId" value={billId} />
        <label className="block text-sm">
          <span className="text-slate">Possible hearing date</span>
          <input type="date" name="hearingDate" defaultValue={hearingDate ?? ""} className="mt-1 block rounded border border-rule bg-white px-2 py-1" />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={hearingPending} className="rounded bg-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-ink/85 disabled:opacity-60">
            {hearingPending ? "Saving…" : "Save hearing date"}
          </button>
          <Result state={hearingState} />
        </div>
        <p className="text-xs text-slate">Leave it empty and save to clear it.</p>
      </form>
      <form action={hideAction} className="space-y-2 border-t border-rule pt-5">
        <input type="hidden" name="billId" value={billId} />
        <input type="hidden" name="hide" value={String(!hidden)} />
        <p className="text-sm text-slate">
          {hidden ? "This bill is hidden from the bill list." : "Not relevant? Hide it from the bill list. You can bring it back any time."}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={hidePending} className="rounded border border-ink px-3 py-1.5 text-sm font-medium hover:bg-white disabled:opacity-60">
            {hidden ? "Show on the bill list" : "Hide this bill"}
          </button>
          <Result state={hideState} />
        </div>
      </form>
    </div>
  );
}
