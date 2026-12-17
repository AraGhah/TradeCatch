import { getTranslations } from "next-intl/server";
import { MotifIcon } from "@/components/industries/IndustryArt";
import type { SolutionsNav } from "@/components/SolutionsMenu";
import { buildSolutionsMenu } from "@/content/industries/menu";

/**
 * What the header's Solutions menu shows, rendered on the server: published
 * industries from the registry, with their drawings. Server only.
 */
export async function solutionsNav(locale: string): Promise<SolutionsNav> {
  const t = await getTranslations({ locale, namespace: "solutionsMenu" });
  return {
    industries: buildSolutionsMenu(locale).industries.map((industry) => ({
      ...industry,
      icon: <MotifIcon motif={industry.motif} width={38} />,
    })),
    labels: {
      trigger: t("trigger"),
      toggle: t("toggle"),
      industriesHeading: t("industriesHeading"),
      tradesHeading: t("tradesHeading"),
      exploreAll: t("exploreAll"),
      asideTitle: t("asideTitle"),
      asideBody: t("asideBody"),
      asideCta: t("asideCta"),
    },
  };
}
