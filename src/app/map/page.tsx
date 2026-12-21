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

/** The state the map opens on, zoomed in; ?view=us shows the whole country. */
const FOCUS_STATE = "Michigan";
const ZOOM = 2.2;
const FULL = { x: 0, y: 0, w: 975, h: 610 };

/** The map window centered on a state's outline, kept inside the map. */
function viewAround(name: string) {
  const d = US_STATE_PATHS.find((s) => s.name === name)?.d;
  if (!d) return FULL;
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const xs = nums.filter((_, i) => i % 2 === 0);
  const ys = nums.filter((_, i) => i % 2 === 1);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const w = FULL.w / ZOOM;
  const h = FULL.h / ZOOM;
  return { x: Math.min(Math.max(cx - w / 2, 0), FULL.w - w), y: Math.min(Math.max(cy - h / 2, 0), FULL.h - h), w, h };
}

export default async function MapPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const whole = (await searchParams).view === "us";
  const view = whole ? FULL : viewAround(FOCUS_STATE);
  const labelSize = whole ? 13 : 13 / ZOOM * 1.4;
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

        <p className="mt-4 text-sm">
          {whole ? (
            <Link href="/map" className="text-st-new hover:underline">Center on {FOCUS_STATE}</Link>
          ) : (
            <>Centered on {FOCUS_STATE}. <Link href="/map?view=us" className="text-st-new hover:underline">Show the whole country</Link></>
          )}
        </p>
        <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="mt-2 w-full max-w-5xl rounded border border-rule bg-white" role="img" aria-label="Map of US states colored by monitor activity">
          <defs>
            {COMBOS.map((kinds) => {
              const w = whole ? 7 : 3.5;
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
            const shape = <path d={s.d} fill={fillFor(kinds)} stroke="#fff" strokeWidth={whole ? 1 : 0.6} className={kinds.length ? "transition-opacity hover:opacity-80" : ""}><title>{describe(s.name, a)}</title></path>;
            return kinds.length ? <a key={s.name} href={`#state-${stateCode(s.name)}`}>{shape}</a> : <g key={s.name}>{shape}</g>;
          })}
          {active.map((s) => (
            <text key={s.name} x={s.c[0]} y={s.c[1]} textAnchor="middle" dominantBaseline="central" className="pointer-events-none fill-white font-sans font-bold" style={{ fontSize: labelSize, paintOrder: "stroke", stroke: "#091f40", strokeWidth: labelSize / 4.3 }}>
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
