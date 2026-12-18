import { CAPABILITY_CATALOGUE, maxStatusFor, statusAtMost } from "./capabilities";
import type { CapabilityId, IndustryEntry, IndustryLocale, OutcomeKind } from "./types";
import { INDUSTRY_LOCALES } from "./types";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Public copy rules shared with the messages catalogue (see
 * tests/unit/launch-offering.test.ts and receptionist-naming.test.ts), plus
 * the claims an industry page must never make.
 */
const COPY_RULES: { name: string; pattern: RegExp; locales?: IndustryLocale[] }[] = [
  { name: "em or en dash", pattern: /[\u2013\u2014]/ },
  { name: "obsolete AI-prefixed product name", pattern: /\bAI receptionist\b|\bréceptionniste IA\b/i },
  { name: "round-the-clock guarantee", pattern: /24\s*\/\s*7|24\s*h\s*sur\s*24|around the clock/i },
  { name: "compliance claim", pattern: /\b(HIPAA|PIPEDA|Law 25|Loi 25|GDPR|SOC ?2|certified|certifiée?s?)\b/i },
  { name: "invented percentage", pattern: /\d+\s*%/ },
  { name: "customer count or testimonial", pattern: /\b(customers love|trusted by|clients satisfaits|\d+\+? (businesses|customers|entreprises|clients))\b/i },
  { name: "AI wording", pattern: /\bIA\b|\bAI\b/ },
  {
    name: "call transfer claim",
    pattern: /(we|it|receptionist)\s+(will\s+)?transfers?\s+(the\s+)?(call|you)/i,
    locales: ["en"],
  },
  {
    name: "call transfer claim",
    pattern: /(?<!ne )transf[eè]re(ra)?\s+(l.appel|votre appel)/i,
    locales: ["fr"],
  },
  { name: "phone number", pattern: /\(?\d{3}\)?[\s.·-]*\d{3}[\s.·-]*\d{4}/ },
];

function isLocalized(value: unknown): value is Record<IndustryLocale, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === INDUSTRY_LOCALES.length && INDUSTRY_LOCALES.every((l) => keys.includes(l));
}

/** Every localized leaf in an entry, as [path, locale, text]. */
export function localizedLeaves(
  value: unknown,
  path = "",
  out: [string, IndustryLocale, string][] = [],
): [string, IndustryLocale, string][] {
  if (isLocalized(value)) {
    for (const locale of INDUSTRY_LOCALES) {
      const text = value[locale];
      const texts = Array.isArray(text) ? text : [text];
      texts.forEach((item, i) =>
        out.push([Array.isArray(text) ? `${path}.${locale}[${i}]` : `${path}.${locale}`, locale, String(item ?? "")]),
      );
    }
    return out;
  }
  if (Array.isArray(value)) value.forEach((item, i) => localizedLeaves(item, `${path}[${i}]`, out));
  else if (value && typeof value === "object")
    for (const [key, child] of Object.entries(value))
      localizedLeaves(child, path ? `${path}.${key}` : key, out);
  return out;
}

/** Localized values whose locales disagree in shape (array length, presence). */
function localeShapeErrors(value: unknown, path: string, errors: string[]) {
  if (isLocalized(value)) {
    const [a, b] = INDUSTRY_LOCALES.map((l) => value[l]);
    if (Array.isArray(a) !== Array.isArray(b))
      errors.push(`${path}: en and fr have different shapes`);
    else if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length)
      errors.push(`${path}: en has ${a.length} items, fr has ${b.length}`);
    return;
  }
  if (Array.isArray(value)) value.forEach((item, i) => localeShapeErrors(item, `${path}[${i}]`, errors));
  else if (value && typeof value === "object")
    for (const [key, child] of Object.entries(value)) localeShapeErrors(child, `${path}.${key}`, errors);
}

/** Outcomes shown as finished by TradeCatch itself need a fully supported capability. */
function mustBeSupported(kind: OutcomeKind) {
  return kind === "confirmed" || kind === "handled";
}

function usedCapabilities(entry: IndustryEntry): { path: string; id: CapabilityId; needsSupported: boolean }[] {
  const page = entry.page;
  if (!page) return [];
  return [
    { path: "page.demo.outcome", id: page.demo.outcome.capability, needsSupported: mustBeSupported(page.demo.outcome.kind) },
    ...page.workflow.outcomes.map((o, i) => ({
      path: `page.workflow.outcomes[${i}]`,
      id: o.capability,
      needsSupported: mustBeSupported(o.kind),
    })),
    ...(page.tabs ?? []).map((t, i) => ({ path: `page.tabs[${i}]`, id: t.capability, needsSupported: false })),
  ];
}

/**
 * Checks the whole registry. Returns human-readable problems; an empty list
 * means the registry may ship. Run by tests/unit/industry-registry.test.ts.
 */
export function validateRegistry(entries: readonly IndustryEntry[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const slugs = new Set<string>();

  for (const entry of entries) {
    const at = `[${entry.id}]`;
    if (ids.has(entry.id)) errors.push(`${at} duplicate id`);
    ids.add(entry.id);
    if (!SLUG.test(entry.slug)) errors.push(`${at} slug "${entry.slug}" is not kebab-case`);
    if (slugs.has(entry.slug)) errors.push(`${at} duplicate slug "${entry.slug}"`);
    slugs.add(entry.slug);
  }

  for (const entry of entries) {
    const at = `[${entry.id}]`;

    // Hierarchy.
    if (entry.kind === "trade") {
      const parent = entries.find((e) => e.id === entry.parentId);
      if (!parent) errors.push(`${at} parent "${entry.parentId}" does not exist`);
      else if (parent.kind !== "sector") errors.push(`${at} parent must be a sector`);
      else if (entry.state === "published" && parent.state !== "published")
        errors.push(`${at} is published but its parent is ${parent.state}`);
    } else {
      if (entry.parentId) errors.push(`${at} sectors have no parent`);
      if (entry.state !== "draft" && !entry.page) errors.push(`${at} ${entry.state} sector has no page content`);
    }
    if (entry.menu && !entry.page) errors.push(`${at} is placed in the menu but has no page to open`);
    if (entry.state !== "published" && !entry.stateReason)
      errors.push(`${at} ${entry.state} entry must say why (stateReason)`);

    // Both locales, no blanks.
    for (const [path, locale, text] of localizedLeaves(entry)) {
      if (!text.trim()) errors.push(`${at} ${path} is empty`);
      for (const rule of COPY_RULES) {
        if (rule.locales && !rule.locales.includes(locale)) continue;
        if (/\b(does not|do not|never|not offered|ne transfère pas|pas offert|n\u2019est pas offert)\b/i.test(text) && rule.name === "call transfer claim")
          continue;
        // Shown only once live transfer is switched on.
        if (rule.name === "call transfer claim" && path.includes(".aWhenTransfer.")) continue;
        if (rule.pattern.test(text)) errors.push(`${at} ${path}: ${rule.name}: "${text.slice(0, 70)}"`);
      }
    }
    localeShapeErrors(entry, entry.id, errors);

    // Capabilities: known ids, never claimed above what the code supports.
    for (const [id, claimed] of Object.entries(entry.capabilities)) {
      if (!(id in CAPABILITY_CATALOGUE)) {
        errors.push(`${at} unknown capability "${id}"`);
        continue;
      }
      const ceiling = maxStatusFor(id as CapabilityId, entry.intakeModel);
      if (!statusAtMost(claimed!, ceiling))
        errors.push(`${at} claims ${id} as ${claimed}, but the code supports at most ${ceiling} for ${entry.intakeModel} intake`);
    }
    for (const use of usedCapabilities(entry)) {
      const claimed = entry.capabilities[use.id];
      if (!(use.id in CAPABILITY_CATALOGUE)) errors.push(`${at} ${use.path} uses unknown capability "${use.id}"`);
      else if (!claimed || claimed === "unavailable")
        errors.push(`${at} ${use.path} relies on ${use.id}, which the entry does not claim`);
      else if (use.needsSupported && claimed !== "supported")
        errors.push(`${at} ${use.path} shows a finished outcome but ${use.id} is ${claimed}`);
    }

    // Page shape: the template's sections expect these counts.
    const page = entry.page;
    if (page) {
      if (page.problems.length !== 3) errors.push(`${at} needs exactly 3 problems`);
      if (page.benefits.length !== 4) errors.push(`${at} needs exactly 4 benefits`);
      if (page.workflow.outcomes.length !== 3) errors.push(`${at} needs exactly 3 workflow outcomes`);
      if (page.faqs.length < 4 || page.faqs.length > 7) errors.push(`${at} needs 4 to 7 FAQs`);
      if (page.demo.lines.length < 2) errors.push(`${at} demo needs at least 2 lines`);
      if (page.demo.fields.length < 2) errors.push(`${at} demo needs at least 2 fields`);
      for (const locale of INDUSTRY_LOCALES)
        if (page.hero.headline[locale].length !== 2) errors.push(`${at} hero headline needs 2 lines (${locale})`);
      const tabIds = new Set<string>();
      for (const tab of page.tabs ?? []) {
        if (tabIds.has(tab.id)) errors.push(`${at} duplicate tab id ${tab.id}`);
        tabIds.add(tab.id);
      }
      for (const section of page.trades ?? []) {
        const child = entries.find((e) => e.id === section.tradeId);
        if (!child || child.parentId !== entry.id)
          errors.push(`${at} trade section "${section.tradeId}" is not a child of this entry`);
      }
      for (const photo of page.photos ?? []) {
        if (photo.src && !(photo.width && photo.height))
          errors.push(`${at} photo ${photo.id} needs explicit width and height`);
        if (photo.src && !photo.src.startsWith("/"))
          errors.push(`${at} photo ${photo.id} must be a local file under /public, never a remote URL`);
      }
    }
  }

  return errors;
}
