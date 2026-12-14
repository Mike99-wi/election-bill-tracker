import Link from "next/link";
import { getDb } from "@/db/client";
import { humanPageUrl } from "@/lib/meetings/feeds";
import { listMeetings, listMeetingStates } from "@/lib/meetings/query";
import { Header } from "@/components/Header";
import { stateCode } from "@/lib/states";

export const dynamic = "force-dynamic";

const KIND_LABEL = { election: "Election board", certification: "Canvass / ballot board", general: "County board" } as const;
const dayLabel = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<{ state?: string; past?: string }> }) {
  const p = await searchParams;
  const past = p.past === "1";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());
  const db = getDb();
  const [rows, states] = await Promise.all([listMeetings(db, { today, state: p.state || undefined, past, excludeState: "Federal" }), listMeetingStates(db)]);
  const byDay = new Map<string, typeof rows>();
  for (const r of rows) byDay.set(r.date, [...(byDay.get(r.date) ?? []), r]);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Public Meeting Calendar</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate">
          Public election board meetings from the state and county pages listed in Settings, checked about once a week. Always confirm the time on the board&apos;s own page before you go.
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
            <input type="checkbox" name="past" value="1" defaultChecked={past} /> Past 30 days instead
          </label>
          <button className="rounded bg-ink px-3 py-1.5 font-medium text-white hover:bg-ink/85">Show</button>
        </form>

        {rows.length === 0 ? (
          <div className="mt-6 border-t border-rule py-12 text-slate">
            {past ? "Nothing in the past 30 days." : "Nothing upcoming found yet. Pages are checked daily, a few at a time, so the list fills in over the first week."}
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            {[...byDay.entries()].map(([day, items]) => (
              <section key={day}>
                <h2 className="border-b border-rule pb-1 text-sm font-semibold">{dayLabel(day)}</h2>
                <ul>
                  {items.map((m) => (
                    <li key={m.id} className="grid grid-cols-[3.5rem_1fr] gap-x-4 border-b border-rule py-3 sm:grid-cols-[3.5rem_6rem_1fr_auto]">
                      <span className="row-span-3 font-serif text-2xl font-semibold leading-none text-ink/80 sm:row-span-1" title={m.source.state}>
                        {stateCode(m.source.state)}
                      </span>
                      <span className="text-sm text-slate">{m.time ?? "Time not listed"}</span>
                      <div>
                        <p className="font-serif text-[15px] leading-snug">
                          {m.entryType !== "meeting" && (
                            <span className="mr-2 rounded border border-rule px-1.5 py-0.5 font-sans text-xs font-medium text-slate">
                              {m.entryType === "deadline" ? "Deadline" : "Training"}
                            </span>
                          )}
                          {m.source.name}: {m.title}
                        </p>
                        {m.location && <p className="text-sm text-slate">{m.location}</p>}
                        {m.via === "backup" && (
                          <p className="mt-1 text-xs text-amber-800">
                            From the board&apos;s backup source while its main page is down. Confirm on the board&apos;s own page.
                          </p>
                        )}
                        {m.electionItems && <p className="mt-1 text-sm">Election items: {m.electionItems}</p>}
                        <p className="mt-1 text-xs text-slate">{KIND_LABEL[m.source.kind]}</p>
                      </div>
                      <div className="flex gap-3 text-sm font-medium sm:justify-end">
                        {m.agendaUrl && <a href={m.agendaUrl} target="_blank" rel="noreferrer" className="text-st-new hover:underline">Agenda</a>}
                        <a href={m.detailUrl ?? humanPageUrl(m.source.url)} target="_blank" rel="noreferrer" className="text-st-new hover:underline">{m.entryType === "meeting" ? "Meeting page" : "Details"}</a>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        <p className="mt-8 text-sm text-slate">
          Missing a board? An admin can add its meeting page in <Link href="/settings" className="underline">Settings</Link>.
        </p>
      </main>
    </>
  );
}
