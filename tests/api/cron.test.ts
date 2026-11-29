import { describe, it, expect } from "vitest";
import { GET as ingest } from "@/app/api/cron/ingest/route";

describe("cron routes", () => {
  it("ingest route rejects missing secret", async () => {
    process.env.CRON_SECRET = "s3cret";
    const res = await ingest(new Request("http://x/api/cron/ingest"));
    expect(res.status).toBe(401);
    const res2 = await ingest(new Request("http://x/api/cron/ingest", { headers: { authorization: "Bearer wrong" } }));
    expect(res2.status).toBe(401);
  });
});

import { GET as digest } from "@/app/api/cron/digest/route";
describe("digest cron route", () => {
  it("rejects missing secret", async () => {
    process.env.CRON_SECRET = "s3cret";
    expect((await digest(new Request("http://x/api/cron/digest"))).status).toBe(401);
  });
});

import { GET as meetingsCron } from "@/app/api/cron/meetings/route";
describe("meetings cron route", () => {
  it("rejects missing secret and skips without a Firecrawl key", async () => {
    process.env.CRON_SECRET = "s3cret";
    expect((await meetingsCron(new Request("http://x/api/cron/meetings"))).status).toBe(401);
    delete process.env.FIRECRAWL_API_KEY;
    const res = await meetingsCron(new Request("http://x/api/cron/meetings", { headers: { authorization: "Bearer s3cret" } }));
    expect(await res.json()).toEqual({ skipped: "FIRECRAWL_API_KEY is not set" });
  });
});
