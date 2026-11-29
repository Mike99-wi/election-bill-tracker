import Link from "next/link";

export default function Forbidden() {
  return (
    <main className="mx-auto mt-24 max-w-md px-6">
      <h1 className="font-serif text-2xl font-semibold">Admins only</h1>
      <p className="mt-3 text-sm text-slate">Settings are limited to admins. Ask an admin if you need a keyword or person added.</p>
      <Link href="/" className="mt-6 inline-block text-sm font-medium text-st-new hover:underline">Back to bills</Link>
    </main>
  );
}
