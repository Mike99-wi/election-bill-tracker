import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { getBill } from "@/lib/bills/query";
import { ensureBillDetails, legiscanDetails } from "@/lib/bills/details";
import { createLegiscanClient } from "@/lib/legiscan/client";
import { chamberLabel, newestFirst, partyTally, sponsorLabel } from "@/lib/bills/present";
import { Header } from "@/components/Header";
import { BillControls } from "./BillControls";
import { FavoriteButton } from "./FavoriteButton";

export const dynamic = "force-dynamic";

const fmtDate = (d: string | null) =>
  d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : "Not listed";
const fmtShort = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Actions shown before the rest fold under "Show earlier actions". */
const RECENT_ACTIONS = 8;

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  const found = await getBill(db, decodeURIComponent(id));
  if (!found) notFound();
  const lsKey = process.env.LEGISCAN_API_KEY;
  const bill = await ensureBillDetails(db, found, lsKey ? legiscanDetails(createLegiscanClient({ apiKey: lsKey })) : null);
  const primary = bill.sponsors.filter((s) => s.primary);
  const others = bill.sponsors.filter((s) => !s.primary);
  const tally = partyTally(bill.sponsors);
  const actions = newestFirst(bill.actions ?? []);
  const recent = actions.slice(0, RECENT_ACTIONS);
  const earlier = actions.slice(RECENT_ACTIONS);

  const actionRow = (a: (typeof actions)[number], i: number) => {
    const chamber = chamberLabel(a.chamber, bill.jurisdiction);
    return (
      <li key={i} className="grid grid-cols-[6.5rem_1fr] gap-x-3 border-b border-rule py-2 last:border-b-0">
        <span className="text-slate tabular-nums">{fmtShort(a.date)}</span>
        <span>
          {a.description}
          {chamber && <span className="ml-2 text-xs text-slate">{chamber}</span>}
        </span>
      </li>
    );
  };

  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-6xl gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_20rem]">
        <article className="min-w-0">
          <Link href="/" className="text-sm text-slate hover:text-ink">Back to bills</Link>
          <p className="mt-4 text-sm text-slate">{bill.jurisdiction}, session {bill.session}</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-semibold">{bill.identifier}</h1>
            <FavoriteButton billId={bill.id} favorite={bill.favorite} />
          </div>
          <p className="mt-3 max-w-[65ch] font-serif text-2xl leading-snug">{bill.title}</p>

          <section className="mt-6 max-w-[65ch]">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate">Summary</h2>
            {bill.abstract ? (
              <p className="mt-2 font-serif text-[17px] leading-relaxed text-ink/85">{bill.abstract}</p>
            ) : (
              <p className="mt-2 text-sm text-slate">
                No summary listed for this bill yet.
                {bill.textUrl && (
                  <>
                    {" "}
                    <a href={bill.textUrl} target="_blank" rel="noreferrer" className="text-st-new hover:underline">Read the bill text</a>.
                  </>
                )}
              </p>
            )}
          </section>

          <dl className="mt-8 grid max-w-2xl grid-cols-[7.5rem_1fr] gap-x-4 gap-y-3 border-t border-rule pt-6 text-sm sm:grid-cols-[10rem_1fr]">
            <dt className="text-slate">Introduced</dt><dd>{fmtDate(bill.introducedDate)}</dd>
            <dt className="text-slate">Primary sponsor{primary.length > 1 ? "s" : ""}</dt>
            <dd>{primary.length ? primary.map(sponsorLabel).join("; ") : "Not listed"}</dd>
            {others.length > 0 && (<><dt className="text-slate">Cosponsors ({others.length})</dt><dd>{others.map(sponsorLabel).join("; ")}</dd></>)}
            {tally && bill.sponsors.length > 1 && (<><dt className="text-slate">Sponsors by party</dt><dd>{tally}</dd></>)}
            <dt className="text-slate">Committee</dt><dd>{bill.committee ?? "Not referred yet"}</dd>
            <dt className="text-slate">Latest action</dt><dd>{bill.latestAction ? `${bill.latestAction} (${fmtDate(bill.latestActionDate)})` : "None listed"}</dd>
            <dt className="text-slate">Possible hearing</dt><dd>{bill.hearingDate ? fmtDate(bill.hearingDate) : "None entered"}</dd>
            <dt className="text-slate">Why it&apos;s here</dt><dd>Matched {bill.matchedTerms.map((t) => t.replace(/^subject:/, "subject ")).join(", ") || "nothing (kept because it has a hearing date)"}</dd>
          </dl>

          <section className="mt-8 max-w-2xl">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate">Action history</h2>
            {actions.length ? (
              <>
                <ol className="mt-2 text-sm">{recent.map(actionRow)}</ol>
                {earlier.length > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer py-2 text-st-new hover:underline">Show {earlier.length} earlier action{earlier.length === 1 ? "" : "s"}</summary>
                    <ol>{earlier.map((a, i) => actionRow(a, i + RECENT_ACTIONS))}</ol>
                  </details>
                )}
              </>
            ) : (
              <p className="mt-2 text-sm text-slate">
                {bill.actions === null
                  ? "History hasn't been loaded for this bill yet. It will appear once the bill's next action comes in; the official bill page has it now."
                  : "No actions listed yet."}
              </p>
            )}
          </section>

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
