import { isCronAuthorized } from "@/lib/cron/auth";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const { getDb } = await import("@/db/client");
  const { runBackups } = await import("@/lib/backup/run");
  return Response.json(await runBackups({ db: getDb() }));
}
