import { signIn } from "@/auth";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  AccessDenied: "This email isn't on the team list. Ask an admin to add you.",
  Verification: "That sign-in link has expired or was already used. Request a new one.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sent?: string }>;
}) {
  const { error, sent } = await searchParams;

  async function requestLink(formData: FormData) {
    "use server";
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    await signIn("resend", { email, redirectTo: "/" });
  }

  return (
    <main className="mx-auto mt-24 max-w-sm px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Election Bill Tracker</h1>
      {sent ? (
        <p className="mt-6 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          Check your email for a sign-in link. You can close this tab.
        </p>
      ) : (
        <form action={requestLink} className="mt-6 space-y-3">
          <label className="block text-sm font-medium text-stone-700" htmlFor="email">
            Work email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-stone-500 focus:outline-none"
          />
          <button className="w-full rounded-md bg-stone-900 px-3 py-2 text-sm font-medium text-white hover:bg-stone-700">
            Email me a sign-in link
          </button>
          {error && <p className="text-sm text-red-700">{ERRORS[error] ?? "Sign-in failed. Try again."}</p>}
        </form>
      )}
    </main>
  );
}
