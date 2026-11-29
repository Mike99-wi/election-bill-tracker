import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth/require";
import { Header } from "@/components/Header";
import { setDigestAction } from "@/app/settings/actions";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const me = await requireUser();
  const [row] = await getDb().select().from(users).where(eq(users.email, me.email.toLowerCase()));
  const on = row?.digestOptIn ?? false;
  return (
    <>
      <Header user={me} />
      <main className="mx-auto max-w-xl px-6 py-8">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Your account</h1>
        <p className="mt-4 text-sm">Signed in as {me.email}.</p>
        <p className="mt-6 text-sm">
          Weekly digest: <strong>{on ? "on" : "off"}</strong>. It arrives Monday mornings and lists election bills found in the past week.
        </p>
        <form action={setDigestAction} className="mt-3">
          <input type="hidden" name="email" value={me.email} />
          <input type="hidden" name="on" value={String(!on)} />
          <button className="rounded bg-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-ink/85">
            {on ? "Turn off the digest" : "Turn on the digest"}
          </button>
        </form>
      </main>
    </>
  );
}
