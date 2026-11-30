import Link from "next/link";

export function Header() {
  return (
    <header className="border-b border-rule bg-white">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3 text-sm">
        <Link href="/" className="font-serif text-lg font-semibold tracking-tight">
          State Election Monitor
        </Link>
        <nav className="flex gap-4 text-slate">
          <Link href="/" className="hover:text-ink">Bills</Link>
          <Link href="/meetings" className="hover:text-ink">Meetings</Link>
          <Link href="/settings" className="hover:text-ink">Settings</Link>
        </nav>
      </div>
    </header>
  );
}
