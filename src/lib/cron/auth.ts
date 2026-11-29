export function isCronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

/** Optional comma-separated override: ?jurisdictions=Ohio,Texas or INGEST_JURISDICTIONS env. */
export function jurisdictionsFrom(req: Request): string[] | undefined {
  const fromQuery = new URL(req.url).searchParams.get("jurisdictions");
  const raw = fromQuery || process.env.INGEST_JURISDICTIONS;
  return raw ? raw.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
}
