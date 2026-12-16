import { INDUSTRIES, industryLocale, publishedSectors, publishedTrades, tradeAnchor } from "./registry";
import type { IndustryEntry } from "./types";

export type SolutionsMenuIndustry = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  children: { id: string; title: string; anchor: string }[];
};

export type SolutionsMenuData = { industries: SolutionsMenuIndustry[] };

/**
 * Plain, serializable menu data for one locale, built on the server and passed
 * to the header as props (the header is a client component; this keeps the
 * page content out of the client bundle). Published entries only.
 */
export function buildSolutionsMenu(
  locale: string,
  entries: readonly IndustryEntry[] = INDUSTRIES,
): SolutionsMenuData {
  const lang = industryLocale(locale);
  return {
    industries: publishedSectors(entries).map((entry) => ({
      id: entry.id,
      slug: entry.slug,
      title: entry.title[lang],
      summary: entry.summary[lang],
      children: publishedTrades(entry.id, entries).map((child) => ({
        id: child.id,
        title: child.title[lang],
        anchor: tradeAnchor(child.id),
      })),
    })),
  };
}
