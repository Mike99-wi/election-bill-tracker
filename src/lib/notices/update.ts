import { eq } from "drizzle-orm";
import { notices } from "@/db/schema";
import type { DB } from "@/db/types";

export async function setNoticeHidden(db: DB, id: number, hidden: boolean) {
  const rows = await db.update(notices).set({ hidden }).where(eq(notices.id, id)).returning({ id: notices.id });
  if (rows.length === 0) throw new Error("That notice is no longer on the site.");
}
