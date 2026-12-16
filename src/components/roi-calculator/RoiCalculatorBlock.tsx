import { getMessages, getTranslations } from "next-intl/server";
import { CTAButton } from "@/components/CTAButton";
import { roiCalculatorPlans } from "@/lib/roi-calculator-plans";
import {
  RoiCalculator,
  type RoiCalculatorMessages,
  type RoiCalculatorPlanOption,
} from "./RoiCalculator";

export type RoiCalculatorBlockProps = {
  locale: string;
  /** "full" on the pricing and standalone pages; "compact" inside another page's section. */
  variant?: "full" | "compact";
  /** Where it sits, sent with the aggregate "calculator used" event (never with entered values). */
  placement?: string;
  /** Starting job value for an industry page. Shown as an example, like every default. */
  defaultAverageJobValue?: number;
  industryId?: string;
  /**
   * Section heading above the calculator. "none" when the host page already
   * titles the section.
   */
  heading?: "section" | "none";
  /** id of the heading element, for the host section's aria-labelledby. */
  headingId?: string;
  /** Level of the two panel titles: 3 under a section h2 (default), 2 directly under a page h1. */
  panelHeadingLevel?: 2 | 3;
  /** Link to the standalone /roi-calculator page under the section heading. */
  showStandaloneLink?: boolean;
  className?: string;
};

/**
 * Server side of the calculator: resolves its copy and the catalog prices and
 * hands them to the client component as props, so no message namespace has to
 * be added to the public client bundle and no price is typed into the UI.
 */
export async function RoiCalculatorBlock({
  locale,
  variant = "full",
  placement = "page",
  defaultAverageJobValue,
  industryId,
  heading = "section",
  headingId,
  panelHeadingLevel = 3,
  showStandaloneLink = false,
  className = "",
}: RoiCalculatorBlockProps) {
  const all = await getMessages({ locale });
  const messages = all.roiCalculator as unknown as RoiCalculatorMessages;
  const planNames = await getTranslations({ locale, namespace: "plans.names" });
  const plans: RoiCalculatorPlanOption[] = roiCalculatorPlans().map((plan) => ({
    ...plan,
    name: planNames(plan.id),
  }));

  return (
    <div className={className}>
      {heading === "section" ? (
        <div className="max-w-[44rem]">
          <p className="text-[13px] font-medium text-ember-text">
            {messages.section.eyebrow}
          </p>
          <h2
            id={headingId}
            className="mt-3 font-heading text-[clamp(26px,3vw,38px)] leading-[1.06] font-extrabold tracking-[-0.038em] text-heading"
          >
            {messages.section.title}
          </h2>
          <p className="mt-4 text-[16px] leading-[1.6] text-muted">
            {messages.section.intro}
          </p>
          {showStandaloneLink ? (
            <p className="mt-3 text-[14.5px]">
              <CTAButton href="/roi-calculator" variant="link">
                {messages.standaloneLink}
              </CTAButton>
            </p>
          ) : null}
        </div>
      ) : null}
      <div className={heading === "section" ? "mt-8 sm:mt-10" : ""}>
        <RoiCalculator
          locale={locale}
          messages={messages}
          plans={plans}
          variant={variant}
          placement={placement}
          defaultAverageJobValue={defaultAverageJobValue}
          industryId={industryId}
          headingLevel={panelHeadingLevel}
        />
      </div>
    </div>
  );
}
