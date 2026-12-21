import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { filterTerms, ingestRuns, digestRecipients, meetingSources, noticeSources, billPages, backupChecks, newsFeeds, newsOutlets } from "@/db/schema";
import { NEWS_KINDS } from "@/lib/news/sources";
import { TARGET_STATES, pageUrl } from "@/lib/backup/pages";
import { statesNeedingWebsiteBackup } from "@/lib/backup/website";
import { readsFromFeed, humanPageUrl } from "@/lib/meetings/feeds";
import { JURISDICTIONS } from "@/lib/openstates/jurisdictions";
import { requireAdmin } from "@/lib/admin/require";
import { isMailConfigured } from "@/lib/mail/send";
import { Header } from "@/components/Header";
import { ResultForm } from "./forms";
import {
  addTermAction, removeTermAction, rescanAction, addRecipientAction, removeRecipientAction,
  signOutAdminAction, ingestNowAction, addSourceAction, toggleSourceAction, removeSourceAction, checkMeetingsNowAction,
  addNoticeSourceAction, toggleNoticeSourceAction, removeNoticeSourceAction, checkNoticesNowAction, sendTestEmailAction,
  runBackupsNowAction, setSourceBackupAction, addBillPageAction, toggleBillPageAction, removeBillPageAction,
  addNewsFeedAction, toggleNewsFeedAction, removeNewsFeedAction, checkNewsNowAction,
  addNewsOutletAction, toggleNewsOutletAction, removeNewsOutletAction,
} from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const LISTS = [
  { type: "include", title: "Keywords", help: "A bill is tracked if its title or summary contains any of these. Plurals and hyphen/space variants match automatically." },
  { type: "exclude", title: "Phrases to ignore", help: "Text removed before matching, so phrases like “election of directors” don’t pull in unrelated bills." },
  { type: "priority", title: "Priority topics", help: "Bills on these topics are tracked and always listed first on the Bills page, marked Priority." },
  { type: "subject", title: "Subject tags", help: "Bills tagged with any of these Open States subjects are tracked even without a keyword." },
] as const;

const fmt = (d: Date | null) =>
  d ? d.toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "still running";
const input = "rounded border border-rule bg-white px-2 py-1.5 text-sm";

const currentTime = () => new Date();

function legiscanStatus(checks: (typeof backupChecks.$inferSelect)[]) {
  const dayAgo = Date.now() - 26 * 3_600_000;
  return {
    legiscanOk: checks.filter((c) => c.lastSuccessAt && c.lastSuccessAt.getTime() > dayAgo).length,
    legiscanErrors: checks.filter((c) => c.lastError),
    lastLegiscan: checks.reduce<Date | null>((m, c) => (c.lastCheckedAt && (!m || c.lastCheckedAt > m) ? c.lastCheckedAt : m), null),
  };
}

export default async function SettingsPage() {
  await requireAdmin();
  const db = getDb();
  const mailOn = isMailConfigured();
  const meetingsOn = Boolean(process.env.FIRECRAWL_API_KEY);
  const legiscanOn = Boolean(process.env.LEGISCAN_API_KEY);
  const [terms, recipients, runs, sources, noticePages, legPages, legiscanChecks, statesDown, feeds, outlets] = await Promise.all([
    db.select().from(filterTerms).orderBy(filterTerms.term),
    db.select().from(digestRecipients).orderBy(digestRecipients.email),
    db.select().from(ingestRuns).orderBy(desc(ingestRuns.startedAt)).limit(20),
    db.select().from(meetingSources).orderBy(meetingSources.state, meetingSources.name),
    db.select().from(noticeSources).orderBy(noticeSources.state, noticeSources.name),
    db.select().from(billPages).orderBy(billPages.state, billPages.name),
    db.select().from(backupChecks).where(eq(backupChecks.source, "legiscan")),
    statesNeedingWebsiteBackup(db, currentTime()),
    db.select().from(newsFeeds).orderBy(newsFeeds.state, newsFeeds.place, newsFeeds.kind),
    db.select().from(newsOutlets).orderBy(newsOutlets.name),
  ]);
  const { legiscanOk, legiscanErrors, lastLegiscan } = legiscanStatus(legiscanChecks);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl space-y-14 px-6 py-8">
        <div className="flex items-baseline justify-between">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Settings</h1>
          <form action={signOutAdminAction}><button className="text-sm text-slate hover:text-ink">Lock Settings</button></form>
        </div>

        <section>
          <h2 className="text-lg font-semibold">What counts as an election bill</h2>
          <div className="mt-4 grid gap-8 md:grid-cols-2 xl:grid-cols-4">
            {LISTS.map((l) => (
              <div key={l.type}>
                <h3 className="font-medium">{l.title}</h3>
                <p className="mt-1 text-sm text-slate">{l.help}</p>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {terms.filter((t) => t.type === l.type).map((t) => (
                    <li key={t.id} className="flex items-center gap-1 rounded border border-rule bg-white py-0.5 pr-1 pl-2 text-sm">
                      {t.term}
                      <form action={removeTermAction}>
                        <input type="hidden" name="id" value={t.id} />
                        <button aria-label={`Remove ${t.term}`} className="px-1 text-slate hover:text-red-700">×</button>
                      </form>
                    </li>
                  ))}
                </ul>
                <ResultForm action={addTermAction} button="Add" className="mt-3">
                  <input type="hidden" name="type" value={l.type} />
                  <input name="term" required aria-label={`New ${l.title.toLowerCase()}`} className={`${input} flex-1`} />
                </ResultForm>
              </div>
            ))}
          </div>
          <div className="mt-6 max-w-xl">
            <p className="text-sm text-slate">
              List changes apply to new bills automatically. Re-scan applies them to bills already stored; bills that no longer match are hidden unless they have a hearing date. Broad words like “election” and “voter” count only in a bill’s title.
            </p>
            <ResultForm action={rescanAction} button="Re-scan stored bills" pendingLabel="Re-scanning…" className="mt-2" />
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Monday email</h2>
          {!mailOn && (
            <p className="mt-2 max-w-2xl rounded border border-rule bg-white p-3 text-sm">
              Email is off. To turn it on, add <code>RESEND_API_KEY</code> and <code>EMAIL_FROM</code> in the Vercel project&apos;s environment variables and redeploy. You can add people below now; they&apos;ll start getting the email once it&apos;s on.
            </p>
          )}
          <p className="mt-2 text-sm text-slate">Sent Mondays around 12:30 PM Central with the election bills found that week.</p>
          <ul className="mt-3 max-w-xl divide-y divide-rule border-y border-rule text-sm">
            {recipients.length === 0 && <li className="py-2 text-slate">No one yet.</li>}
            {recipients.map((r) => (
              <li key={r.email} className="flex items-center justify-between py-2">
                {r.email}
                <form action={removeRecipientAction}>
                  <input type="hidden" name="email" value={r.email} />
                  <button className="text-slate hover:text-red-700">Remove</button>
                </form>
              </li>
            ))}
          </ul>
          <ResultForm action={addRecipientAction} button="Add" className="mt-3 max-w-xl">
            <input name="email" type="email" required placeholder="name@yourcompany.com" aria-label="Email to add" className={`${input} flex-1`} />
          </ResultForm>
          <h3 className="mt-6 font-medium">Send a test email</h3>
          <p className="mt-1 max-w-xl text-sm text-slate">
            Sends the email as it would look right now to one address: bills found in the last 7 days, notices new this week or due in the next 3 weeks, and meetings in the next 14 days. It doesn&apos;t change the Monday schedule.
          </p>
          <ResultForm action={sendTestEmailAction} button="Send test email" pendingLabel="Sending…" className="mt-3 max-w-xl">
            <input name="email" type="email" required placeholder="you@yourcompany.com" aria-label="Send test email to" className={`${input} flex-1`} />
          </ResultForm>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Meeting pages</h2>
          {!meetingsOn && (
            <p className="mt-2 max-w-2xl rounded border border-rule bg-white p-3 text-sm">
              Meeting checks are off. Add <code>FIRECRAWL_API_KEY</code> in the Vercel project&apos;s environment variables and redeploy to turn them on.
            </p>
          )}
          <p className="mt-1 max-w-2xl text-sm text-slate">
            Each page is read about once a week (a few each weekday, around 1 PM Central; nothing runs on weekends). County boards marked &quot;County board&quot; meet about many things; only meetings whose title or agenda is clearly about elections (a canvass, ballots, polling places and so on) are kept.
          </p>
          <ResultForm action={checkMeetingsNowAction} button="Check due pages now" pendingLabel="Checking…" className="mt-3" />
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-slate">
              <tr className="border-b border-rule"><th className="py-2 font-normal">Board</th><th className="font-normal">Type</th><th className="font-normal">Last checked</th><th className="font-normal">Found</th><th className="font-normal">Problem</th><th /></tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.id} className={`border-b border-rule align-top ${s.active ? "" : "text-slate"}`}>
                  <td className="py-2 pr-3">
                    <span className="block text-xs text-slate">{s.state}</span>
                    <a href={humanPageUrl(s.url)} target="_blank" rel="noreferrer" className="hover:underline">{s.name}</a>
                    {readsFromFeed(s.url) && <span className="ml-2 rounded border border-rule px-1 text-xs text-slate" title="Read from the agency's feed, not through Firecrawl">Feed, no credits</span>}
                    <details className="mt-1 text-xs text-slate">
                      <summary className="cursor-pointer">
                        {s.backupUrl ? <>Backup: <a href={s.backupUrl} target="_blank" rel="noreferrer" className="underline">{new URL(s.backupUrl).hostname}</a></> : "Add a backup source"}
                      </summary>
                      <ResultForm action={setSourceBackupAction} button="Save backup" className="mt-1">
                        <input type="hidden" name="id" value={s.id} />
                        <input name="backupUrl" defaultValue={s.backupUrl ?? ""} placeholder="https://… official page or feed (blank to remove)" aria-label={`Backup source for ${s.name}`} className={`${input} min-w-72 flex-1`} />
                      </ResultForm>
                    </details>
                  </td>
                  <td className="pr-3">{{ election: "Election board", certification: "Canvass / ballot", general: "County board" }[s.kind]}</td>
                  <td className="pr-3">{s.lastCheckedAt ? fmt(s.lastCheckedAt) : "Not yet"}</td>
                  <td className="pr-3">{s.lastFound ?? "–"}</td>
                  <td className={`pr-3 ${s.lastVia === "backup" ? "text-amber-800" : "text-red-800"}`}>{s.lastError ?? ""}</td>
                  <td className="py-2">
                    <div className="flex items-start justify-end gap-3 whitespace-nowrap">
                    <ResultForm action={checkMeetingsNowAction} button="Check" pendingLabel="…" className="justify-end">
                      <input type="hidden" name="id" value={s.id} />
                    </ResultForm>
                    <form action={toggleSourceAction} className="py-1.5">
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="active" value={String(!s.active)} />
                      <button className="text-slate hover:text-ink">{s.active ? "Pause" : "Resume"}</button>
                    </form>
                    <form action={removeSourceAction} className="py-1.5">
                      <input type="hidden" name="id" value={s.id} />
                      <button className="text-slate hover:text-red-700">Remove</button>
                    </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ResultForm action={addSourceAction} button="Add meeting page" className="mt-4 max-w-4xl">
            <select name="state" required aria-label="State" className={input} defaultValue="">
              <option value="" disabled>State</option>
              <option value="Federal">Federal</option>
              {JURISDICTIONS.map((j) => <option key={j} value={j}>{j}</option>)}
            </select>
            <input name="name" required placeholder="Board name" aria-label="Board name" className={input} />
            <input name="url" type="url" required placeholder="https://… meeting page" aria-label="Meeting page address" className={`${input} min-w-64 flex-1`} />
            <select name="kind" aria-label="Type" className={input} defaultValue="election">
              <option value="election">Election board</option>
              <option value="certification">Canvass / ballot board</option>
              <option value="general">County board (filter for election items)</option>
            </select>
          </ResultForm>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Notice pages</h2>
          {!meetingsOn && (
            <p className="mt-2 max-w-2xl rounded border border-rule bg-white p-3 text-sm">
              Notice checks are off. Add <code>FIRECRAWL_API_KEY</code> in the Vercel project&apos;s environment variables and redeploy to turn them on.
            </p>
          )}
          <p className="mt-1 max-w-2xl text-sm text-slate">
            Pages where states post proposed election rules and other comment opportunities, each read about once a week (weekdays around 2 PM Central; nothing runs on weekends). Only election notices are kept; campaign finance, lobbying and ethics notices are left out. Write {"{year}"} in an address that changes every January.
          </p>
          <ResultForm action={checkNoticesNowAction} button="Check due pages now" pendingLabel="Checking…" className="mt-3" />
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-slate">
              <tr className="border-b border-rule"><th className="py-2 font-normal">Page</th><th className="font-normal">Last checked</th><th className="font-normal">Found</th><th className="font-normal">Problem</th><th /></tr>
            </thead>
            <tbody>
              {noticePages.map((s) => (
                <tr key={s.id} className={`border-b border-rule align-top ${s.active ? "" : "text-slate"}`}>
                  <td className="py-2 pr-3">
                    <span className="block text-xs text-slate">{s.state}</span>
                    <a href={s.url.replaceAll("{year}", String(new Date().getFullYear()))} target="_blank" rel="noreferrer" className="hover:underline">{s.name}</a>
                  </td>
                  <td className="pr-3">{s.lastCheckedAt ? fmt(s.lastCheckedAt) : "Not yet"}</td>
                  <td className="pr-3">{s.lastFound ?? "–"}</td>
                  <td className="pr-3 text-red-800">{s.lastError ?? ""}</td>
                  <td className="py-2">
                    <div className="flex items-start justify-end gap-3 whitespace-nowrap">
                    <ResultForm action={checkNoticesNowAction} button="Check" pendingLabel="…" className="justify-end">
                      <input type="hidden" name="id" value={s.id} />
                    </ResultForm>
                    <form action={toggleNoticeSourceAction} className="py-1.5">
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="active" value={String(!s.active)} />
                      <button className="text-slate hover:text-ink">{s.active ? "Pause" : "Resume"}</button>
                    </form>
                    <form action={removeNoticeSourceAction} className="py-1.5">
                      <input type="hidden" name="id" value={s.id} />
                      <button className="text-slate hover:text-red-700">Remove</button>
                    </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ResultForm action={addNoticeSourceAction} button="Add notice page" className="mt-4 max-w-4xl">
            <select name="state" required aria-label="State" className={input} defaultValue="">
              <option value="" disabled>State</option>
              <option value="Federal">Federal</option>
              {JURISDICTIONS.map((j) => <option key={j} value={j}>{j}</option>)}
            </select>
            <input name="name" required placeholder="Page name" aria-label="Page name" className={input} />
            <input name="url" required placeholder="https://… notices page" aria-label="Notice page address" className={`${input} min-w-64 flex-1`} />
          </ResultForm>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Daily bill check</h2>
          <p className="mt-1 max-w-xl text-sm text-slate">
            Runs eight times each morning, roughly 4 to 11 AM Central. Open States allows about 10 requests a minute, so each run covers what it can in about 3½ minutes and the next run continues where it stopped. To run it now, leave the box empty for every state or list a few (for example: Ohio, Texas). The first full load takes a day or two.
          </p>
          <ResultForm action={ingestNowAction} button="Check now" pendingLabel="Checking…" className="mt-3 max-w-xl">
            <input name="jurisdictions" placeholder="All states" aria-label="States to check" className={`${input} flex-1`} />
          </ResultForm>
          <table className="mt-6 w-full text-sm">
            <thead className="text-left text-slate">
              <tr className="border-b border-rule"><th className="py-2 font-normal">Started</th><th className="font-normal">Finished</th><th className="font-normal">States OK</th><th className="font-normal">Bills found (new)</th><th className="font-normal">Problems</th></tr>
            </thead>
            <tbody>
              {runs.length === 0 && <tr><td colSpan={5} className="py-3 text-slate">No runs yet.</td></tr>}
              {runs.map((r) => (
                <tr key={r.id} className="border-b border-rule align-top">
                  <td className="py-2">{fmt(r.startedAt)}</td>
                  <td>{fmt(r.finishedAt)}</td>
                  <td>{r.succeeded.length}{r.skipped.length > 0 && <span className="block text-slate">{r.skipped.length} left for next run</span>}</td>
                  <td>{r.billsFound} ({r.newBills})</td>
                  <td className="text-red-800">
                    {r.error ?? (r.failed.length ? r.failed.map((f) => `${f.jurisdiction}: ${f.error}`).join("; ") : <span className="text-slate">None</span>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h2 className="text-lg font-semibold">Bill backups</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate">
            Open States is the main source. Backups run only when needed: if Open States hasn&apos;t completed a check for a state in 48 hours, LegiScan fills in that state&apos;s matching bills (weekdays around noon Central), and Open States takes them over when it catches up. If neither Open States nor LegiScan has worked for one of the ten target states in 48 hours, Firecrawl reads that state&apos;s legislature pages below instead.
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            <li>
              <span className="font-medium">LegiScan:</span>{" "}
              {legiscanOn ? (
                <>
                  {lastLegiscan ? `last run ${fmt(lastLegiscan)}, ${legiscanOk} of ${JURISDICTIONS.length} states checked in the last day.` : "not run yet."}
                  {legiscanErrors.length > 0 && <span className="text-red-800"> Problems: {legiscanErrors.map((c) => `${c.jurisdiction}: ${c.lastError}`).join("; ")}</span>}
                </>
              ) : (
                <span>off. Create a free account at legiscan.com, then add <code>LEGISCAN_API_KEY</code> in the Vercel project&apos;s environment variables and redeploy.</span>
              )}
            </li>
            <li>
              <span className="font-medium">Legislature pages:</span>{" "}
              {meetingsOn ? (statesDown.length ? <span className="text-red-800">in use now for {statesDown.join(", ")}.</span> : "standing by; every target state has a working source.") : <span>off until <code>FIRECRAWL_API_KEY</code> is set.</span>}
            </li>
          </ul>
          <ResultForm action={runBackupsNowAction} button="Run backups now" pendingLabel="Running…" className="mt-3" />
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-slate">
              <tr className="border-b border-rule"><th className="py-2 font-normal">Legislature page</th><th className="font-normal">Last read</th><th className="font-normal">Bills found</th><th className="font-normal">Problem</th><th /></tr>
            </thead>
            <tbody>
              {legPages.map((p) => (
                <tr key={p.id} className={`border-b border-rule align-top ${p.active ? "" : "text-slate"}`}>
                  <td className="py-2 pr-3">
                    <span className="block text-xs text-slate">{p.state}</span>
                    <a href={pageUrl(p.url, currentTime())} target="_blank" rel="noreferrer" className="hover:underline">{p.name}</a>
                  </td>
                  <td className="pr-3">{p.lastCheckedAt ? fmt(p.lastCheckedAt) : "Not yet"}</td>
                  <td className="pr-3">{p.lastFound ?? "–"}</td>
                  <td className="pr-3 text-red-800">{p.lastError ?? ""}</td>
                  <td className="py-2">
                    <div className="flex items-start justify-end gap-3 whitespace-nowrap">
                      <ResultForm action={runBackupsNowAction} button="Check" pendingLabel="…" className="justify-end">
                        <input type="hidden" name="pageId" value={p.id} />
                      </ResultForm>
                      <form action={toggleBillPageAction} className="py-1.5">
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="active" value={String(!p.active)} />
                        <button className="text-slate hover:text-ink">{p.active ? "Pause" : "Resume"}</button>
                      </form>
                      <form action={removeBillPageAction} className="py-1.5">
                        <input type="hidden" name="id" value={p.id} />
                        <button className="text-slate hover:text-red-700">Remove</button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 max-w-2xl text-xs text-slate">Pages with &ldquo;check&rdquo; in the name may not list new bills with titles. Click Check once and fix the address if nothing comes back. In an address, {"{year}"} is the current year and {"{oddyear}"} the first year of the two-year session.</p>
          <ResultForm action={addBillPageAction} button="Add legislature page" className="mt-4 max-w-4xl">
            <select name="state" required aria-label="State" className={input} defaultValue="">
              <option value="" disabled>State</option>
              {TARGET_STATES.map((j) => <option key={j} value={j}>{j}</option>)}
            </select>
            <input name="name" required placeholder="Page name" aria-label="Page name" className={input} />
            <input name="url" required placeholder="https://… bill list" aria-label="Legislature page address" className={`${input} min-w-64 flex-1`} />
          </ResultForm>
        </section>
        <section id="news" className="mt-12">
          <h2 className="font-serif text-xl font-semibold">Local News feeds</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate">
            Free news searches and feeds read once a day for the Local News page. Stories are kept only when they&apos;re about election administration, come from an outlet on the list below, and aren&apos;t results coverage.
            Reddit and Bluesky searches are used only to find articles: a post&apos;s linked article is kept when it&apos;s from a listed outlet, and the post itself isn&apos;t shown.
            {!(process.env.BLUESKY_HANDLE && process.env.BLUESKY_APP_PASSWORD) && <> Bluesky search needs a free login: add <code>BLUESKY_HANDLE</code> and <code>BLUESKY_APP_PASSWORD</code> (an app password from Bluesky&apos;s settings) in Vercel, then resume its feeds.</>}
          </p>
          <ResultForm action={checkNewsNowAction} button="Check all feeds now" pendingLabel="Reading…" className="mt-3" />
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-slate">
              <tr className="border-b border-rule"><th className="py-2 font-normal">Feed</th><th className="font-normal">Last read</th><th className="font-normal">New stories</th><th className="font-normal">Problem</th><th /></tr>
            </thead>
            <tbody>
              {feeds.map((f) => (
                <tr key={f.id} className={`border-b border-rule align-top ${f.active ? "" : "text-slate"}`}>
                  <td className="py-2 pr-3">
                    <span className="block text-xs text-slate">{f.place ? `${f.place}, ` : ""}{f.state} · {NEWS_KINDS.find((k) => k.key === f.kind)?.label ?? f.kind}</span>
                    <span className="break-all">{f.query}</span>
                  </td>
                  <td className="pr-3 whitespace-nowrap">{f.lastCheckedAt ? fmt(f.lastCheckedAt) : "Not yet"}</td>
                  <td className="pr-3">{f.lastFound ?? "–"}</td>
                  <td className="pr-3 text-red-800">{f.lastError ?? ""}</td>
                  <td className="py-2">
                    <div className="flex items-start justify-end gap-3 whitespace-nowrap">
                      <ResultForm action={checkNewsNowAction} button="Check" pendingLabel="…" className="justify-end">
                        <input type="hidden" name="feedId" value={f.id} />
                      </ResultForm>
                      <form action={toggleNewsFeedAction} className="py-1.5">
                        <input type="hidden" name="id" value={f.id} />
                        <input type="hidden" name="active" value={String(!f.active)} />
                        <button className="text-slate hover:text-ink">{f.active ? "Pause" : "Resume"}</button>
                      </form>
                      <form action={removeNewsFeedAction} className="py-1.5">
                        <input type="hidden" name="id" value={f.id} />
                        <button className="text-slate hover:text-red-700">Remove</button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ResultForm action={addNewsFeedAction} button="Add feed" className="mt-4 max-w-4xl">
            <select name="state" required aria-label="State" className={input} defaultValue="">
              <option value="" disabled>State</option>
              {JURISDICTIONS.map((j) => <option key={j} value={j}>{j}</option>)}
            </select>
            <input name="place" placeholder="County or city (optional)" aria-label="County or city" className={input} />
            <select name="kind" required aria-label="Feed type" className={input} defaultValue="google">
              {NEWS_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
            </select>
            <input name="query" required placeholder="Search words, feed address, or subreddit|words" aria-label="Search words or feed address" className={`${input} min-w-64 flex-1`} />
          </ResultForm>
          <ul className="mt-2 max-w-2xl list-disc pl-5 text-xs text-slate">
            {NEWS_KINDS.map((k) => <li key={k.key}><span className="font-medium">{k.label}:</span> {k.help}</li>)}
          </ul>
        </section>

        <section id="outlets" className="mt-12">
          <h2 className="font-serif text-xl font-semibold">News outlets</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate">
            Local News shows stories only from these outlets, matched on the outlet&apos;s name as news searches show it or on its web address.
            Local TV and radio stations with call letters (like WTOL or KSAT) and public radio are included without being listed.
          </p>
          <ul className="mt-4 grid max-w-4xl gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {outlets.map((o) => (
              <li key={o.id} className={`flex items-baseline justify-between gap-3 border-b border-rule py-1 ${o.active ? "" : "text-slate line-through"}`}>
                <span className="min-w-0 truncate">{o.name}{o.domain && <span className="ml-2 text-xs text-slate">{o.domain}</span>}</span>
                <span className="flex shrink-0 gap-3 text-xs">
                  <form action={toggleNewsOutletAction}>
                    <input type="hidden" name="id" value={o.id} />
                    <input type="hidden" name="active" value={String(!o.active)} />
                    <button className="text-slate hover:text-ink">{o.active ? "Pause" : "Resume"}</button>
                  </form>
                  <form action={removeNewsOutletAction}>
                    <input type="hidden" name="id" value={o.id} />
                    <button className="text-slate hover:text-red-700">Remove</button>
                  </form>
                </span>
              </li>
            ))}
          </ul>
          <ResultForm action={addNewsOutletAction} button="Add outlet" className="mt-4 max-w-2xl">
            <input name="name" required placeholder="Outlet name, e.g. Milwaukee Journal Sentinel" aria-label="Outlet name" className={`${input} min-w-64 flex-1`} />
            <input name="domain" placeholder="Web address (optional), e.g. jsonline.com" aria-label="Web address" className={input} />
          </ResultForm>
        </section>
      </main>
    </>
  );
}
