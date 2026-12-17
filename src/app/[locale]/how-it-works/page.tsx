import type { CSSProperties } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { Container } from "@/components/Container";
import { InternalHero } from "@/components/InternalHero";
import { CTAButton } from "@/components/CTAButton";
import { schedulingVerified } from "@/lib/launch-flags";
import { buildMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "howItWorks" });
  return buildMetadata({
    locale,
    pathname: "/how-it-works",
    title: t("headline"),
    description: t("metaDescription"),
  });
}

export default async function HowItWorksPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("howItWorks");

  const stages = t.raw("stages") as { title: string; items: string[] }[];
  const planCards = t.raw("plans") as {
    name: string;
    line: string;
    items: string[];
  }[];
  const heroSteps = t.raw("heroSteps") as string[];
  const schedulingLive = schedulingVerified();

  return (
    <>
      <InternalHero
        eyebrow={t("eyebrow")}
        title={t("headline")}
        intro={t("intro")}
        aside={
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {heroSteps.map((step, i) => (
              <div
                key={step}
                className="tc-relay border border-white/12 bg-white/[0.04] px-3 py-3"
                style={{ "--n": i } as CSSProperties}
              >
                <p className="font-mono text-[10px] text-orange">
                  {String(i + 1).padStart(2, "0")}
                </p>
                <p className="mt-1 text-[13px] font-medium leading-snug text-white/85">
                  {step}
                </p>
              </div>
            ))}
          </div>
        }
      />

      <section className="bg-paper pt-[clamp(24px,3vw,36px)] pb-[var(--section-y)]">
        <Container size="how">
          {stages.map((stage, i) => (
            <div
              key={stage.title}
              data-reveal
              className="tc-lineitem tc-chips relative border-t border-[rgb(var(--ink-rgb)/0.12)] py-[clamp(24px,3vw,36px)]"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: "clamp(16px, 3vw, 40px)",
              }}
            >
              <div className="flex items-start gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-navy font-mono text-[12px] font-semibold text-orange">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h2 className="mt-1.5 font-heading text-[clamp(20px,2.2vw,26px)] font-bold leading-[1.15] tracking-[-0.03em] text-heading">
                  {stage.title}
                </h2>
              </div>
              <ul className="m-0 flex list-none flex-wrap content-start gap-2 p-0">
                {stage.items.map((item, n) => (
                  <li
                    key={item}
                    style={{ "--n": n } as CSSProperties}
                    className="border border-[rgb(var(--ink-rgb)/0.1)] bg-surface px-3.5 py-2 text-[14px] text-secondary"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div
            data-reveal
            className="mt-[clamp(28px,4vw,44px)] border border-[rgb(var(--ink-rgb)/0.1)] bg-surface p-[clamp(24px,3vw,36px)]"
          >
            <p className="text-[13px] font-medium text-ember-text">
              {t("plansTitle")}
            </p>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {planCards.map((plan) => (
                <div
                  key={plan.name}
                  className="border border-[rgb(var(--ink-rgb)/0.1)] bg-paper px-4 py-5"
                >
                  <p className="font-heading text-[18px] font-bold text-heading">
                    {plan.name}
                  </p>
                  <p className="mt-1 text-[15px] leading-[1.5] text-text">
                    {plan.line}
                  </p>
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-[14.5px] leading-[1.5] text-muted">
                    {plan.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {schedulingLive ? null : (
              <p className="mt-5 text-[14.5px] leading-[1.6] text-muted">
                {t("schedulingNote")}
              </p>
            )}
          </div>

          <div data-reveal className="mt-8 text-center">
            <CTAButton href="/book-audit" variant="ink" size="lg">
              {t("cta")}
            </CTAButton>
          </div>
        </Container>
      </section>
    </>
  );
}
