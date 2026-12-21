import Link from "next/link";
import { getDb } from "@/db/client";
import { listBills, listStates, listYears, filtersFromParams, currentSessionStart, PAGE_SIZE } from "@/lib/bills/query";
import { Header } from "@/components/Header";
import { stateCode } from "@/lib/states";
import { sponsorLabel } from "@/lib/bills/present";
import { isPriorityBill } from "@/lib/filter/match";

export const dynamic = "force-dynamic";

const fmtDate = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function BillsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const f = filtersFromParams(params);
  // With no filters chosen, open on the current session; "all=1" shows every year.
  const showAll = params.all === "1";
  // Picking a year or dates replaces it; state, search and "new" filters work within it.
  const userFrom = f.introducedFrom;
  const sessionView = !showAll && !f.year && !f.introducedFrom && !f.introducedTo;
  const sessionStart = currentSessionStart();
  if (sessionView) f.introducedFrom = sessionStart;
  const keep = (extra: Record<string, string>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (typeof v === "string" && v && k !== "page" && k !== "all") q.set(k, v);
    for (const [k, v] of Object.entries(extra)) q.set(k, v);
    const s = q.toString();
    return s ? `/?${s}` : "/";
  };
  const db = getDb();
  const [{ rows, total, newThisWeek, favorites, priority }, states, years] = await Promise.all([listBills(db, f), listStates(db), listYears(db)]);
  const page = f.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (typeof v === "string" && v && k !== "page") q.set(k, v);
    q.set("page", String(p));
    return `/?${q}`;
  };
  const filtered = Boolean(f.state || f.year || f.q || f.introducedFrom || f.introducedTo || f.showHidden || f.newOnly || f.favoritesOnly);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Bills</h1>
          <div className="flex flex-wrap items-center gap-3">
            {favorites > 0 && !f.favoritesOnly && (
              <Link href="/?fav=1&all=1" className="rounded border border-amber-500 bg-amber-50 px-2.5 py-1 text-sm font-semibold text-amber-800 hover:bg-amber-100">
                <span aria-hidden="true">★</span> {favorites} {favorites === 1 ? "favorite" : "favorites"}
              </Link>
            )}
            {newThisWeek > 0 && !f.newOnly && (
              <Link href="/?new=1" className="rounded bg-brand-red px-2.5 py-1 text-sm font-semibold text-white hover:bg-brand-red/90">
                {newThisWeek} new this week
              </Link>
            )}
          </div>
        </div>

        <form className="mt-6 flex flex-wrap items-end gap-3 text-sm" role="search">
          {showAll && <input type="hidden" name="all" value="1" />}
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
            <input type="date" name="from" defaultValue={userFrom} className="rounded border border-rule bg-white px-2 py-1" />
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
            <label className="flex items-center gap-2"><input type="checkbox" name="fav" value="1" defaultChecked={f.favoritesOnly} /> Favorites only</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="hidden" value="1" defaultChecked={f.showHidden} /> Include hidden bills</label>
          </div>
          <button className="rounded bg-ink px-3 py-1.5 font-medium text-white hover:bg-ink/85">Filter</button>
          {filtered && <Link href="/" className="py-1.5 text-slate hover:text-ink">Clear</Link>}
        </form>

        <p className="mt-6 text-sm text-slate">
          {total} {total === 1 ? "bill" : "bills"}
          {pages > 1 && `, page ${page} of ${pages}`}
          {sessionView && (
            <>
              {" "}in the current session (introduced or prefiled since {fmtDate(sessionStart)}).{" "}
              <Link href={keep({ all: "1" })} className="underline hover:text-ink">Show all years</Link>
            </>
          )}
          {showAll && (
            <>
              {" "}from all years.{" "}
              <Link href={keep({})} className="underline hover:text-ink">Current session only</Link>
            </>
          )}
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
                    {b.favorite && <span className="mr-1 text-amber-500" title="Favorite" aria-label="Favorite">★</span>}
                    {b.identifier}
                    {b.source !== "openstates" && (
                      <span className="block text-xs font-normal text-slate">{b.source === "legiscan" ? "via LegiScan" : "from state site"}</span>
                    )}
                  </span>
                  <span className="col-span-2 font-serif text-[15px] leading-snug sm:col-span-1">
                    {isPriorityBill(b, priority) && (
                      <span className="mr-2 inline-block rounded bg-brand-red px-1.5 py-px align-[2px] font-sans text-[11px] font-semibold uppercase tracking-wide text-white" title="Priority topic: shown at the top of the list">Priority</span>
                    )}
                    {b.title}
                    {b.sponsors.length > 0 && (
                      <span className="mt-0.5 block font-sans text-xs text-slate">
                        {sponsorLabel(b.sponsors.find((s) => s.primary) ?? b.sponsors[0])}
                        {b.sponsors.length > 1 && ` + ${b.sponsors.length - 1} more`}
                      </span>
                    )}
                  </span>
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
