"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { requireAdmin, requireUser } from "@/lib/auth/require";
import { addTerm, removeTerm, type TermType } from "@/lib/settings/terms";
import { addUser, removeUser, setRole, setDigestOptIn } from "@/lib/settings/users";
import { rescanBills } from "@/lib/ingest/rescan";
import { runIngest } from "@/lib/ingest/run";
import { createClient } from "@/lib/openstates/client";
import { JURISDICTIONS } from "@/lib/openstates/jurisdictions";

export type ActionState = { ok: boolean; message: string } | null;

const done = (message: string): ActionState => {
  revalidatePath("/settings");
  return { ok: true, message };
};
const fail = (e: unknown): ActionState => ({ ok: false, message: (e as Error).message });

export async function addTermAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const type = String(fd.get("type")) as TermType;
  if (!["include", "exclude", "subject"].includes(type)) return fail(new Error("Unknown list."));
  await addTerm(getDb(), String(fd.get("term") ?? ""), type, admin.email);
  return done("Added. Run a re-scan to apply it to bills already stored.");
}

export async function removeTermAction(fd: FormData) {
  await requireAdmin();
  await removeTerm(getDb(), Number(fd.get("id")));
  revalidatePath("/settings");
}

export async function rescanAction(_: ActionState): Promise<ActionState> {
  await requireAdmin();
  const r = await rescanBills(getDb());
  return done(`Re-scan finished: ${r.kept} bills kept, ${r.removed} untriaged bills removed.`);
}

export async function addUserAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    await addUser(getDb(), {
      email: String(fd.get("email") ?? ""),
      name: String(fd.get("name") ?? ""),
      role: fd.get("role") === "admin" ? "admin" : "member",
    });
    return done("Added. They can now sign in with that email.");
  } catch (e) {
    return fail(e);
  }
}

export async function removeUserAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    await removeUser(getDb(), String(fd.get("email")));
    return done("Removed.");
  } catch (e) {
    return fail(e);
  }
}

export async function setRoleAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    await setRole(getDb(), String(fd.get("email")), fd.get("role") === "admin" ? "admin" : "member");
    return done("Role updated.");
  } catch (e) {
    return fail(e);
  }
}

export async function setDigestAction(fd: FormData) {
  const me = await requireUser();
  const email = String(fd.get("email") ?? me.email);
  if (email.toLowerCase() !== me.email.toLowerCase() && me.role !== "admin") return;
  await setDigestOptIn(getDb(), email, fd.get("on") === "true");
  revalidatePath("/settings");
  revalidatePath("/account");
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
      (s.skipped.length ? ` Ran out of time before ${s.skipped.length} states; click Check now again to continue.` : ""),
  );
}
