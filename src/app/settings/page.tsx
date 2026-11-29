import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { filterTerms, ingestRuns, digestRecipients } from "@/db/schema";
import { requireAdmin } from "@/lib/admin/require";
import { isMailConfigured } from "@/lib/mail/send";
import { Header } from "@/components/Header";
import { ResultForm } from "./forms";
import {
  addTermAction, removeTermAction, rescanAction, addRecipientAction, removeRecipientAction,
  signOutAdminAction, ingestNowAction,
} from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const LISTS = [
  { type: "include", title: "Keywords", help: "A bill is tracked if its title or summary contains any of these. Plurals and hyphen/space variants match automatically." },
  { type: "exclude", title: "Phrases to ignore", help: "Text removed before matching, so phrases like “election of directors” don’t pull in unrelated bills." },
  { type: "subject", title: "Subject tags", help: "Bills tagged with any of these Open States subjects are tracked even without a keyword." },
] as const;

const fmt = (d: Date | null) =>
  d ? d.toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "still running";
const input = "rounded border border-rule bg-white px-2 py-1.5 text-sm";

export default async function SettingsPage() {
  await requireAdmin();
  const db = getDb();
  const mailOn = isMailConfigured();
  const [terms, recipients, runs] = await Promise.all([
    db.select().from(filterTerms).orderBy(filterTerms.term),
    db.select().from(digestRecipients).orderBy(digestRecipients.email),
    db.select().from(ingestRuns).orderBy(desc(ingestRuns.startedAt)).limit(20),
  ]);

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
          <div className="mt-4 grid gap-8 md:grid-cols-3">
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
              List changes apply to new bills automatically. Re-scan applies them to bills already stored; bills that no longer match are removed unless they have a hearing date.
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
      </main>
    </>
  );
}
