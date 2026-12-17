import { INDUSTRIES, industryLocale, publishedPages } from "./registry";
import { MENU_GROUPS, type IndustryEntry, type MenuGroup, type MenuIconId } from "./types";

export type SolutionsMenuItem = {
  id: string;
  slug: string;
  title: string;
  line: string;
  icon: MenuIconId;
};

export type SolutionsMenuGroup = { id: MenuGroup; items: SolutionsMenuItem[] };

/**
 * Plain, serializable menu data for one locale, built on the server and passed
 * to the header as props (the header is a client component; this keeps the
 * page content out of the client bundle). Published pages only.
 */
export function buildSolutionsMenu(
  locale: string,
  entries: readonly IndustryEntry[] = INDUSTRIES,
): SolutionsMenuGroup[] {
  const lang = industryLocale(locale);
  const placed = publishedPages(entries).flatMap(({ id, slug, title, menu }) =>
    menu ? [{ id, slug, title, menu }] : [],
  );
  return MENU_GROUPS.map((group) => ({
    id: group,
    items: placed
      .filter(({ menu }) => menu.group === group)
      .sort((a, b) => a.menu.order - b.menu.order)
      .map(({ id, slug, title, menu }) => ({
        id,
        slug,
        title: (menu.title ?? title)[lang],
        line: menu.line[lang],
        icon: menu.icon,
      })),
  })).filter((group) => group.items.length);
}
