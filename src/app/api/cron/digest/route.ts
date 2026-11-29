import { isCronAuthorized } from "@/lib/cron/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const { getDb } = await import("@/db/client");
  const { runDigest } = await import("@/lib/digest/run");
  const appUrl = process.env.APP_URL;
  if (!appUrl) return new Response("APP_URL is not set", { status: 500 });
  return Response.json(await runDigest({ db: getDb(), appUrl }));
}
