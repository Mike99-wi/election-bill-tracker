/** "HB 12", "HB0012", "H.B. 12" -> "HB12": the same bill however a source writes its number. */
export function identifierKey(identifier: string): string {
  return identifier
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^([A-Z]+)0+(?=\d)/, "$1");
}

/** "HB123" -> "HB 123" (Open States style). */
export function spacedIdentifier(identifier: string): string {
  const t = identifier.trim();
  const m = t.match(/^([A-Za-z]+)\s*0*(\d+\w*)$/);
  return m ? `${m[1].toUpperCase()} ${m[2]}` : t;
}

const DAY = 86_400_000;

/** Same jurisdiction, same number, introduced within `days` of each other: the same bill. */
export function sameBill(
  a: { jurisdiction: string; identifier: string; introducedDate: string },
  b: { jurisdiction: string; identifier: string; introducedDate: string },
  days = 400,
): boolean {
  if (a.jurisdiction !== b.jurisdiction || identifierKey(a.identifier) !== identifierKey(b.identifier)) return false;
  return Math.abs(Date.parse(a.introducedDate) - Date.parse(b.introducedDate)) <= days * DAY;
}
