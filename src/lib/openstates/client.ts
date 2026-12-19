import type { OSBill } from "./types";

export type Fetcher = typeof fetch;

export class OpenStatesError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "OpenStatesError";
  }
}

const BASE = "https://v3.openstates.org/bills";
const INCLUDES = ["sponsorships", "abstracts", "sources", "versions", "actions"];
const MAX_ATTEMPTS = 3;

export type BillsSinceOptions = {
  /** Page to start from (to resume a scan cut short last time). */
  startPage?: number;
  /** Called after every bill on a page has been yielded. */
  onPageDone?: (page: number) => void;
};

export type OpenStatesClient = {
  billsSince(jurisdiction: string, since: Date, opts?: BillsSinceOptions): AsyncGenerator<OSBill>;
};

/**
 * One bill's sponsors (with party) and action history, for a bill page.
 * A single attempt with a short timeout: the page shouldn't wait on retries.
 */
export async function fetchBillDetails(
  id: string,
  opts: { apiKey: string; fetch?: Fetcher; timeoutMs?: number },
): Promise<Pick<OSBill, "sponsorships" | "actions">> {
  const params = new URLSearchParams();
  for (const inc of ["sponsorships", "actions"]) params.append("include", inc);
  const res = await (opts.fetch ?? fetch)(`https://v3.openstates.org/bills/${id}?${params}`, {
    headers: { "X-API-KEY": opts.apiKey, Accept: "application/json" },
    signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
  });
  if (!res.ok) throw new OpenStatesError(`Open States ${res.status}`, res.status);
  return (await res.json()) as OSBill;
}

/** Open States free keys allow 10 requests a minute, so stay just under that. */
export const MIN_INTERVAL_MS = 6500;
const RATE_LIMIT_BACKOFF_MS = 15_000;

export function createClient(opts: {
  apiKey: string;
  fetch?: Fetcher;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  minIntervalMs?: number;
}): OpenStatesClient {
  const doFetch = opts.fetch ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const minInterval = opts.minIntervalMs ?? MIN_INTERVAL_MS;
  let lastRequestAt: number | null = null;

  async function throttledGet(url: string): Promise<Response> {
    if (lastRequestAt !== null) {
      const wait = lastRequestAt + minInterval - now();
      if (wait > 0) await sleep(wait);
    }
    lastRequestAt = now();
    return doFetch(url, { headers: { "X-API-KEY": opts.apiKey, Accept: "application/json" } });
  }

  async function getJson(url: string) {
    for (let attempt = 1; ; attempt++) {
      let status = 0;
      let message = "";
      try {
        const res = await throttledGet(url);
        if (res.ok) return res.json();
        status = res.status;
        message = `Open States ${res.status}: ${(await res.text()).slice(0, 200)}`;
        const retryable = status === 429 || status >= 500;
        if (!retryable) throw new OpenStatesError(message, status);
      } catch (e) {
        if (e instanceof OpenStatesError) throw e;
        message = `Open States request failed: ${(e as Error).message}`;
      }
      if (attempt >= MAX_ATTEMPTS) throw new OpenStatesError(message, status);
      await sleep(RATE_LIMIT_BACKOFF_MS * 2 ** (attempt - 1));
    }
  }

  return {
    async *billsSince(jurisdiction, since, o = {}) {
      for (let page = o.startPage ?? 1; ; page++) {
        const params = new URLSearchParams({
          jurisdiction,
          updated_since: since.toISOString().slice(0, 10),
          // Oldest change first: a bill updated mid-scan moves to the end instead of being skipped.
          sort: "updated_asc",
          per_page: "20",
          page: String(page),
        });
        for (const inc of INCLUDES) params.append("include", inc);
        const body = (await getJson(`${BASE}?${params}`)) as {
          results: OSBill[];
          pagination: { page: number; max_page: number };
        };
        for (const bill of body.results) yield bill;
        o.onPageDone?.(page);
        if (page >= body.pagination.max_page || body.results.length === 0) return;
      }
    },
  };
}
