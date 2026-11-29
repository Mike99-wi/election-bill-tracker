import { describe, it, expect } from "vitest";
import { createClient, OpenStatesError } from "@/lib/openstates/client";

const page = (ids: string[], p: number, max: number) =>
  new Response(
    JSON.stringify({
      results: ids.map((id) => ({ id })),
      pagination: { per_page: 20, page: p, max_page: max, total_items: 0 },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );

function harness(responses: (() => Response)[]) {
  const calls: { url: string; headers: Headers }[] = [];
  const sleeps: number[] = [];
  let clock = 0;
  const fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), headers: new Headers(init?.headers) });
    const r = responses.shift();
    if (!r) throw new Error("no more responses");
    return r();
  }) as typeof globalThis.fetch;
  const sleep = async (ms: number) => {
    sleeps.push(ms);
    clock += ms;
  };
  const client = createClient({ apiKey: "KEY", fetch, sleep, now: () => clock });
  return { client, calls, sleeps };
}

async function collect<T>(it: AsyncIterable<T>) {
  const out: T[] = [];
  for await (const x of it) out.push(x);
  return out;
}

describe("open states client", () => {
  it("pages through all results", async () => {
    const h = harness([() => page(["a", "b"], 1, 2), () => page(["c"], 2, 2)]);
    const bills = await collect(h.client.billsSince("Texas", new Date("2027-01-08T12:00:00Z")));
    expect(bills.map((b) => b.id)).toEqual(["a", "b", "c"]);
    expect(h.calls).toHaveLength(2);
    for (const c of h.calls) expect(c.headers.get("X-API-KEY")).toBe("KEY");
    const u = new URL(h.calls[0].url);
    expect(u.origin + u.pathname).toBe("https://v3.openstates.org/bills");
    expect(u.searchParams.get("jurisdiction")).toBe("Texas");
    expect(u.searchParams.get("updated_since")).toBe("2027-01-08");
    expect(u.searchParams.get("created_since")).toBeNull();
    expect(u.searchParams.get("per_page")).toBe("20");
    expect(u.searchParams.get("sort")).toBe("updated_asc");
    expect(u.searchParams.getAll("include")).toEqual(["sponsorships", "abstracts", "sources", "versions", "actions"]);
    expect(new URL(h.calls[1].url).searchParams.get("page")).toBe("2");
  });

  it("throttles between requests", async () => {
    const h = harness([() => page(["a"], 1, 2), () => page(["b"], 2, 2)]);
    await collect(h.client.billsSince("Ohio", new Date("2027-01-01")));
    expect(h.sleeps.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(6500); // Open States free keys allow 10/min
  });

  it("retries 429 then succeeds", async () => {
    const h = harness([() => new Response("slow down", { status: 429 }), () => page(["a"], 1, 1)]);
    const bills = await collect(h.client.billsSince("Ohio", new Date("2027-01-01")));
    expect(bills).toHaveLength(1);
    expect(h.sleeps).toContain(15000);
  });

  it("throws after 3 failures", async () => {
    const h = harness([1, 2, 3].map(() => () => new Response("down", { status: 503 })));
    const err = await collect(h.client.billsSince("Ohio", new Date("2027-01-01"))).catch((e) => e);
    expect(err).toBeInstanceOf(OpenStatesError);
    expect(err.status).toBe(503);
    expect(h.sleeps).toEqual(expect.arrayContaining([15000, 30000]));
  });

  it("does not retry other 4xx", async () => {
    const h = harness([() => new Response("bad key", { status: 401 })]);
    const err = await collect(h.client.billsSince("Ohio", new Date("2027-01-01"))).catch((e) => e);
    expect(err.status).toBe(401);
    expect(h.calls).toHaveLength(1);
  });

  it("starts at a given page and reports each finished page", async () => {
    const h = harness([() => page(["c"], 3, 4), () => page(["d"], 4, 4)]);
    const done: number[] = [];
    const bills = await collect(h.client.billsSince("Ohio", new Date("2027-01-01"), { startPage: 3, onPageDone: (p) => done.push(p) }));
    expect(bills.map((b) => b.id)).toEqual(["c", "d"]);
    expect(new URL(h.calls[0].url).searchParams.get("page")).toBe("3");
    expect(done).toEqual([3, 4]);
  });
});
