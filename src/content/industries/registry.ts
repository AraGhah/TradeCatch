import { HOME_SERVICES, HOME_SERVICE_TRADES } from "./packs/home-services";
import { PROPERTY_MANAGEMENT } from "./packs/property-management";
import { RESTAURANTS } from "./packs/restaurants";
import { BARBERSHOPS } from "./packs/barbershops";
import { REAL_ESTATE } from "./packs/real-estate";
import { AUTOMOTIVE } from "./packs/automotive";
import { BEAUTY_WELLNESS } from "./packs/beauty-wellness";
import { FITNESS } from "./packs/fitness";
import type { IndustryEntry, IndustryLocale } from "./types";

/**
 * The single source of truth for industry pages, the /industries directory,
 * the Solutions menu and the sitemap. Add an industry here (and a pack in
 * ./packs); nothing else lists industries by hand.
 */
export const INDUSTRIES: readonly IndustryEntry[] = [
  HOME_SERVICES,
  ...HOME_SERVICE_TRADES,
  PROPERTY_MANAGEMENT,
  RESTAURANTS,
  BARBERSHOPS,
  REAL_ESTATE,
  AUTOMOTIVE,
  BEAUTY_WELLNESS,
  FITNESS,
];

/** The internal pathname of an industry page (next-intl pathnames key). */
export const INDUSTRY_PAGE_PATHNAME = "/industries/[slug]" as const;
/** Where every industry page's primary and secondary calls to action go. */
export const INDUSTRY_CTA_PATHNAMES = ["/book-audit", "/pricing", "/industries"] as const;

export function industryLocale(locale: string): IndustryLocale {
  return locale === "fr" ? "fr" : "en";
}

/**
 * Server-only preview switch: INDUSTRY_PREVIEW=1 lets "review" pages render
 * (with noindex) so the owner can read them on a staging deploy. It never
 * lists them anywhere and never affects "draft".
 */
export function industryPreviewEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const raw = env.INDUSTRY_PREVIEW?.trim().toLowerCase();
  return raw === "1" || raw === "true";
}

export function byOrder(a: IndustryEntry, b: IndustryEntry) {
  return a.order - b.order;
}

export function getIndustryById(
  id: string,
  entries: readonly IndustryEntry[] = INDUSTRIES,
): IndustryEntry | undefined {
  return entries.find((entry) => entry.id === id);
}

/** Sector pages, whatever their state. */
export function sectorEntries(
  entries: readonly IndustryEntry[] = INDUSTRIES,
): IndustryEntry[] {
  return entries.filter((entry) => entry.kind === "sector").sort(byOrder);
}

/** Every published entry with a page of its own, sector or trade: routes and sitemap. */
export function publishedPages(
  entries: readonly IndustryEntry[] = INDUSTRIES,
): IndustryEntry[] {
  return entries
    .filter((entry) => entry.state === "published" && entry.page)
    .sort(byOrder);
}

/** Published sectors with a page: the directory grid. */
export function publishedSectors(
  entries: readonly IndustryEntry[] = INDUSTRIES,
): IndustryEntry[] {
  return sectorEntries(entries).filter(
    (entry) => entry.state === "published" && entry.page,
  );
}

/** Published child trades of a sector, in order. */
export function publishedTrades(
  parentId: string,
  entries: readonly IndustryEntry[] = INDUSTRIES,
): IndustryEntry[] {
  return entries
    .filter(
      (entry) =>
        entry.kind === "trade" &&
        entry.parentId === parentId &&
        entry.state === "published",
    )
    .sort(byOrder);
}

/**
 * The entry an /industries/<slug> request renders, or undefined for a 404.
 * Drafts never render; review entries render only in preview.
 */
export function resolveIndustryPage(
  slug: string,
  options: { preview?: boolean; entries?: readonly IndustryEntry[] } = {},
): IndustryEntry | undefined {
  const entries = options.entries ?? INDUSTRIES;
  const entry = entries.find((candidate) => candidate.slug === slug);
  if (!entry?.page) return undefined;
  if (entry.state === "published") return entry;
  if (entry.state === "review" && options.preview) return entry;
  return undefined;
}

/** Slugs prerendered at build time: published pages only. */
export function industryStaticSlugs(
  entries: readonly IndustryEntry[] = INDUSTRIES,
): string[] {
  return publishedPages(entries).map((entry) => entry.slug);
}

/**
 * Up to six pages to suggest at the bottom of an industry page: its neighbours
 * in the Solutions menu, then the sectors that are not in the menu. A sector
 * outside the menu suggests the other sectors.
 */
export function relatedIndustries(
  entry: IndustryEntry,
  entries: readonly IndustryEntry[] = INDUSTRIES,
): IndustryEntry[] {
  const others = publishedPages(entries).filter((other) => other.id !== entry.id);
  if (!entry.menu) return others.filter((other) => other.kind === "sector").slice(0, 6);
  const neighbours = others
    .filter((other) => other.menu?.group === entry.menu!.group)
    .sort((a, b) => a.menu!.order - b.menu!.order);
  return [...neighbours, ...others.filter((other) => !other.menu)].slice(0, 6);
}

/** Anchor id of a trade section on its parent's page. */
export function tradeAnchor(tradeId: string): string {
  return `trade-${tradeId}`;
}
