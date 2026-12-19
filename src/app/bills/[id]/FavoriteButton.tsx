"use client";

import { useActionState } from "react";
import { toggleFavorite, type SaveState } from "@/app/actions";

export function FavoriteButton({ billId, favorite }: { billId: string; favorite: boolean }) {
  const [state, action, pending] = useActionState<SaveState, FormData>(toggleFavorite, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="billId" value={billId} />
      <input type="hidden" name="favorite" value={String(!favorite)} />
      <button
        disabled={pending}
        aria-pressed={favorite}
        className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-sm font-medium disabled:opacity-60 ${
          favorite ? "border-amber-500 bg-amber-50 text-amber-800 hover:bg-amber-100" : "border-rule bg-white hover:border-ink"
        }`}
      >
        <span aria-hidden="true" className={favorite ? "text-amber-500" : "text-slate"}>{favorite ? "★" : "☆"}</span>
        {favorite ? "Favorite" : "Add to favorites"}
      </button>
      {state && !state.ok && <span role="status" className="text-sm text-red-700">{state.message}</span>}
    </form>
  );
}
