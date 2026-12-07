import Link from "next/link";
import { getDb } from "@/db/client";
import { listBills, listStates, listYears, filtersFromParams, PAGE_SIZE } from "@/lib/bills/query";
import { Header } from "@/components/Header";
import { stateCode } from "@/lib/states";

export const dynamic = "force-dynamic";

const fmtDate = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function BillsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const f = filtersFromParams(params);
  const db = getDb();
  const [{ rows, total, newThisWeek }, states, years] = await Promise.all([listBills(db, f), listStates(db), listYears(db)]);
  const page = f.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (typeof v === "string" && v && k !== "page") q.set(k, v);
    q.set("page", String(p));
    return `/?${q}`;
  };
  const filtered = Boolean(f.state || f.year || f.q || f.introducedFrom || f.introducedTo || f.showHidden || f.newOnly);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Bills</h1>
          {newThisWeek > 0 && !f.newOnly && (
            <Link href="/?new=1" className="rounded bg-brand-red px-2.5 py-1 text-sm font-semibold text-white hover:bg-brand-red/90">
              {newThisWeek} new this week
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
            <span className="text-slate">Year introduced</span>
            <select name="year" defaultValue={f.year ? String(f.year) : ""} className="rounded border border-rule bg-white px-2 py-1.5">
              <option value="">All years</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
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
          <div className="flex flex-col gap-1.5 py-0.5">
            <label className="flex items-center gap-2"><input type="checkbox" name="new" value="1" defaultChecked={f.newOnly} /> New this week only</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="hidden" value="1" defaultChecked={f.showHidden} /> Include hidden bills</label>
          </div>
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
              : "No election bills yet. The daily check runs each morning, or an admin can run it now from Settings."}
          </div>
        ) : (
          <ol className="mt-2 border-t border-rule">
            {rows.map((b) => (
              <li key={b.id} className="border-b border-rule">
                <Link href={`/bills/${encodeURIComponent(b.id)}`} className="grid grid-cols-[3.5rem_1fr_auto] items-baseline gap-x-4 gap-y-1 py-3 hover:bg-white sm:grid-cols-[3.5rem_6.5rem_1fr_7rem_8rem]">
                  <span className="row-span-2 font-serif text-2xl font-semibold leading-none text-ink/80 sm:row-span-1" title={b.jurisdiction}>
                    {stateCode(b.jurisdiction)}
                  </span>
                  <span className="text-sm font-semibold">
                    {b.identifier}
                    {b.source !== "openstates" && (
                      <span className="block text-xs font-normal text-slate">{b.source === "legiscan" ? "via LegiScan" : "from state site"}</span>
                    )}
                  </span>
                  <span className="col-span-2 font-serif text-[15px] leading-snug sm:col-span-1">{b.title}</span>
                  <span className="hidden text-sm text-slate sm:block">{fmtDate(b.introducedDate)}</span>
                  <span className="col-start-2 justify-self-start text-sm sm:col-start-auto sm:justify-self-end">
                    {b.hearingDate ? <span className="font-medium text-st-testify">Hearing {fmtDate(b.hearingDate).replace(/, \d{4}$/, "")}</span> : b.hidden ? <span className="text-slate">Hidden</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}

        {rows.some((b) => b.source === "legiscan") && (
          <p className="mt-3 text-xs text-slate">
            Bills marked &ldquo;via LegiScan&rdquo;: bill data from <a href="https://legiscan.com" target="_blank" rel="noreferrer" className="underline">LegiScan</a>, CC BY 4.0.
          </p>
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
