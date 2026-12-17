/**
 * Industry context for the demo request form (src/components/BookAuditForm.tsx).
 * An industry page links to /book-audit?industry=<id>; the form preselects the
 * matching answer of its "Trade or industry" question, which the visitor can
 * still change. Kept apart from the registry so the client bundle stays small.
 *
 * Values are indexes into messages.bookAudit.options.trade (same order in both
 * locales; tests/unit/industry-registry.test.ts pins them).
 */
export const DEMO_TRADE_OPTION_INDEX: Readonly<Record<string, number>> = {
  plumbing: 0,
  hvac: 1,
  electrical: 2,
  roofing: 3,
  exterior: 5,
  "snow-removal": 9,
  construction: 9,
  "property-management": 9,
  restaurants: 9,
  barbershops: 9,
  "real-estate": 9,
  automotive: 9,
  "beauty-wellness": 9,
  fitness: 9,
};

/** The option label to preselect for `industry`, or undefined to leave the question blank. */
export function demoTradeFor(
  industry: string | null | undefined,
  options: readonly string[],
): string | undefined {
  if (!industry || !Object.hasOwn(DEMO_TRADE_OPTION_INDEX, industry)) return undefined;
  return options[DEMO_TRADE_OPTION_INDEX[industry]!];
}
