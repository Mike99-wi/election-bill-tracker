import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { filterTerms, ingestRuns, users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/require";
import { Header } from "@/components/Header";
import { ResultForm } from "./forms";
import {
  addTermAction, removeTermAction, rescanAction, addUserAction, removeUserAction,
  setRoleAction, setDigestAction, ingestNowAction,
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
  const me = await requireAdmin();
  const db = getDb();
  const [terms, team, runs] = await Promise.all([
    db.select().from(filterTerms).orderBy(filterTerms.term),
    db.select().from(users).orderBy(users.email),
    db.select().from(ingestRuns).orderBy(desc(ingestRuns.startedAt)).limit(20),
  ]);

  return (
    <>
      <Header user={me} />
      <main className="mx-auto max-w-6xl space-y-14 px-6 py-8">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Settings</h1>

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
              List changes apply to new bills automatically. Re-scan applies them to bills already stored; bills that no longer match are removed unless someone has triaged them.
            </p>
            <ResultForm action={rescanAction} button="Re-scan stored bills" pendingLabel="Re-scanning…" className="mt-2" />
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Team</h2>
          <p className="mt-1 text-sm text-slate">Only people listed here can sign in. Everyone with the digest on gets the Monday email.</p>
          <table className="mt-4 w-full max-w-3xl text-sm">
            <thead className="text-left text-slate">
              <tr className="border-b border-rule"><th className="py-2 font-normal">Email</th><th className="font-normal">Role</th><th className="font-normal">Weekly digest</th><th /></tr>
            </thead>
            <tbody>
              {team.map((u) => (
                <tr key={u.id} className="border-b border-rule">
                  <td className="py-2">{u.name ? `${u.name} (${u.email})` : u.email}</td>
                  <td>
                    <ResultForm action={setRoleAction} button="Change">
                      <input type="hidden" name="email" value={u.email} />
                      <select name="role" defaultValue={u.role} aria-label={`Role for ${u.email}`} className={input}>
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                      </select>
                    </ResultForm>
                  </td>
                  <td>
                    <form action={setDigestAction}>
                      <input type="hidden" name="email" value={u.email} />
                      <input type="hidden" name="on" value={String(!u.digestOptIn)} />
                      <button className="hover:underline">{u.digestOptIn ? "On (turn off)" : "Off (turn on)"}</button>
                    </form>
                  </td>
                  <td className="text-right">
                    <ResultForm action={removeUserAction} button="Remove" className="justify-end">
                      <input type="hidden" name="email" value={u.email} />
                    </ResultForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ResultForm action={addUserAction} button="Add person" className="mt-4 max-w-3xl">
            <input name="email" type="email" required placeholder="name@yourcompany.com" aria-label="Email" className={`${input} flex-1`} />
            <input name="name" placeholder="Name (optional)" aria-label="Name" className={input} />
            <select name="role" aria-label="Role" className={input}>
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
          </ResultForm>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Daily bill check</h2>
          <p className="mt-1 max-w-xl text-sm text-slate">
            Runs every morning around 6 AM Central. To run it now, leave the box empty for every state, or list a few (for example: Ohio, Texas). A run stops after about 4½ minutes and picks up the remaining states next time, so the first full load may take a few clicks.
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
