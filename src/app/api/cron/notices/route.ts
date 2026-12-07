import { isCronAuthorized } from "@/lib/cron/auth";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const apiKey = process.env.FIRECRAWL_API_KEY;
  const { getDb } = await import("@/db/client");
  const { createCommentReader } = await import("@/lib/notices/firecrawl");
  const { createNoticeReader } = await import("@/lib/notices/reader");
  const { runNoticesCheck } = await import("@/lib/notices/run");
  // Federal Register sources work without Firecrawl; other notice pages and comment details need it.
  return Response.json(
    await runNoticesCheck({
      db: getDb(),
      extract: createNoticeReader({ firecrawlKey: apiKey }),
      readDetails: apiKey ? createCommentReader({ apiKey }) : undefined,
    }),
  );
}
