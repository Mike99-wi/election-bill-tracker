import Link from "next/link";

export function Header() {
  return (
    <header className="border-b-4 border-brand-red bg-ink text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-6 py-4 text-sm">
        <Link href="/map" className="font-serif text-xl font-semibold tracking-tight text-white">
          State Election Monitor
        </Link>
        <nav className="flex flex-wrap gap-x-5 gap-y-1 text-white/80">
          <Link href="/" className="hover:text-white">Bills</Link>
          <Link href="/meetings" className="hover:text-white">Public Meeting Calendar</Link>
          <Link href="/notices" className="hover:text-white">Notices</Link>
          <Link href="/news" className="hover:text-white">Local News</Link>
          <Link href="/map" className="hover:text-white">Map</Link>
          <Link href="/federal" className="hover:text-white">Federal</Link>
          <Link href="/calendar" className="hover:text-white">Election Deadlines</Link>
          <Link href="/settings" className="hover:text-white">Settings</Link>
        </nav>
      </div>
    </header>
  );
}
