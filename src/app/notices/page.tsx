import Link from "next/link";
import { getDb } from "@/db/client";
import { listNotices, listNoticeStates } from "@/lib/notices/query";
import { Header } from "@/components/Header";
import { stateCode } from "@/lib/states";

export const dynamic = "force-dynamic";

const fmtDay = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function NoticesPage({ searchParams }: { searchParams: Promise<{ state?: string; closed?: string }> }) {
  const p = await searchParams;
  const closed = p.closed === "1";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());
  const db = getDb();
  const [rows, states] = await Promise.all([listNotices(db, { today, state: p.state || undefined, closed }), listNoticeStates(db)]);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Notices</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate">
          Proposed election rules, scope statements, draft guidance and other chances to comment, from the state pages listed in Settings, checked about once a week.
          Open notices are sorted by the next deadline or hearing. Always confirm dates on the notice itself.
        </p>

        <form className="mt-6 flex flex-wrap items-end gap-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-slate">State</span>
            <select name="state" defaultValue={p.state ?? ""} className="rounded border border-rule bg-white px-2 py-1.5">
              <option value="">All states</option>
              {states.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 py-1.5">
            <input type="checkbox" name="closed" value="1" defaultChecked={closed} /> Closed and older notices instead
          </label>
          <button className="rounded bg-ink px-3 py-1.5 font-medium text-white hover:bg-ink/85">Show</button>
        </form>

        {rows.length === 0 ? (
          <div className="mt-6 border-t border-rule py-12 text-slate">
            {closed ? "No closed notices yet." : "No open notices found yet. Pages are checked daily, a few at a time, so the list fills in over the first week."}
          </div>
        ) : (
          <ul className="mt-6 border-t border-rule">
            {rows.map((n) => (
              <li key={n.id} className="grid grid-cols-[3.5rem_1fr] gap-x-4 border-b border-rule py-4 sm:grid-cols-[3.5rem_1fr_13rem]">
                <span className="row-span-2 font-serif text-2xl font-semibold leading-none text-ink/80" title={n.source.state}>
                  {stateCode(n.source.state)}
                </span>
                <div>
                  <p className="text-xs text-slate">{[n.noticeType, n.agency].filter(Boolean).join(", ")}</p>
                  <p className="font-serif text-[15px] leading-snug">
                    {n.url ? <a href={n.url} target="_blank" rel="noreferrer" className="hover:underline">{n.title}</a> : n.title}
                  </p>
                  {n.summary && <p className="mt-1 text-sm text-slate">{n.summary}</p>}
                  <p className="mt-1 text-xs text-slate">
                    Found on <a href={n.source.url.replaceAll("{year}", today.slice(0, 4))} target="_blank" rel="noreferrer" className="underline">{n.source.name}</a>
                    {n.publishedDate && `, published ${fmtDay(n.publishedDate)}`}
                  </p>
                </div>
                <dl className="mt-2 space-y-0.5 text-sm sm:mt-0">
                  {n.commentDeadline && (
                    <div className="flex gap-2"><dt className="text-slate">Comments due</dt><dd className={!closed ? "font-semibold text-brand-red" : ""}>{fmtDay(n.commentDeadline)}</dd></div>
                  )}
                  {n.hearingDate && (
                    <div className="flex gap-2"><dt className="text-slate">Hearing</dt><dd className={!closed && n.hearingDate >= today ? "font-semibold text-brand-red" : ""}>{fmtDay(n.hearingDate)}</dd></div>
                  )}
                  {!n.commentDeadline && !n.hearingDate && <p className="text-slate">No deadline listed</p>}
                </dl>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-8 text-sm text-slate">
          Missing a place a state posts notices? An admin can add the page in <Link href="/settings" className="underline">Settings</Link>.
        </p>
      </main>
    </>
  );
}
