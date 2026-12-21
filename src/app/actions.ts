"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { setFavorite, setHearingDate, setHidden } from "@/lib/bills/update";
import { setNoticeHidden } from "@/lib/notices/update";

export type SaveState = { ok: boolean; message: string } | null;

const refresh = (billId: string) => {
  revalidatePath(`/bills/${encodeURIComponent(billId)}`);
  revalidatePath("/");
};

export async function saveHearingDate(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const billId = String(formData.get("billId") ?? "");
  const date = String(formData.get("hearingDate") ?? "").trim();
  try {
    await setHearingDate(getDb(), billId, date || null);
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  refresh(billId);
  return { ok: true, message: date ? "Hearing date saved." : "Hearing date cleared." };
}

export async function toggleHidden(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const billId = String(formData.get("billId") ?? "");
  const hide = formData.get("hide") === "true";
  try {
    await setHidden(getDb(), billId, hide);
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  refresh(billId);
  return { ok: true, message: hide ? "Hidden from the bill list." : "Back on the bill list." };
}

export async function toggleFavorite(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const billId = String(formData.get("billId") ?? "");
  const favorite = formData.get("favorite") === "true";
  try {
    await setFavorite(getDb(), billId, favorite);
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  refresh(billId);
  return { ok: true, message: favorite ? "Added to favorites." : "Removed from favorites." };
}

export async function toggleNoticeHidden(formData: FormData) {
  const id = Number(formData.get("noticeId"));
  try {
    await setNoticeHidden(getDb(), id, formData.get("hide") === "true");
  } catch {
    // Already removed by a newer check; the refresh below shows the current list.
  }
  revalidatePath("/notices");
}

export async function toggleNewsHidden(formData: FormData) {
  const { setNewsHidden } = await import("@/lib/news/query");
  await setNewsHidden(getDb(), Number(formData.get("id")), formData.get("hide") === "true");
  revalidatePath("/news");
}

export async function toggleNewsFavorite(formData: FormData) {
  const { setNewsFavorite } = await import("@/lib/news/query");
  await setNewsFavorite(getDb(), Number(formData.get("id")), formData.get("favorite") === "true");
  revalidatePath("/news");
}
