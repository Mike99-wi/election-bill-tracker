import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { ADMIN_COOKIE, adminToken, passwordMatches } from "@/lib/admin/session";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ wrong?: string }> }) {
  const { wrong } = await searchParams;
  const configured = Boolean(process.env.ADMIN_PASSWORD);

  async function enter(formData: FormData) {
    "use server";
    const configured = process.env.ADMIN_PASSWORD;
    if (!passwordMatches(String(formData.get("password") ?? ""), configured)) redirect("/settings/login?wrong=1");
    (await cookies()).set(ADMIN_COOKIE, adminToken(configured!), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    redirect("/settings");
  }

  return (
    <>
      <Header />
      <main className="mx-auto mt-16 max-w-sm px-6">
        <h1 className="font-serif text-2xl font-semibold tracking-tight">Settings password</h1>
        {configured ? (
          <form action={enter} className="mt-6 space-y-3">
            <label className="block text-sm font-medium text-slate" htmlFor="password">Admin password</label>
            <input id="password" name="password" type="password" required autoComplete="current-password" className="w-full rounded border border-rule bg-white px-3 py-2 text-sm" />
            <button className="w-full rounded bg-ink px-3 py-2 text-sm font-medium text-white hover:bg-ink/85">Open Settings</button>
            {wrong && <p className="text-sm text-red-700">That password isn't right.</p>}
          </form>
        ) : (
          <p className="mt-6 text-sm text-slate">
            Settings are locked until an admin password is set. Add <code>ADMIN_PASSWORD</code> in the Vercel project&apos;s environment variables and redeploy.
          </p>
        )}
      </main>
    </>
  );
}
