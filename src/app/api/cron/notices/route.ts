import { isCronAuthorized } from "@/lib/cron/auth";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) return Response.json({ skipped: "FIRECRAWL_API_KEY is not set" });
  const { getDb } = await import("@/db/client");
  const { createNoticeExtractor, createCommentReader } = await import("@/lib/notices/firecrawl");
  const { runNoticesCheck } = await import("@/lib/notices/run");
  return Response.json(await runNoticesCheck({ db: getDb(), extract: createNoticeExtractor({ apiKey }), readDetails: createCommentReader({ apiKey }) }));
}
