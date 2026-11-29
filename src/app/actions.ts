"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { requireUser } from "@/lib/auth/require";
import { updateTriage } from "@/lib/triage/update";
import { TRIAGE_STATUSES, type TriageStatus } from "@/db/schema";

export type SaveState = { ok: boolean; message: string } | null;

export async function saveTriage(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const user = await requireUser();
  const billId = String(formData.get("billId") ?? "");
  const status = String(formData.get("status") ?? "");
  const hearing = String(formData.get("hearingDate") ?? "").trim();
  const notes = String(formData.get("notes") ?? "");
  if (!TRIAGE_STATUSES.includes(status as TriageStatus)) return { ok: false, message: "Pick a status." };
  if (hearing && !/^\d{4}-\d{2}-\d{2}$/.test(hearing)) return { ok: false, message: "Hearing date must be a date." };
  await updateTriage(getDb(), billId, { status: status as TriageStatus, hearingDate: hearing || null, notes }, user.email);
  revalidatePath(`/bills/${encodeURIComponent(billId)}`);
  revalidatePath("/");
  return { ok: true, message: "Saved." };
}
