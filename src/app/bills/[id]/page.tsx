import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { getBill } from "@/lib/bills/query";
import { Header } from "@/components/Header";
import { BillControls } from "./BillControls";

export const dynamic = "force-dynamic";

const fmtDate = (d: string | null) =>
  d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : "Not listed";

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bill = await getBill(getDb(), decodeURIComponent(id));
  if (!bill) notFound();
  const primary = bill.sponsors.filter((s) => s.primary);
  const others = bill.sponsors.filter((s) => !s.primary);

  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-6xl gap-10 px-6 py-8 lg:grid-cols-[1fr_20rem]">
        <article>
          <Link href="/" className="text-sm text-slate hover:text-ink">Back to bills</Link>
          <p className="mt-4 text-sm text-slate">{bill.jurisdiction}, session {bill.session}</p>
          <h1 className="mt-1 text-xl font-semibold">{bill.identifier}</h1>
          <p className="mt-3 max-w-[65ch] font-serif text-2xl leading-snug">{bill.title}</p>
          {bill.abstract && <p className="mt-4 max-w-[65ch] font-serif text-[17px] leading-relaxed text-ink/85">{bill.abstract}</p>}

          <dl className="mt-8 grid max-w-2xl grid-cols-[10rem_1fr] gap-x-4 gap-y-3 border-t border-rule pt-6 text-sm">
            <dt className="text-slate">Introduced</dt><dd>{fmtDate(bill.introducedDate)}</dd>
            <dt className="text-slate">Primary sponsor</dt><dd>{primary.length ? primary.map((s) => s.name).join(", ") : "Not listed"}</dd>
            {others.length > 0 && (<><dt className="text-slate">Cosponsors</dt><dd>{others.map((s) => s.name).join(", ")}</dd></>)}
            <dt className="text-slate">Committee</dt><dd>{bill.committee ?? "Not referred yet"}</dd>
            <dt className="text-slate">Latest action</dt><dd>{bill.latestAction ? `${bill.latestAction} (${fmtDate(bill.latestActionDate)})` : "None listed"}</dd>
            <dt className="text-slate">Possible hearing</dt><dd>{bill.hearingDate ? fmtDate(bill.hearingDate) : "None entered"}</dd>
            <dt className="text-slate">Why it's here</dt><dd>Matched {bill.matchedTerms.map((t) => t.replace(/^subject:/, "subject ")).join(", ") || "nothing (kept because it has a hearing date)"}</dd>
          </dl>

          <div className="mt-6 flex flex-wrap gap-4 text-sm font-medium">
            {bill.stateUrl && <a href={bill.stateUrl} target="_blank" rel="noreferrer" className="text-st-new hover:underline">Official bill page</a>}
            {bill.textUrl && <a href={bill.textUrl} target="_blank" rel="noreferrer" className="text-st-new hover:underline">Bill text</a>}
            {bill.openstatesUrl && <a href={bill.openstatesUrl} target="_blank" rel="noreferrer" className="text-st-new hover:underline">Open States record</a>}
          </div>
          {bill.source !== "openstates" && (
            <p className="mt-4 max-w-[65ch] text-sm text-slate">
              {bill.source === "legiscan" ? (
                <>Bill data from <a href="https://legiscan.com" target="_blank" rel="noreferrer" className="underline">LegiScan</a> (CC BY 4.0). Open States hadn&apos;t listed this bill yet; it will take over the record when it does.</>
              ) : (
                <>Read from the legislature&apos;s website while Open States and LegiScan were unavailable. Some details may be missing; check the official bill page.</>
              )}
            </p>
          )}
        </article>

        <aside className="self-start rounded border border-rule bg-white p-5">
          <BillControls billId={bill.id} hearingDate={bill.hearingDate} hidden={bill.hidden} />
        </aside>
      </main>
    </>
  );
}
