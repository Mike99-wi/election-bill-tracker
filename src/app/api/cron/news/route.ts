import { isCronAuthorized } from "@/lib/cron/auth";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const { getDb } = await import("@/db/client");
  const { runNewsCheck, NEWS_SPACING_MS } = await import("@/lib/news/run");
  const { readFeed } = await import("@/lib/news/fetchers");
  return Response.json(await runNewsCheck({ db: getDb(), read: (feed) => readFeed(feed), spacingMs: NEWS_SPACING_MS }));
}
