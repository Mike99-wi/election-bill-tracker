import { isCronAuthorized, jurisdictionsFrom } from "@/lib/cron/auth";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const { getDb } = await import("@/db/client");
  const { createClient } = await import("@/lib/openstates/client");
  const { runIngest } = await import("@/lib/ingest/run");
  const apiKey = process.env.OPENSTATES_API_KEY;
  if (!apiKey) return new Response("OPENSTATES_API_KEY is not set", { status: 500 });
  const summary = await runIngest({ db: getDb(), client: createClient({ apiKey }), jurisdictions: jurisdictionsFrom(req) });
  return Response.json(summary);
}
