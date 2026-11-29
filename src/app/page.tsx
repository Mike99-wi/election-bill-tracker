import Link from "next/link";
import { getDb } from "@/db/client";
import { requireUser } from "@/lib/auth/require";
import { listBills, listStates, filtersFromParams, PAGE_SIZE } from "@/lib/bills/query";
import { TRIAGE_STATUSES } from "@/db/schema";
import { Header } from "@/components/Header";
import { StatusStamp } from "@/components/StatusStamp";
import { stateCode } from "@/lib/states";

export const dynamic = "force-dynamic";

const fmtDate = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function BillsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const params = await searchParams;
  const f = filtersFromParams(params);
  const db = getDb();
  const [{ rows, total, newCount }, states] = await Promise.all([listBills(db, f), listStates(db)]);
  const page = f.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (typeof v === "string" && v && k !== "page") q.set(k, v);
    q.set("page", String(p));
    return `/?${q}`;
  };
  const filtered = Boolean(f.state || f.q || f.introducedFrom || f.introducedTo || (f.status && f.status !== "open"));

  return (
    <>
      <Header user={user} />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Bills</h1>
          {newCount > 0 && (
            <Link href="/?status=New" className="text-sm font-medium text-st-new hover:underline">
              {newCount} new {newCount === 1 ? "bill needs" : "bills need"} a look
            </Link>
          )}
        </div>

        <form className="mt-6 flex flex-wrap items-end gap-3 text-sm" role="search">
          <label className="flex flex-col gap-1">
            <span className="text-slate">State</span>
            <select name="state" defaultValue={f.state ?? ""} className="rounded border border-rule bg-white px-2 py-1.5">
              <option value="">All states</option>
              {states.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate">Status</span>
            <select name="status" defaultValue={f.status ?? "open"} className="rounded border border-rule bg-white px-2 py-1.5">
              <option value="open">Open (hide No action)</option>
              <option value="all">All</option>
              {TRIAGE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate">Introduced from</span>
            <input type="date" name="from" defaultValue={f.introducedFrom} className="rounded border border-rule bg-white px-2 py-1" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate">to</span>
            <input type="date" name="to" defaultValue={f.introducedTo} className="rounded border border-rule bg-white px-2 py-1" />
          </label>
          <label className="flex min-w-56 flex-1 flex-col gap-1">
            <span className="text-slate">Search titles and summaries</span>
            <input type="search" name="q" defaultValue={f.q} placeholder="e.g. drop box" className="rounded border border-rule bg-white px-2 py-1.5" />
          </label>
          <button className="rounded bg-ink px-3 py-1.5 font-medium text-white hover:bg-ink/85">Filter</button>
          {filtered && <Link href="/" className="py-1.5 text-slate hover:text-ink">Clear</Link>}
        </form>

        <p className="mt-6 text-sm text-slate">
          {total} {total === 1 ? "bill" : "bills"}
          {pages > 1 && `, page ${page} of ${pages}`}
        </p>

        {rows.length === 0 ? (
          <div className="mt-4 border-t border-rule py-12 text-slate">
            {filtered
              ? "No bills match these filters. Try a wider date range or clear the search."
              : "No election bills yet. The daily check runs each morning; an admin can run it now from Settings."}
          </div>
        ) : (
          <ol className="mt-2 border-t border-rule">
            {rows.map((b) => (
              <li key={b.id} className="border-b border-rule">
                <Link href={`/bills/${encodeURIComponent(b.id)}`} className="grid grid-cols-[3.5rem_1fr_auto] items-baseline gap-x-4 gap-y-1 py-3 hover:bg-white sm:grid-cols-[3.5rem_6.5rem_1fr_7rem_6rem]">
                  <span className="row-span-2 font-serif text-2xl font-semibold leading-none text-ink/80 sm:row-span-1" title={b.jurisdiction}>
                    {stateCode(b.jurisdiction)}
                  </span>
                  <span className="text-sm font-semibold">{b.identifier}</span>
                  <span className="col-span-2 font-serif text-[15px] leading-snug sm:col-span-1">{b.title}</span>
                  <span className="hidden text-sm text-slate sm:block">{fmtDate(b.introducedDate)}</span>
                  <span className="justify-self-start sm:justify-self-end"><StatusStamp status={b.triage.status} /></span>
                </Link>
              </li>
            ))}
          </ol>
        )}

        {pages > 1 && (
          <nav className="mt-6 flex gap-4 text-sm" aria-label="Pages">
            {page > 1 && <Link href={pageHref(page - 1)} className="hover:underline">Previous page</Link>}
            {page < pages && <Link href={pageHref(page + 1)} className="hover:underline">Next page</Link>}
          </nav>
        )}
      </main>
    </>
  );
}
