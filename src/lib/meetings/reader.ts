import { createExtractor, type MeetingExtractor } from "./firecrawl";
import { isFeedUrl, legistarTarget, readLegistar, readRss } from "./feeds";
import { isRegisterUrl, readRegisterMeetings } from "@/lib/federal/register";

/**
 * Reads a meeting page: from the agency's feed when it publishes one (free), otherwise through Firecrawl.
 * A Legistar board whose web API is down falls back to reading its calendar page through Firecrawl, but only when
 * the API also failed at the board's previous check (one outage day isn't worth a second, paid read).
 */
export function createMeetingReader(opts: { firecrawlKey?: string | null; fetch?: typeof fetch }): MeetingExtractor {
  const firecrawl = opts.firecrawlKey ? createExtractor({ apiKey: opts.firecrawlKey, fetch: opts.fetch }) : null;
  return async (source, today) => {
    const legistar = legistarTarget(source.url);
    if (legistar) {
      try {
        return await readLegistar(legistar, today, { fetch: opts.fetch, agendaItems: source.kind === "general" });
      } catch (e) {
        const down = `Legistar's data feed isn't working right now (${(e as Error).message}); it's a problem on Legistar's end.`;
        if (!source.fallback) throw new Error(`${down} It will be tried again next weekday, with the calendar page as a fallback if it's still down.`);
        if (!firecrawl) throw new Error(down);
        try {
          return await firecrawl(source, today);
        } catch (e2) {
          throw new Error(`${down} Reading the calendar page instead also failed: ${(e2 as Error).message}`);
        }
      }
    }
    if (isRegisterUrl(source.url)) return readRegisterMeetings(source.url, { fetch: opts.fetch });
    if (isFeedUrl(source.url)) return readRss(source.url, { fetch: opts.fetch });
    if (!firecrawl) throw new Error("FIRECRAWL_API_KEY isn't set, and this page has no feed.");
    return firecrawl(source, today);
  };
}
