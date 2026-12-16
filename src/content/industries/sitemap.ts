import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { INDUSTRY_PAGE_PATHNAME, INDUSTRIES, publishedSectors } from "./registry";
import type { IndustryEntry } from "./types";

/** Bump when industry page copy meaningfully changes. */
export const INDUSTRY_CONTENT_LAST_MODIFIED = new Date("2026-12-16");

/** Localized path of an industry page, e.g. "/fr/industries/home-services". */
export function industryPath(slug: string, locale: string): string {
  const template = routing.pathnames[INDUSTRY_PAGE_PATHNAME][locale === "fr" ? "fr" : "en"];
  const prefix = locale === routing.defaultLocale ? "" : `/${locale}`;
  return `${prefix}${template.replace("[slug]", slug)}`;
}

/**
 * Sitemap rows for published industry pages, both locales, each carrying its
 * hreflang pair. Drafts and review entries are never listed.
 */
export function industrySitemapEntries(
  siteUrl: string,
  entries: readonly IndustryEntry[] = INDUSTRIES,
): MetadataRoute.Sitemap {
  const base = siteUrl.replace(/\/$/, "");
  return publishedSectors(entries).flatMap((entry) => {
    const languages = {
      "en-CA": `${base}${industryPath(entry.slug, "en")}`,
      "fr-CA": `${base}${industryPath(entry.slug, "fr")}`,
    };
    return routing.locales.map((locale) => ({
      url: `${base}${industryPath(entry.slug, locale)}`,
      lastModified: INDUSTRY_CONTENT_LAST_MODIFIED,
      changeFrequency: "monthly" as const,
      priority: 0.7,
      alternates: { languages },
    }));
  });
}
