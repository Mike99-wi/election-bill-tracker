import { isCronAuthorized } from "@/lib/cron/auth";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) return Response.json({ skipped: "FIRECRAWL_API_KEY is not set" });
  const { getDb } = await import("@/db/client");
  const { createExtractor } = await import("@/lib/meetings/firecrawl");
  const { runMeetingsCheck } = await import("@/lib/meetings/run");
  return Response.json(await runMeetingsCheck({ db: getDb(), extract: createExtractor({ apiKey }) }));
}
