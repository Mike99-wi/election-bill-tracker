import Link from "next/link";
import { getDb } from "@/db/client";
import { listMeetings } from "@/lib/meetings/query";
import { listNotices } from "@/lib/notices/query";
import { daysLeft, daysLeftLabel, SOON_DAYS } from "@/lib/notices/present";
import { FEDERAL } from "@/lib/federal/register";
import { humanPageUrl } from "@/lib/meetings/feeds";
import { FEDERAL_BODIES } from "@/lib/federal/bodies";
import { Header } from "@/components/Header";

export const dynamic = "force-dynamic";

const fmtDay = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function FederalPage({ searchParams }: { searchParams: Promise<{ closed?: string }> }) {
  const p = await searchParams;
  const closed = p.closed === "1";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());
  const db = getDb();
  const [meetingRows, noticeRows] = await Promise.all([
    listMeetings(db, { today, state: FEDERAL }),
    listNotices(db, { today, state: FEDERAL, closed }),
  ]);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl space-y-12 px-6 py-8">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Federal Election Administration</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate">
            Meetings, hearings, rules and comment deadlines from the federal bodies that shape how elections are run. Agency meetings and rules come from
            the Federal Register; committee hearings from the committees&apos; own pages. Always confirm details on the linked notice.
          </p>
        </div>

        <section>
          <h2 className="border-b border-rule pb-1 text-lg font-semibold">Upcoming meetings and hearings</h2>
          {meetingRows.length === 0 ? (
            <p className="py-6 text-sm text-slate">Nothing scheduled yet. Sources are checked about once a week.</p>
          ) : (
            <ul>
              {meetingRows.map((m) => (
                <li key={m.id} className="grid gap-x-4 border-b border-rule py-3 sm:grid-cols-[11rem_1fr_auto]">
                  <span className="text-sm font-semibold">{fmtDay(m.date)}<span className="block font-normal text-slate">{m.time ?? "Time not listed"}</span></span>
                  <div>
                    <p className="text-xs text-slate">{m.source.name}</p>
                    <p className="font-serif text-[15px] leading-snug">{m.title}</p>
                    {m.location && <p className="text-sm text-slate">{m.location}</p>}
                    {m.electionItems && <p className="mt-1 text-sm">Election items: {m.electionItems}</p>}
                    {m.via === "backup" && <p className="mt-1 text-xs text-amber-800">From the agency&apos;s own page while the Federal Register source was down. Confirm there.</p>}
                  </div>
                  <div className="flex gap-3 text-sm font-medium sm:justify-end">
                    {m.agendaUrl && <a href={m.agendaUrl} target="_blank" rel="noreferrer" className="text-st-new hover:underline">Agenda</a>}
                    <a href={m.detailUrl ?? m.source.backupUrl ?? humanPageUrl(m.source.url)} target="_blank" rel="noreferrer" className="text-st-new hover:underline">Notice</a>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-1">
            <h2 className="text-lg font-semibold">{closed ? "Closed and older rules and notices" : "Rules, notices and comment deadlines"}</h2>
            <Link href={closed ? "/federal" : "/federal?closed=1"} className="text-sm text-slate hover:text-ink">
              {closed ? "Show open ones" : "Show closed and older"}
            </Link>
          </div>
          {noticeRows.length === 0 ? (
            <p className="py-6 text-sm text-slate">{closed ? "Nothing here yet." : "Nothing open for comment right now."}</p>
          ) : (
            <ul>
              {noticeRows.map((n) => {
                const left = !closed && n.commentDeadline ? daysLeft(n.commentDeadline, today) : null;
                return (
                  <li key={n.id} className="grid gap-x-4 border-b border-rule py-3 sm:grid-cols-[1fr_15rem]">
                    <div>
                      <p className="text-xs text-slate">{[n.noticeType, n.agency].filter(Boolean).join(", ")}{n.publishedDate && `, published ${fmtDay(n.publishedDate)}`}</p>
                      <p className="font-serif text-[15px] leading-snug">
                        {n.url ? <a href={n.url} target="_blank" rel="noreferrer" className="hover:underline">{n.title}</a> : n.title}
                      </p>
                      {n.summary && <p className="mt-1 text-sm text-slate">{n.summary}</p>}
                    </div>
                    <div className="mt-2 text-sm sm:mt-0">
                      {n.commentDeadline ? (
                        <>
                          <p>
                            <span className="text-slate">Comments due </span>
                            <span className={!closed ? "font-semibold text-brand-red" : ""}>{fmtDay(n.commentDeadline)}</span>
                            {n.commentTime && <span>, {n.commentTime}</span>}
                          </p>
                          {left !== null && (
                            <p className={`text-xs ${left <= SOON_DAYS ? "font-semibold text-brand-red" : "text-slate"}`}>{daysLeftLabel(left)}</p>
                          )}
                        </>
                      ) : (
                        <p className="text-slate">No comment period</p>
                      )}
                      {n.commentUrl && (
                        <a href={n.commentUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-medium text-st-new underline">Comment on regulations.gov</a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <h2 className="border-b border-rule pb-1 text-lg font-semibold">Federal bodies to watch</h2>
          <ul>
            {FEDERAL_BODIES.map((b) => (
              <li key={b.name} className="grid gap-x-4 border-b border-rule py-3 sm:grid-cols-[1fr_10rem]">
                <div>
                  <a href={b.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">{b.name}</a>
                  <p className="text-sm text-slate">{b.what}</p>
                </div>
                <p className="text-xs text-slate sm:text-right">{b.tracked ? `Tracked here: ${b.tracked.toLowerCase()}` : "Not tracked automatically"}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
