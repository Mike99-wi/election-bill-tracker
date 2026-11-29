"use client";

import { useActionState } from "react";
import type { ActionState } from "./actions";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** A form that shows the action's result message next to its submit button. */
export function ResultForm({
  action,
  children,
  button,
  pendingLabel,
  className = "",
}: {
  action: Action;
  children?: React.ReactNode;
  button: string;
  pendingLabel?: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, null);
  return (
    <form action={formAction} className={`flex flex-wrap items-end gap-2 ${className}`}>
      {children}
      <button disabled={pending} className="rounded bg-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-ink/85 disabled:opacity-60">
        {pending ? (pendingLabel ?? "Working…") : button}
      </button>
      {state && <span role="status" className={`basis-full text-sm ${state.ok ? "text-st-letter" : "text-red-700"}`}>{state.message}</span>}
    </form>
  );
}
