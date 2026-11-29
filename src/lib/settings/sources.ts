import { eq } from "drizzle-orm";
import { meetingSources } from "@/db/schema";
import type { DB } from "@/db/types";
import { JURISDICTIONS } from "@/lib/openstates/jurisdictions";
import type { SourceKind } from "@/lib/meetings/sources";

export async function addSource(db: DB, s: { state: string; name: string; url: string; kind: SourceKind }) {
  const name = s.name.trim();
  if (!name) throw new Error("Enter a name for this board.");
  if (!(JURISDICTIONS as readonly string[]).includes(s.state)) throw new Error("Pick a state.");
  let url: URL;
  try {
    url = new URL(s.url.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
  } catch {
    throw new Error("Enter the meeting page's full web address, starting with https://");
  }
  if (!["election", "certification", "general"].includes(s.kind)) throw new Error("Pick a type.");
  await db.insert(meetingSources).values({ state: s.state, name, url: url.toString(), kind: s.kind });
}

export async function setSourceActive(db: DB, id: number, active: boolean) {
  await db.update(meetingSources).set({ active }).where(eq(meetingSources.id, id));
}

export async function removeSource(db: DB, id: number) {
  await db.delete(meetingSources).where(eq(meetingSources.id, id));
}
