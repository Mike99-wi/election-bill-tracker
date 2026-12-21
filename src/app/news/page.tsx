import Link from "next/link";
import { Header } from "@/components/Header";
import { stateCode } from "@/lib/states";
import { NEWS_TOPICS, SAMPLE_STORIES, type NewsTopic } from "@/lib/news/sample";

export const dynamic = "force-dynamic";

const fmtDay = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

type Params = { state?: string; topic?: string };

export default async function LocalNewsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const topic = NEWS_TOPICS.some((t) => t.key === p.topic) ? (p.topic as NewsTopic) : undefined;
  const states = [...new Set(SAMPLE_STORIES.map((s) => s.state))].sort();
  const rows = SAMPLE_STORIES.filter((s) => (!p.state || s.state === p.state) && (!topic || s.topics.includes(topic)));
  const newCount = SAMPLE_STORIES.filter((s) => s.isNew).length;
  const topicLabel = (k: NewsTopic) => NEWS_TOPICS.find((t) => t.key === k)!.label;
  const select = "rounded border border-rule bg-white px-2 py-1.5";

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div role="note" className="mb-6 rounded border-2 border-dashed border-amber-500 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>Mockup.</strong> These stories and outlets are made up to show the layout. Nothing on this page is real news, and it isn&apos;t checking any sources yet.
        </div>

        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Local News</h1>
          <span className="rounded bg-brand-red px-2 py-0.5 text-sm font-semibold text-white">{newCount} new this week</span>
        </div>
        <p className="mt-2 max-w-2xl text-sm text-slate">
          Local reporting on election offices, county boards and clerks in the states you monitor, matched with the same election keywords as bills.
          Checked daily. Stories tied to a bill, meeting or notice on this site link to it.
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
            <span className="text-slate">Topic</span>
            <select name="topic" defaultValue={topic ?? ""} className={select}>
              <option value="">All topics</option>
              {NEWS_TOPICS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
          </label>
          <button className="rounded bg-ink px-3 py-1.5 font-medium text-white hover:bg-ink/85">Show</button>
          {(p.state || topic) && <Link href="/news" className="py-1.5 text-slate hover:text-ink">Clear</Link>}
        </form>

        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_17rem]">
          {rows.length === 0 ? (
            <p className="border-t border-rule py-12 text-slate">No sample stories match these filters.</p>
          ) : (
            <ul className="border-t border-rule">
              {rows.map((s) => (
                <li key={s.id} className="grid grid-cols-[3.5rem_1fr] gap-x-4 border-b border-rule py-4">
                  <span className="font-serif text-2xl font-semibold leading-none text-ink/80" title={s.state}>{stateCode(s.state)}</span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-xs text-slate">
                      {s.isNew && <span className="rounded bg-brand-red px-1.5 py-px font-semibold text-white">New</span>}
                      <span>{s.place}</span>
                      <span aria-hidden="true">·</span>
                      <span>{s.outlet}</span>
                      <span aria-hidden="true">·</span>
                      <span>{fmtDay(s.published)}</span>
                    </p>
                    <p className="mt-1 font-serif text-[17px] leading-snug">
                      <span className="cursor-not-allowed" title="Opens the story on the outlet's site (not in the mockup)">{s.headline}</span>
                    </p>
                    <p className="mt-1 max-w-[70ch] text-sm text-ink/80">{s.snippet}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      {s.topics.map((t) => (
                        <Link key={t} href={`/news?topic=${t}`} className="rounded-full border border-rule bg-white px-2 py-0.5 text-slate hover:border-ink hover:text-ink">{topicLabel(t)}</Link>
                      ))}
                      <span className="text-slate">Matched {s.matched.join(", ")}</span>
                    </div>
                    {s.related && (
                      <p className="mt-2 text-sm">
                        <span className="text-slate">On this site: </span>
                        <Link href={s.related.href} className="font-medium text-st-new hover:underline">{s.related.label}</Link>
                      </p>
                    )}
                    <div className="mt-2 flex gap-4 text-xs text-slate">
                      <button type="button" disabled className="underline disabled:cursor-not-allowed" title="Not in the mockup">☆ Favorite</button>
                      <button type="button" disabled className="underline disabled:cursor-not-allowed" title="Not in the mockup">Hide</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <aside className="self-start rounded border border-rule bg-white p-5 text-sm">
            <h2 className="font-semibold">How it would work</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-slate">
              <li>Reads local outlets&apos; news feeds and a news search for each monitored state and county, once a day.</li>
              <li>Keeps stories that match the election keywords in Settings, and drops ones you hide.</li>
              <li>Links a story to a bill, meeting or notice when it names the same county board or bill number.</li>
              <li>New stories could go in the Monday email under their own heading.</li>
              <li>States and counties come from Settings, so you can change them any time.</li>
            </ul>
          </aside>
        </div>
      </main>
    </>
  );
}
