import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { Container } from "@/components/Container";
import { InternalHero } from "@/components/InternalHero";
import { RoiCalculatorBlock } from "@/components/roi-calculator/RoiCalculatorBlock";
import { buildMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "roiCalculator.meta" });
  return buildMetadata({
    locale,
    pathname: "/roi-calculator",
    title: t("title"),
    description: t("description"),
  });
}

export default async function RoiCalculatorPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("roiCalculator.page");

  return (
    <>
      <InternalHero
        eyebrow={t("eyebrow")}
        title={t("headline")}
        intro={t("intro")}
      />
      <section
        aria-label={t("headline")}
        className="bg-paper pt-[clamp(28px,4vw,48px)] pb-[var(--section-y)]"
      >
        <Container>
          <RoiCalculatorBlock
            locale={locale}
            placement="standalone"
            heading="none"
            panelHeadingLevel={2}
          />
        </Container>
      </section>
    </>
  );
}
