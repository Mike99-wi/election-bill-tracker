"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin/require";
import { ADMIN_COOKIE } from "@/lib/admin/session";
import { addTerm, removeTerm, type TermType } from "@/lib/settings/terms";
import { addRecipient, removeRecipient } from "@/lib/settings/recipients";
import { rescanBills } from "@/lib/ingest/rescan";
import { runIngest } from "@/lib/ingest/run";
import { createClient } from "@/lib/openstates/client";
import { JURISDICTIONS } from "@/lib/openstates/jurisdictions";
import { addSource, setSourceBackup, setSourceActive, removeSource, addNoticeSource, setNoticeSourceActive, removeNoticeSource, addBillPage, setBillPageActive, removeBillPage } from "@/lib/settings/sources";
import { runBackups } from "@/lib/backup/run";
import { createCommentReader } from "@/lib/notices/firecrawl";
import { createNoticeReader } from "@/lib/notices/reader";
import { runNoticesCheck } from "@/lib/notices/run";
import { sendTestDigest } from "@/lib/digest/run";
import { createMeetingReader } from "@/lib/meetings/reader";
import { runMeetingsCheck } from "@/lib/meetings/run";
import type { SourceKind } from "@/lib/meetings/sources";

export type ActionState = { ok: boolean; message: string } | null;

const done = (message: string): ActionState => {
  revalidatePath("/settings");
  return { ok: true, message };
};
const fail = (e: unknown): ActionState => ({ ok: false, message: (e as Error).message });

export async function addTermAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const type = String(fd.get("type")) as TermType;
  if (!["include", "exclude", "subject", "priority"].includes(type)) return fail(new Error("Unknown list."));
  await addTerm(getDb(), String(fd.get("term") ?? ""), type, "admin");
  return done("Added. New bills are checked against it from now on; re-scan to update bills already on the site.");
}

export async function removeTermAction(fd: FormData) {
  await requireAdmin();
  await removeTerm(getDb(), Number(fd.get("id")));
  revalidatePath("/settings");
}

export async function rescanAction(_: ActionState): Promise<ActionState> {
  await requireAdmin();
  const r = await rescanBills(getDb());
  return done(`Re-scan finished: ${r.kept} bills kept, ${r.removed} bills that no longer match hidden (tick "Include hidden bills" on the Bills page to see them).`);
}

export async function addRecipientAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    await addRecipient(getDb(), String(fd.get("email") ?? ""));
    return done("Added to the Monday email.");
  } catch (e) {
    return fail(e);
  }
}

export async function removeRecipientAction(fd: FormData) {
  await requireAdmin();
  await removeRecipient(getDb(), String(fd.get("email") ?? ""));
  revalidatePath("/settings");
}

export async function signOutAdminAction() {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect("/");
}

export async function ingestNowAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const apiKey = process.env.OPENSTATES_API_KEY;
  if (!apiKey) return fail(new Error("OPENSTATES_API_KEY isn't set in Vercel."));
  const requested = String(fd.get("jurisdictions") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const unknown = requested.filter((j) => !(JURISDICTIONS as readonly string[]).includes(j));
  if (unknown.length) return fail(new Error(`Not a state name: ${unknown.join(", ")}`));
  const env = process.env.INGEST_JURISDICTIONS?.split(",").map((s) => s.trim()).filter(Boolean);
  const s = await runIngest({
    db: getDb(),
    client: createClient({ apiKey }),
    jurisdictions: requested.length ? requested : env?.length ? env : undefined,
  });
  revalidatePath("/");
  return done(
    `Checked ${s.succeeded.length} states, found ${s.billsFound} election bills (${s.newBills} new).` +
      (s.failed.length ? ` Failed: ${s.failed.map((f) => f.jurisdiction).join(", ")}.` : "") +
      (s.skipped.length ? ` ${s.skipped.length} states left; the next scheduled run continues, or click Check now again.` : ""),
  );
}

// ---- Meeting pages ----

export async function addSourceAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    await addSource(getDb(), {
      state: String(fd.get("state") ?? ""),
      name: String(fd.get("name") ?? ""),
      url: String(fd.get("url") ?? ""),
      kind: String(fd.get("kind") ?? "election") as SourceKind,
    });
    return done("Added. It will be checked on the next daily run, or click Check now.");
  } catch (e) {
    return fail(e);
  }
}

export async function toggleSourceAction(fd: FormData) {
  await requireAdmin();
  await setSourceActive(getDb(), Number(fd.get("id")), fd.get("active") === "true");
  revalidatePath("/settings");
}

export async function removeSourceAction(fd: FormData) {
  await requireAdmin();
  await removeSource(getDb(), Number(fd.get("id")));
  revalidatePath("/settings");
  revalidatePath("/meetings");
}

export async function checkMeetingsNowAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = Number(fd.get("id"));
  const s = await runMeetingsCheck({
    db: getDb(),
    extract: createMeetingReader({ firecrawlKey: process.env.FIRECRAWL_API_KEY }),
    ...(id ? { sourceIds: [id], force: true } : {}),
  });
  revalidatePath("/meetings");
  return done(
    `Checked ${s.checked} page${s.checked === 1 ? "" : "s"}, found ${s.found} meetings.` +
      (s.usedBackup.length ? ` Used the backup for ${s.usedBackup.join(", ")} because the main source failed.` : "") +
      (s.failed.length ? ` Failed: ${s.failed.map((f) => f.name).join(", ")}.` : "") +
      (s.remaining ? ` ${s.remaining} more are due; the daily run will get them, or click again.` : "") +
      (!id && s.checked === 0 && !s.failed.length ? " Every page was checked within the last week." : ""),
  );
}

export async function setSourceBackupAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    const url = String(fd.get("backupUrl") ?? "");
    await setSourceBackup(getDb(), Number(fd.get("id")), url);
    return done(url.trim() ? "Backup saved. It's read only if the main source fails twice in a row." : "Backup removed.");
  } catch (e) {
    return fail(e);
  }
}

// ---- Notice pages ----

export async function addNoticeSourceAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    await addNoticeSource(getDb(), {
      state: String(fd.get("state") ?? ""),
      name: String(fd.get("name") ?? ""),
      url: String(fd.get("url") ?? ""),
    });
    return done("Added. It will be checked on the next daily run, or click Check.");
  } catch (e) {
    return fail(e);
  }
}

export async function toggleNoticeSourceAction(fd: FormData) {
  await requireAdmin();
  await setNoticeSourceActive(getDb(), Number(fd.get("id")), fd.get("active") === "true");
  revalidatePath("/settings");
}

export async function removeNoticeSourceAction(fd: FormData) {
  await requireAdmin();
  await removeNoticeSource(getDb(), Number(fd.get("id")));
  revalidatePath("/settings");
  revalidatePath("/notices");
}

export async function checkNoticesNowAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const apiKey = process.env.FIRECRAWL_API_KEY;
  const id = Number(fd.get("id"));
  const s = await runNoticesCheck({
    db: getDb(),
    extract: createNoticeReader({ firecrawlKey: apiKey }),
    readDetails: apiKey ? createCommentReader({ apiKey }) : undefined,
    ...(id ? { sourceIds: [id], force: true } : {}),
  });
  revalidatePath("/notices");
  return done(
    `Checked ${s.checked} page${s.checked === 1 ? "" : "s"}, found ${s.found} notice${s.found === 1 ? "" : "s"}.` +
      (s.detailsRead ? ` Read comment details for ${s.detailsRead}.` : "") +
      (s.failed.length ? ` Failed: ${s.failed.map((f) => f.name).join(", ")}.` : "") +
      (s.remaining ? ` ${s.remaining} more are due; the daily run will get them, or click again.` : "") +
      (!id && s.checked === 0 && !s.failed.length ? " Every page was checked within the last week." : ""),
  );
}

export async function sendTestEmailAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const appUrl = process.env.APP_URL;
  if (!appUrl) return fail(new Error("APP_URL isn't set in Vercel; the email's links need it."));
  try {
    const to = String(fd.get("email") ?? "");
    const { billCount } = await sendTestDigest({ db: getDb(), appUrl, to });
    return done(`Test email sent to ${to.trim()} with ${billCount} bill${billCount === 1 ? "" : "s"} from the last 7 days. It can take a minute to arrive; check spam if it doesn't.`);
  } catch (e) {
    return fail(e);
  }
}

// ---- Bill backups ----

export async function runBackupsNowAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const pageId = Number(fd.get("pageId"));
  const s = await runBackups({ db: getDb(), force: true, ...(pageId ? { pageIds: [pageId], skipLegiscan: true } : {}) });
  revalidatePath("/");
  const parts: string[] = [];
  if (s.legiscan === "no-key") parts.push("LegiScan is off (no LEGISCAN_API_KEY).");
  else if (s.legiscan) {
    parts.push(`LegiScan: checked ${s.legiscan.checked.length} state${s.legiscan.checked.length === 1 ? "" : "s"}, ${s.legiscan.newBills} bill${s.legiscan.newBills === 1 ? "" : "s"} Open States didn't have.`);
    if (s.legiscan.failed.length) parts.push(`Failed: ${s.legiscan.failed.map((f) => f.jurisdiction).join(", ")}.`);
    if (s.legiscan.skipped.length) parts.push(`${s.legiscan.skipped.length} states left for the next run.`);
  }
  if (s.website === "no-key") parts.push("Website backup is off (no FIRECRAWL_API_KEY).");
  else if (s.website) {
    parts.push(`Legislature pages: checked ${s.website.checked}, found ${s.website.found} new bill${s.website.found === 1 ? "" : "s"}.`);
    if (s.website.failed.length) parts.push(`Failed: ${s.website.failed.map((f) => f.name).join(", ")}.`);
  }
  if (s.arizona?.updated) parts.push(`Arizona: corrected ${s.arizona.updated} bill${s.arizona.updated === 1 ? "" : "s"} from the legislature's own record.`);
  if (s.arizona?.failed) parts.push(`Arizona: couldn't reach azleg.gov for ${s.arizona.failed} bill${s.arizona.failed === 1 ? "" : "s"}.`);
  return done(parts.join(" "));
}

export async function addBillPageAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    await addBillPage(getDb(), { state: String(fd.get("state") ?? ""), name: String(fd.get("name") ?? ""), url: String(fd.get("url") ?? "") });
    return done("Added. It's read only while Open States and LegiScan are both down for that state, or when you click Check.");
  } catch (e) {
    return fail(e);
  }
}

export async function toggleBillPageAction(fd: FormData) {
  await requireAdmin();
  await setBillPageActive(getDb(), Number(fd.get("id")), fd.get("active") === "true");
  revalidatePath("/settings");
}

export async function removeBillPageAction(fd: FormData) {
  await requireAdmin();
  await removeBillPage(getDb(), Number(fd.get("id")));
  revalidatePath("/settings");
}

export async function addNewsFeedAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    const { addNewsFeed } = await import("@/lib/settings/sources");
    await addNewsFeed(getDb(), { state: String(fd.get("state") ?? ""), place: String(fd.get("place") ?? ""), kind: String(fd.get("kind") ?? ""), query: String(fd.get("query") ?? "") });
    return done("Added. Click Check on its row to read it now, or it's read with the daily check.");
  } catch (e) {
    return fail(e);
  }
}

export async function toggleNewsFeedAction(fd: FormData) {
  await requireAdmin();
  const { setNewsFeedActive } = await import("@/lib/settings/sources");
  await setNewsFeedActive(getDb(), Number(fd.get("id")), fd.get("active") === "true");
  revalidatePath("/settings");
}

export async function removeNewsFeedAction(fd: FormData) {
  await requireAdmin();
  const { removeNewsFeed } = await import("@/lib/settings/sources");
  await removeNewsFeed(getDb(), Number(fd.get("id")));
  revalidatePath("/settings");
}

export async function checkNewsNowAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const { runNewsCheck, NEWS_SPACING_MS } = await import("@/lib/news/run");
  const { readFeed } = await import("@/lib/news/fetchers");
  const id = Number(fd.get("feedId"));
  try {
    const r = await runNewsCheck({ db: getDb(), read: (feed) => readFeed(feed), spacingMs: NEWS_SPACING_MS, feedIds: id ? [id] : undefined });
    revalidatePath("/news");
    const parts = [`Read ${r.checked} feed${r.checked === 1 ? "" : "s"}, ${r.added} new ${r.added === 1 ? "story" : "stories"}.`];
    if (r.failed.length) parts.push(`${r.failed.length} failed: ${r.failed.slice(0, 3).map((f) => `${f.feed}: ${f.error}`).join("; ")}`);
    if (r.skipped) parts.push(`${r.skipped} left for the next run (time limit).`);
    return done(parts.join(" "));
  } catch (e) {
    return fail(e);
  }
}

export async function addNewsOutletAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    const { addNewsOutlet } = await import("@/lib/settings/sources");
    await addNewsOutlet(getDb(), { name: String(fd.get("name") ?? ""), domain: String(fd.get("domain") ?? "") });
    revalidatePath("/settings");
    return done("Added. Its stories show up from the next check.");
  } catch (e) {
    return fail(e);
  }
}

export async function toggleNewsOutletAction(fd: FormData) {
  await requireAdmin();
  const { setNewsOutletActive } = await import("@/lib/settings/sources");
  await setNewsOutletActive(getDb(), Number(fd.get("id")), fd.get("active") === "true");
  revalidatePath("/settings");
}

export async function removeNewsOutletAction(fd: FormData) {
  await requireAdmin();
  const { removeNewsOutlet } = await import("@/lib/settings/sources");
  await removeNewsOutlet(getDb(), Number(fd.get("id")));
  revalidatePath("/settings");
}
