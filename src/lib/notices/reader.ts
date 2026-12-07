import { createNoticeExtractor, type NoticeExtractor } from "./firecrawl";
import { isRegisterUrl, readRegisterNotices } from "@/lib/federal/register";

/** Federal Register searches are read from its free API; other notice pages through Firecrawl. */
export function createNoticeReader(opts: { firecrawlKey?: string | null; fetch?: typeof fetch }): NoticeExtractor {
  const firecrawl = opts.firecrawlKey ? createNoticeExtractor({ apiKey: opts.firecrawlKey, fetch: opts.fetch }) : null;
  return async (source, today) => {
    if (isRegisterUrl(source.url)) return readRegisterNotices(source.url, today, { fetch: opts.fetch });
    if (!firecrawl) throw new Error("FIRECRAWL_API_KEY isn't set, and this page isn't a Federal Register search.");
    return firecrawl(source, today);
  };
}
