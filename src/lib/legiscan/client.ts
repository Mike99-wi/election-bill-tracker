/** LegiScan API (https://legiscan.com/legiscan). Data is CC BY 4.0: show "Bill data from LegiScan" wherever it appears. */

export type LSMasterEntry = {
  bill_id: number;
  number: string;
  change_hash?: string;
  url?: string;
  status_date?: string | null;
  last_action_date?: string | null;
  last_action?: string | null;
  title: string;
  description?: string | null;
};

export type LSMasterList = { session: { yearStart: number; yearEnd: number; name: string | null }; bills: LSMasterEntry[] };

export type LSBill = {
  bill_id: number;
  bill_number: string;
  state: string;
  title: string;
  description?: string | null;
  url?: string | null;
  state_link?: string | null;
  status_date?: string | null;
  session?: { year_start?: number; year_end?: number; session_name?: string };
  committee?: { name?: string } | [] | null;
  history?: { date: string; action: string; chamber?: string }[];
  sponsors?: { name: string; sponsor_type_id?: number; sponsor_order?: number; party?: string }[];
  texts?: { date?: string; state_link?: string; url?: string }[];
};

export type LegiscanClient = {
  masterList(stateCode: string): Promise<LSMasterList>;
  getBill(billId: number): Promise<LSBill>;
  /** Bills in a state with this exact number, any session, most recently active first. */
  findBill(stateCode: string, billNumber: string): Promise<LSSearchResult[]>;
};

export type LSSearchResult = { bill_id: number; bill_number: string; last_action_date?: string | null; title?: string };

export class LegiscanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LegiscanError";
  }
}

export function createLegiscanClient(opts: { apiKey: string; fetch?: typeof fetch }): LegiscanClient {
  const doFetch = opts.fetch ?? fetch;
  async function call(params: Record<string, string>) {
    const qs = new URLSearchParams({ key: opts.apiKey, ...params });
    const res = await doFetch(`https://api.legiscan.com/?${qs}`);
    if (!res.ok) throw new LegiscanError(`LegiScan returned ${res.status}`);
    const body = (await res.json()) as Record<string, unknown>;
    if (body.status !== "OK") {
      const msg = (body.alert as { message?: string } | undefined)?.message ?? "request failed";
      throw new LegiscanError(`LegiScan: ${msg}`);
    }
    return body;
  }
  return {
    async masterList(stateCode) {
      const body = await call({ op: "getMasterList", state: stateCode });
      const list = (body.masterlist ?? {}) as Record<string, unknown>;
      const s = (list.session ?? {}) as { year_start?: number; year_end?: number; session_name?: string };
      const bills = Object.entries(list)
        .filter(([k]) => k !== "session")
        .map(([, v]) => v as LSMasterEntry)
        .filter((b) => b && typeof b.bill_id === "number");
      return { session: { yearStart: s.year_start ?? 0, yearEnd: s.year_end ?? s.year_start ?? 0, name: s.session_name ?? null }, bills };
    },
    async getBill(billId) {
      const body = await call({ op: "getBill", id: String(billId) });
      return body.bill as LSBill;
    },
    async findBill(stateCode, billNumber) {
      const body = await call({ op: "getSearch", state: stateCode, bill: billNumber, year: "1" });
      const results = (body.searchresult ?? {}) as Record<string, unknown>;
      return Object.entries(results)
        .filter(([k]) => k !== "summary")
        .map(([, v]) => v as LSSearchResult)
        .filter((r) => r && typeof r.bill_id === "number")
        .sort((a, b) => (b.last_action_date ?? "").localeCompare(a.last_action_date ?? ""));
    },
  };
}
