import { isCronAuthorized } from "@/lib/cron/auth";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const { getDb } = await import("@/db/client");
  const { createMeetingReader } = await import("@/lib/meetings/reader");
  const { runMeetingsCheck } = await import("@/lib/meetings/run");
  return Response.json(await runMeetingsCheck({ db: getDb(), extract: createMeetingReader({ firecrawlKey: process.env.FIRECRAWL_API_KEY }) }));
}
