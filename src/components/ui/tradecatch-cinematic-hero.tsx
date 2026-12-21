import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Container } from "@/components/Container";
import { CTAButton } from "@/components/CTAButton";
import { HeroEntrance } from "@/components/ui/hero-entrance";
import { TradeCatchProductPreview } from "@/components/ui/tradecatch-product-preview";

/** The three steps of a call, keyed to the phone's chapters (data-wf-phase). */
const STEPS = [
  { key: "benefitReception", cue: "call" },
  { key: "benefitRequests", cue: "card" },
  { key: "benefitDashboard", cue: "notify" },
] as const;

/**
 * The home page hero. Words on a narrow column, the call on a wide stage: the
 * demonstration is what the visitor looks at, the copy says why it matters.
 * One hero for every screen size, so the page has a single h1, and the
 * headline and the actions are on screen as soon as the page loads.
 *
 * On a wide screen the left column runs the height of the stage: the words
 * at the top, and at the bottom the three steps of a call, level with the
 * phone's controls. The step the phone is showing darkens as the call plays
 * (globals.css, `.tc-hero-cue`); on a phone the screen itself tells the same
 * story, so the steps are left out there.
 */
export function TradeCatchCinematicHero({
  showScheduling = false,
  showTransfer = false,
}: {
  showScheduling?: boolean;
  showTransfer?: boolean;
}) {
  const t = useTranslations("home.hero");

  return (
    <section className="tc-hero relative isolate overflow-hidden border-b border-[rgb(var(--ink-rgb)/0.08)] bg-paper pt-[clamp(28px,4.4vw,60px)] pb-[clamp(36px,5vw,72px)] text-heading">
      <Container>
        <div className="grid gap-y-10 lg:grid-cols-[minmax(0,44fr)_minmax(0,56fr)] lg:gap-x-12 xl:gap-x-16">
          <div className="flex min-w-0 flex-col lg:pt-[clamp(4px,2vw,28px)]">
            <p className="m-0 flex items-center gap-3 font-mono text-[11.5px] font-medium tracking-[0.08em] text-secondary uppercase">
              <span
                aria-hidden
                className="h-px w-6 shrink-0 bg-[rgb(var(--ink-rgb)/0.4)]"
              />
              {t("eyebrow")}
            </p>

            <h1 className="mt-5 mb-0 font-heading text-[clamp(2.45rem,4.6vw,3.7rem)] leading-[1.02] font-extrabold tracking-[-0.045em] text-balance text-heading">
              {t("headline")}{" "}
              {/* The promise, in a lighter weight: the same voice, a step back. */}
              <span className="mt-1 block font-medium tracking-[-0.04em] text-secondary">
                {t("highlight")}
              </span>
            </h1>

            <p className="mt-6 mb-0 max-w-[31rem] text-[clamp(16px,1.3vw,18px)] leading-[1.6] text-secondary">
              {t("subheadline")}
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-7">
              <CTAButton href="/pricing" variant="ember" size="lg">
                {t("ctaPrimary")}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </CTAButton>
            </div>

            <p className="mt-5 mb-0 text-[14.5px] text-secondary lg:mb-12">
              {t("ctaContactLead")}{" "}
              <CTAButton
                href="/book-audit"
                variant="link"
                className="min-h-8 text-[14.5px]"
              >
                {t("ctaContact")}
              </CTAButton>
            </p>

            <ol
              aria-label={t("benefitsLabel")}
              className="m-0 hidden list-none grid-cols-3 border-t border-[rgb(var(--ink-rgb)/0.14)] p-0 lg:mt-auto lg:grid lg:pt-0"
            >
              {STEPS.map(({ key, cue }, i) => (
                <li
                  key={key}
                  data-hero-cue={cue}
                  className="tc-hero-cue relative pt-4 pr-4"
                >
                  <span
                    aria-hidden
                    className="block font-mono text-[11px] tracking-[0.08em]"
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="mt-1.5 block text-[14.5px] leading-snug font-semibold">
                    {t(key)}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <HeroEntrance className="min-w-0">
            <TradeCatchProductPreview
              showScheduling={showScheduling}
              showTransfer={showTransfer}
            />
          </HeroEntrance>
        </div>
      </Container>
    </section>
  );
}
