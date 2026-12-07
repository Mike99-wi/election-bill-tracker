import { Header } from "@/components/Header";
import { stateCode } from "@/lib/states";
import { CATEGORIES, IRREGULARITIES, calendarEvents, type Category } from "@/lib/calendar/deadlines";

const fmtDay = (d: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
const monthLabel = (d: string) => fmtDay(`${d.slice(0, 7)}-01`, { month: "long", year: "numeric" });
const categoryLabel = (k: Category) => CATEGORIES.find((c) => c.key === k)?.label ?? k;

type Params = { state?: string; type?: string; year?: string; past?: string };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());
  const type = CATEGORIES.some((c) => c.key === p.type) ? (p.type as Category) : undefined;
  const year = p.year === "2027" || p.year === "2028" ? p.year : undefined;
  const showPast = p.past === "1";
  const all = calendarEvents();
  const states = [...new Set(all.map((e) => e.state))].sort();
  const rows = all.filter(
    (e) =>
      (!p.state || e.state === p.state) &&
      (!type || e.category === type) &&
      (!year || e.date.startsWith(year) || e.endDate?.startsWith(year)) &&
      (showPast || (e.endDate ?? e.date) >= today),
  );
  const months = new Map<string, typeof rows>();
  for (const e of rows) {
    const k = e.date.slice(0, 7);
    months.set(k, [...(months.get(k) ?? []), e]);
  }
  const notes = IRREGULARITIES.filter((i) => (!p.state || i.state === p.state) && (!type || i.category === type));
  const select = "rounded border border-rule bg-white px-2 py-1.5";

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Election Deadlines</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate">
          Statutory election deadlines for 2027 and 2028 in the ten tracked states: ballot access, poll workers, logic and accuracy testing,
          observers, ballot processing and the canvass. Each date is worked out from the statute linked beside it, as of December 2026.
          Laws and election dates can change, and counties often set earlier internal deadlines, so confirm with the state&apos;s election calendar before relying on a date.
        </p>

        <form className="mt-6 flex flex-wrap items-end gap-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-slate">State</span>
            <select name="state" defaultValue={p.state ?? ""} className={select}>
              <option value="">All states</option>
              {states.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate">Type</span>
            <select name="type" defaultValue={type ?? ""} className={select}>
              <option value="">All types</option>
              {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate">Year</span>
            <select name="year" defaultValue={year ?? ""} className={select}>
              <option value="">2027 and 2028</option>
              <option value="2027">2027</option>
              <option value="2028">2028</option>
            </select>
          </label>
          <label className="flex items-center gap-2 py-1.5">
            <input type="checkbox" name="past" value="1" defaultChecked={showPast} /> Include past dates
          </label>
          <button className="rounded bg-ink px-3 py-1.5 font-medium text-white hover:bg-ink/85">Show</button>
        </form>

        {rows.length === 0 ? (
          <div className="mt-6 border-t border-rule py-12 text-slate">No dates match these filters.</div>
        ) : (
          [...months].map(([month, list]) => (
            <section key={month} className="mt-8">
              <h2 className="border-b-2 border-ink pb-1 font-serif text-xl font-semibold">{monthLabel(month)}</h2>
              <ul>
                {list.map((e, i) => {
                  const isElection = e.category === "election";
                  return (
                    <li key={`${e.date}-${e.state}-${i}`} className="grid grid-cols-[6.5rem_3rem_1fr] gap-x-4 border-b border-rule py-3 text-sm">
                      <span className={`font-semibold ${isElection ? "text-brand-red" : ""}`}>
                        {fmtDay(e.date)}
                        {e.endDate && <span className="block font-normal text-slate">to {fmtDay(e.endDate)}</span>}
                      </span>
                      <span className="font-serif text-lg font-semibold leading-none text-ink/80" title={e.state}>{stateCode(e.state)}</span>
                      <div>
                        <p className="text-xs text-slate">{categoryLabel(e.category)}</p>
                        <p className={`font-serif text-[15px] leading-snug ${isElection ? "font-semibold text-brand-red" : ""}`}>{e.title}</p>
                        {!isElection && (
                          <p className="mt-0.5 text-slate">
                            {e.rule} <a href={e.url} target="_blank" rel="noreferrer" className="whitespace-nowrap underline">{e.cite}</a>
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}

        <section className="mt-12 border-t-4 border-brand-red pt-4">
          <h2 className="font-serif text-2xl font-semibold">Irregularities and gaps</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate">
            Places where a state has no deadline, sets it somewhere other than statute, or works differently from the others.
          </p>
          {notes.length === 0 ? (
            <p className="mt-4 text-sm text-slate">None for these filters.</p>
          ) : (
            <ul className="mt-4">
              {notes.map((n, i) => (
                <li key={i} className="grid grid-cols-[3rem_1fr] gap-x-4 border-b border-rule py-3 text-sm">
                  <span className="font-serif text-lg font-semibold leading-none text-ink/80" title={n.state}>{stateCode(n.state)}</span>
                  <div>
                    <p className="text-xs text-slate">{categoryLabel(n.category)}</p>
                    <p>
                      {n.note} <a href={n.url} target="_blank" rel="noreferrer" className="whitespace-nowrap text-slate underline">{n.cite}</a>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
