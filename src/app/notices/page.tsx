import Link from "next/link";
import { getDb } from "@/db/client";
import { humanPageUrl } from "@/lib/meetings/feeds";
import { listNotices, listNoticeStates } from "@/lib/notices/query";
import { NOTICE_CATEGORIES, NEW_DAYS, SOON_DAYS, daysLeft, daysLeftLabel, type NoticeCategory } from "@/lib/notices/present";
import { Header } from "@/components/Header";
import { stateCode } from "@/lib/states";
import { toggleNoticeHidden } from "../actions";

export const dynamic = "force-dynamic";

const fmtDay = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

type Params = { state?: string; closed?: string; type?: string; hidden?: string };

export default async function NoticesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const closed = p.closed === "1";
  const includeHidden = p.hidden === "1";
  const type = NOTICE_CATEGORIES.some((c) => c.key === p.type) ? (p.type as NoticeCategory) : undefined;
  const now = new Date();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(now);
  const db = getDb();
  const [rows, states] = await Promise.all([
    listNotices(db, { today, state: p.state || undefined, closed, includeHidden, type, excludeState: "Federal" }),
    listNoticeStates(db),
  ]);
  const newSince = now.getTime() - NEW_DAYS * 86_400_000;
  const newCount = rows.filter((n) => n.firstSeenAt.getTime() >= newSince && !n.hidden).length;
  const select = "rounded border border-rule bg-white px-2 py-1.5";

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Notices</h1>
          {newCount > 0 && !closed && (
            <span className="rounded bg-brand-red px-2 py-0.5 text-sm font-semibold text-white">{newCount} new this week</span>
          )}
        </div>
        <p className="mt-2 max-w-2xl text-sm text-slate">
          Proposed election rules, scope statements, draft guidance and other chances to comment, from the state pages listed in Settings, checked about once a week.
          Open notices are sorted by the next deadline or hearing. Always confirm dates on the notice itself.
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
              {NOTICE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 py-1.5">
            <input type="checkbox" name="closed" value="1" defaultChecked={closed} /> Closed and older instead
          </label>
          <label className="flex items-center gap-2 py-1.5">
            <input type="checkbox" name="hidden" value="1" defaultChecked={includeHidden} /> Include hidden
          </label>
          <button className="rounded bg-ink px-3 py-1.5 font-medium text-white hover:bg-ink/85">Show</button>
        </form>

        {rows.length === 0 ? (
          <div className="mt-6 border-t border-rule py-12 text-slate">
            {closed
              ? "No closed notices match."
              : p.state || type
                ? "No open notices match these filters."
                : "No open notices found yet. Pages are checked daily, a few at a time, so the list fills in over the first week."}
          </div>
        ) : (
          <ul className="mt-6 border-t border-rule">
            {rows.map((n) => {
              const isNew = n.firstSeenAt.getTime() >= newSince;
              const left = !closed && n.commentDeadline ? daysLeft(n.commentDeadline, today) : null;
              const soon = left !== null && left <= SOON_DAYS;
              return (
                <li
                  key={n.id}
                  className={`grid grid-cols-[3.5rem_1fr] gap-x-4 border-b border-rule py-4 sm:grid-cols-[3.5rem_1fr_14rem] ${n.hidden ? "opacity-60" : ""}`}
                >
                  <span className="row-span-2 font-serif text-2xl font-semibold leading-none text-ink/80" title={n.source.state}>
                    {stateCode(n.source.state)}
                  </span>
                  <div>
                    <p className="flex flex-wrap items-center gap-2 text-xs text-slate">
                      {isNew && <span className="rounded bg-brand-red px-1.5 py-px font-semibold text-white">New</span>}
                      {n.hidden && <span className="rounded border border-rule px-1.5 py-px">Hidden</span>}
                      <span>{[n.noticeType, n.agency].filter(Boolean).join(", ")}</span>
                    </p>
                    <p className="mt-0.5 font-serif text-[15px] leading-snug">
                      {n.url ? <a href={n.url} target="_blank" rel="noreferrer" className="hover:underline">{n.title}</a> : n.title}
                    </p>
                    {n.summary && <p className="mt-1 text-sm text-slate">{n.summary}</p>}
                    <p className="mt-1 text-xs text-slate">
                      Found on <a href={humanPageUrl(n.source.url.replaceAll("{year}", today.slice(0, 4)))} target="_blank" rel="noreferrer" className="underline">{n.source.name}</a>
                      {n.publishedDate && `, published ${fmtDay(n.publishedDate)}`}
                    </p>
                  </div>
                  <div className="mt-2 flex flex-col gap-2 text-sm sm:mt-0">
                    <dl className="space-y-0.5">
                      {n.commentDeadline && (
                        <div>
                          <div className="flex gap-2">
                            <dt className="text-slate">Comments due</dt>
                            <dd className={!closed ? "font-semibold text-brand-red" : ""}>
                              {fmtDay(n.commentDeadline)}
                              {n.commentTime && <span className="font-normal">, {n.commentTime}</span>}
                            </dd>
                          </div>
                          {left !== null && (
                            <p className={`text-xs ${soon ? "font-semibold text-brand-red" : "text-slate"}`}>
                              {daysLeftLabel(left)}{soon && left > 0 ? ", closing soon" : ""}
                            </p>
                          )}
                        </div>
                      )}
                      {n.hearingDate && (
                        <div className="flex gap-2">
                          <dt className="text-slate">Hearing</dt>
                          <dd className={!closed && n.hearingDate >= today ? "font-semibold text-brand-red" : ""}>{fmtDay(n.hearingDate)}</dd>
                        </div>
                      )}
                      {!n.commentDeadline && !n.hearingDate && <p className="text-slate">No deadline listed</p>}
                    </dl>
                    {(n.commentHow || n.commentEmail || n.commentUrl || n.hearingDetails) && (
                      <div className="space-y-1 border-l-2 border-rule pl-2 text-xs">
                        <p className="font-semibold text-ink">How to comment</p>
                        {n.commentHow && <p>{n.commentHow}</p>}
                        {n.commentEmail && (
                          <p>Email: <a href={`mailto:${n.commentEmail}`} className="underline">{n.commentEmail}</a></p>
                        )}
                        {n.commentUrl && (
                          <p><a href={n.commentUrl} target="_blank" rel="noreferrer" className="font-medium text-st-new underline">Online comment form</a></p>
                        )}
                        {n.hearingDetails && <p><span className="text-slate">Hearing:</span> {n.hearingDetails}</p>}
                      </div>
                    )}
                    <form action={toggleNoticeHidden}>
                      <input type="hidden" name="noticeId" value={n.id} />
                      <input type="hidden" name="hide" value={String(!n.hidden)} />
                      <button className="text-xs text-slate underline hover:text-ink">{n.hidden ? "Show again" : "Hide"}</button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-8 text-sm text-slate">
          Hidden notices stay out of this list and the Monday email; tick &ldquo;Include hidden&rdquo; to bring one back.
          Missing a place a state posts notices? An admin can add the page in <Link href="/settings" className="underline">Settings</Link>.
        </p>
      </main>
    </>
  );
}
