import {
  Car,
  Dumbbell,
  Hammer,
  House,
  Scissors,
  Snowflake,
  Sparkles,
  Thermometer,
  Trees,
  Utensils,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { SolutionsNav } from "@/components/SolutionsMenu";
import { buildSolutionsMenu } from "@/content/industries/menu";
import type { MenuIconId } from "@/content/industries/types";

const ICONS: Record<MenuIconId, LucideIcon> = {
  plumbing: Wrench,
  hvac: Thermometer,
  electrical: Zap,
  landscaping: Trees,
  snow: Snowflake,
  construction: Hammer,
  restaurant: Utensils,
  barber: Scissors,
  salon: Sparkles,
  realEstate: House,
  auto: Car,
  fitness: Dumbbell,
};

/**
 * What the header's Solutions menu shows, rendered on the server: the
 * published industries that have a place in the menu, by category, with their
 * icons. Server only.
 */
export async function solutionsNav(locale: string): Promise<SolutionsNav> {
  const t = await getTranslations({ locale, namespace: "solutionsMenu" });
  return {
    groups: buildSolutionsMenu(locale).map((group) => ({
      id: group.id,
      title: t(`groups.${group.id}`),
      items: group.items.map((item) => {
        const Icon = ICONS[item.icon];
        return { ...item, icon: <Icon size={20} strokeWidth={1.75} aria-hidden="true" /> };
      }),
    })),
    labels: {
      trigger: t("trigger"),
      toggle: t("toggle"),
      exploreAll: t("exploreAll"),
      roiTitle: t("roiTitle"),
      roiBody: t("roiBody"),
      roiCta: t("roiCta"),
    },
  };
}
