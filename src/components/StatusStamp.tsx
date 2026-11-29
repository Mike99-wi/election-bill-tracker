import type { TriageStatus } from "@/db/schema";

const STYLE: Record<TriageStatus, string> = {
  New: "text-st-new border-st-new",
  Watching: "text-st-watching border-st-watching",
  Letter: "text-st-letter border-st-letter",
  Testify: "text-st-testify border-st-testify",
  "No action": "text-st-none border-st-none/50",
};

export function StatusStamp({ status }: { status: TriageStatus }) {
  return (
    <span className={`inline-block rounded-[3px] border px-1.5 py-px text-xs font-semibold whitespace-nowrap ${STYLE[status]}`}>
      {status}
    </span>
  );
}
