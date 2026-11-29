import Link from "next/link";
import { signOut } from "@/auth";
import type { CurrentUser } from "@/lib/auth/require";

export function Header({ user }: { user: CurrentUser }) {
  async function doSignOut() {
    "use server";
    await signOut({ redirectTo: "/signin" });
  }
  return (
    <header className="border-b border-rule bg-white">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3 text-sm">
        <Link href="/" className="font-serif text-lg font-semibold tracking-tight">
          Election Bill Tracker
        </Link>
        <nav className="flex gap-4 text-slate">
          <Link href="/" className="hover:text-ink">Bills</Link>
          {user.role === "admin" && <Link href="/settings" className="hover:text-ink">Settings</Link>}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-slate">
          <Link href="/account" className="hover:text-ink">{user.email}</Link>
          <form action={doSignOut}>
            <button className="hover:text-ink">Sign out</button>
          </form>
        </div>
      </div>
    </header>
  );
}
