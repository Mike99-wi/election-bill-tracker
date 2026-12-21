import Link from "next/link";
import { getDb } from "@/db/client";
import { Header } from "@/components/Header";
import { US_STATE_PATHS } from "@/lib/map/us-states";
import { MEETING_DAYS, stateActivity, type StateActivity } from "@/lib/map/activity";
import { stateCode } from "@/lib/states";

export const dynamic = "force-dynamic";

const COLORS = { meetings: "#c81f3f", bills: "#1f5fbf", news: "#15803d" } as const;
type Kind = keyof typeof COLORS;
const KINDS: Kind[] = ["meetings", "bills", "news"];
const IDLE = "#e3e7ee";

const kindsOf = (a: StateActivity | undefined): Kind[] => (a ? KINDS.filter((k) => a[k] > 0) : []);
const fillFor = (kinds: Kind[]) => (kinds.length === 0 ? IDLE : kinds.length === 1 ? COLORS[kinds[0]] : `url(#stripes-${kinds.join("-")})`);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function describe(name: string, a: StateActivity | undefined) {
  const parts = [];
  if (a?.meetings) parts.push(plural(a.meetings, "meeting coming up", "meetings coming up"));
  if (a?.bills) parts.push(plural(a.bills, "new bill", "new bills"));
  if (a?.news) parts.push(plural(a.news, "news story", "news stories"));
  return `${name}: ${parts.length ? parts.join(", ") : "nothing new"}`;
}

/** Every combination of two or three kinds, as diagonal stripes of their colors. */
const COMBOS: Kind[][] = [["meetings", "bills"], ["meetings", "news"], ["bills", "news"], ["meetings", "bills", "news"]];

export default async function MapPage() {
  const activity = await stateActivity(getDb());
  const active = US_STATE_PATHS.map((s) => ({ ...s, a: activity.get(s.name) }))
    .filter((s) => kindsOf(s.a).length > 0)
    .sort((x, y) => kindsOf(y.a).length - kindsOf(x.a).length || x.name.localeCompare(y.name));
  const totals = KINDS.map((k) => ({ k, n: [...activity.values()].reduce((sum, a) => sum + a[k], 0) }));

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Activity map</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate">
          What&apos;s happening in each state right now. A state with more than one kind of activity is striped in each of its colors. Click a state for its details.
        </p>

        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <li className="flex items-center gap-2"><span className="h-3.5 w-5 rounded-sm" style={{ background: COLORS.meetings }} />Meeting in the next {MEETING_DAYS} days <span className="text-slate">({totals[0].n})</span></li>
          <li className="flex items-center gap-2"><span className="h-3.5 w-5 rounded-sm" style={{ background: COLORS.bills }} />New bills this week <span className="text-slate">({totals[1].n})</span></li>
          <li className="flex items-center gap-2"><span className="h-3.5 w-5 rounded-sm" style={{ background: COLORS.news }} />News this week <span className="text-slate">({totals[2].n})</span></li>
          <li className="flex items-center gap-2"><span className="h-3.5 w-5 rounded-sm border border-rule" style={{ background: IDLE }} />Nothing new</li>
        </ul>

        <svg viewBox="0 0 975 610" className="mt-4 w-full max-w-5xl" role="img" aria-label="Map of US states colored by monitor activity">
          <defs>
            {COMBOS.map((kinds) => {
              const w = 7;
              return (
                <pattern key={kinds.join("-")} id={`stripes-${kinds.join("-")}`} patternUnits="userSpaceOnUse" width={w * kinds.length} height={w * kinds.length} patternTransform="rotate(45)">
                  {kinds.map((k, i) => <rect key={k} x={i * w} y={0} width={w} height={w * kinds.length} fill={COLORS[k]} />)}
                </pattern>
              );
            })}
          </defs>
          {US_STATE_PATHS.map((s) => {
            const a = activity.get(s.name);
            const kinds = kindsOf(a);
            const shape = <path d={s.d} fill={fillFor(kinds)} stroke="#fff" strokeWidth={1} className={kinds.length ? "transition-opacity hover:opacity-80" : ""}><title>{describe(s.name, a)}</title></path>;
            return kinds.length ? <a key={s.name} href={`#state-${stateCode(s.name)}`}>{shape}</a> : <g key={s.name}>{shape}</g>;
          })}
          {active.map((s) => (
            <text key={s.name} x={s.c[0]} y={s.c[1]} textAnchor="middle" dominantBaseline="central" className="pointer-events-none fill-white font-sans text-[13px] font-bold" style={{ paintOrder: "stroke", stroke: "#091f40", strokeWidth: 3 }}>
              {stateCode(s.name)}
            </text>
          ))}
        </svg>

        <section className="mt-8">
          <h2 className="font-serif text-xl font-semibold">States with activity</h2>
          {active.length === 0 ? (
            <p className="mt-3 text-slate">Nothing new in any state right now.</p>
          ) : (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {active.map((s) => (
                <li key={s.name} id={`state-${stateCode(s.name)}`} className="scroll-mt-6 rounded border border-rule bg-white p-4 target:ring-2 target:ring-ink">
                  <p className="font-serif text-lg font-semibold">{s.name}</p>
                  <ul className="mt-2 space-y-1 text-sm">
                    {s.a!.meetings > 0 && (
                      <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS.meetings }} />
                        <Link href={`/meetings?state=${encodeURIComponent(s.name)}`} className="hover:underline">{plural(s.a!.meetings, "meeting", "meetings")} in the next {MEETING_DAYS} days</Link></li>
                    )}
                    {s.a!.bills > 0 && (
                      <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS.bills }} />
                        <Link href={`/?state=${encodeURIComponent(s.name)}&new=1`} className="hover:underline">{plural(s.a!.bills, "new bill", "new bills")} this week</Link></li>
                    )}
                    {s.a!.news > 0 && (
                      <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS.news }} />
                        <Link href={`/news?state=${encodeURIComponent(s.name)}`} className="hover:underline">{plural(s.a!.news, "news story", "news stories")} this week</Link></li>
                    )}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
