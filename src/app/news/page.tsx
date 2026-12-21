import Link from "next/link";
import { getDb } from "@/db/client";
import { Header } from "@/components/Header";
import { stateCode } from "@/lib/states";
import { NEWS_TOPICS, type NewsTopic } from "@/lib/news/match";
import { listNews, listNewsStates, NEW_DAYS } from "@/lib/news/query";
import { toggleNewsFavorite, toggleNewsHidden } from "../actions";

export const dynamic = "force-dynamic";

const fmtDay = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });

type Params = { state?: string; topic?: string; medium?: string; fav?: string; hidden?: string };

export default async function LocalNewsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const topic = NEWS_TOPICS.some((t) => t.key === p.topic) ? (p.topic as NewsTopic) : undefined;
  const medium = p.medium === "news" || p.medium === "social" ? p.medium : undefined;
  const favoritesOnly = p.fav === "1";
  const includeHidden = p.hidden === "1";
  const db = getDb();
  const now = new Date();
  const [{ rows, newCount }, states] = await Promise.all([
    listNews(db, { state: p.state || undefined, topic, medium, favoritesOnly, includeHidden }, now),
    listNewsStates(db),
  ]);
  const newSince = now.getTime() - NEW_DAYS * 86_400_000;
  const topicLabel = (k: string) => NEWS_TOPICS.find((t) => t.key === k)?.label ?? k;
  const select = "rounded border border-rule bg-white px-2 py-1.5";
  const filtered = Boolean(p.state || topic || medium || favoritesOnly || includeHidden);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Local News</h1>
          {newCount > 0 && <span className="rounded bg-brand-red px-2 py-0.5 text-sm font-semibold text-white">{newCount} new this week</span>}
        </div>
        <p className="mt-2 max-w-2xl text-sm text-slate">
          Local reporting and social posts about election offices, clerks, county boards, voter rolls, voting equipment and the canvass in the states you monitor.
          Election results and race coverage are left out. Checked daily from free news feeds, Reddit and Bluesky.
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
          <label className="flex flex-col gap-1">
            <span className="text-slate">From</span>
            <select name="medium" defaultValue={medium ?? ""} className={select}>
              <option value="">News and social</option>
              <option value="news">News only</option>
              <option value="social">Social only</option>
            </select>
          </label>
          <div className="flex flex-col gap-1.5 py-0.5">
            <label className="flex items-center gap-2"><input type="checkbox" name="fav" value="1" defaultChecked={favoritesOnly} /> Favorites only</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="hidden" value="1" defaultChecked={includeHidden} /> Include hidden</label>
          </div>
          <button className="rounded bg-ink px-3 py-1.5 font-medium text-white hover:bg-ink/85">Show</button>
          {filtered && <Link href="/news" className="py-1.5 text-slate hover:text-ink">Clear</Link>}
        </form>

        {rows.length === 0 ? (
          <p className="mt-6 border-t border-rule py-12 text-slate">
            {filtered ? "No stories match these filters." : "No stories yet. The feeds are read once a day; an admin can read them now from Settings."}
          </p>
        ) : (
          <ul className="mt-6 border-t border-rule">
            {rows.map((s) => {
              const when = s.publishedAt ?? s.firstSeenAt;
              const isNew = s.firstSeenAt.getTime() >= newSince;
              return (
                <li key={s.id} className={`grid grid-cols-[3.5rem_1fr] gap-x-4 border-b border-rule py-4 ${s.hidden ? "opacity-60" : ""}`}>
                  <span className="font-serif text-2xl font-semibold leading-none text-ink/80" title={s.state}>{stateCode(s.state)}</span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate">
                      {isNew && <span className="rounded bg-brand-red px-1.5 py-px font-semibold text-white">New</span>}
                      {s.medium === "social" && <span className="rounded border border-st-new px-1.5 py-px text-st-new">Social</span>}
                      {s.favorite && <span className="text-amber-500" aria-label="Favorite">★</span>}
                      {s.place && <><span>{s.place}</span><span aria-hidden="true">·</span></>}
                      {s.outlet && <><span>{s.outlet}</span><span aria-hidden="true">·</span></>}
                      <span>{fmtDay(when)}</span>
                    </p>
                    <p className="mt-1 font-serif text-[17px] leading-snug">
                      <a href={s.url} target="_blank" rel="noreferrer" className="hover:underline">{s.title}</a>
                    </p>
                    {s.snippet && <p className="mt-1 max-w-[70ch] text-sm text-ink/80">{s.snippet.length > 320 ? `${s.snippet.slice(0, 317)}…` : s.snippet}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      {s.topics.map((t) => (
                        <Link key={t} href={`/news?topic=${t}`} className="rounded-full border border-rule bg-white px-2 py-0.5 text-slate hover:border-ink hover:text-ink">{topicLabel(t)}</Link>
                      ))}
                      {s.matchedTerms.length > 0 && <span className="text-slate">Matched {s.matchedTerms.join(", ")}</span>}
                    </div>
                    <div className="mt-2 flex gap-4 text-xs text-slate">
                      <form action={toggleNewsFavorite}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="favorite" value={String(!s.favorite)} />
                        <button className="underline hover:text-ink">{s.favorite ? "★ Unfavorite" : "☆ Favorite"}</button>
                      </form>
                      <form action={toggleNewsHidden}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="hide" value={String(!s.hidden)} />
                        <button className="underline hover:text-ink">{s.hidden ? "Show again" : "Hide"}</button>
                      </form>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-8 text-sm text-slate">
          Feeds and searches for each state and county are listed in <Link href="/settings#news" className="underline">Settings</Link>, where an admin can add a local paper&apos;s feed, a subreddit or a search.
        </p>
      </main>
    </>
  );
}
