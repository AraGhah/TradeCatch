import {
  ArrowRight,
  CalendarCheck,
  Clock,
  PhoneIncoming,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Container } from "@/components/Container";
import { CTAButton } from "@/components/CTAButton";
import { schedulingVerified } from "@/lib/launch-flags";

/** One icon per card, in the order of `home.benefitsBand.items`. */
const ICONS: LucideIcon[] = [PhoneIncoming, CalendarCheck, Clock, TrendingUp];

/** The card that promises booking (Professional plan). */
const BOOKING_INDEX = 1;

/**
 * "Never let a call become a lost contract": the business outcome in four
 * short cards and one action. It replaced the home page video section, so the
 * page sells the result here instead of showing the product a second time (the
 * hero phone already does that). A dark band between paper sections; the cards
 * reveal in turn on scroll and lift on hover. `id` keeps the heading id unique,
 * because page.tsx renders the desktop and mobile layouts in the same HTML.
 * Until the operator sets LAUNCH_SCHEDULING_VERIFIED (see launch-flags.ts) the
 * booking card says it is switched on after a test with the business calendar,
 * the same caveat the pricing page shows.
 * Server component.
 */
export async function HomeBenefits({
  id,
  compact = false,
}: {
  id: string;
  /** Tighter vertical rhythm for the mobile homepage composition. */
  compact?: boolean;
}) {
  const t = await getTranslations("home.benefitsBand");
  const cta = await getTranslations("cta");
  const items = t.raw("items") as { title: string; body: string }[];
  const schedulingLive = schedulingVerified();
  const headingId = `${id}-title`;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={`tc-benefits relative isolate scroll-mt-24 overflow-hidden bg-navy text-white ${
        compact ? "py-8 sm:py-10" : ""
      }`}
      style={compact ? undefined : { padding: "var(--section-y) 0" }}
    >
      <span aria-hidden data-ambient className="tc-ambient tc-ambient-ink" />
      <Container>
        <div data-reveal className="mx-auto max-w-[40rem] text-center">
          <p className="m-0 text-[13px] font-semibold tracking-[-0.01em] text-orange">
            {t("eyebrow")}
          </p>
          <h2
            id={headingId}
            className="text-section mt-2 text-balance text-white"
          >
            {t("headline")}
          </h2>
          <p className="text-lede mx-auto mt-3 max-w-[32em] text-white/72">
            {t("intro")}
          </p>
        </div>

        <ul
          aria-label={t("label")}
          className="m-0 mt-[clamp(22px,3vw,36px)] grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4"
        >
          {items.map((item, i) => {
            const Icon = ICONS[i] ?? PhoneIncoming;
            return (
              // The reveal moves the <li>; the hover lift moves the card
              // inside it, so the two transforms never fight.
              <li key={item.title} data-reveal data-reveal-index={i}>
                <div className="tc-benefit group relative flex h-full items-start gap-4 overflow-hidden rounded-[var(--radius-lg)] border border-white/10 bg-white/[0.04] p-4 sm:flex-col sm:gap-5 sm:p-5 lg:p-6">
                  <span
                    aria-hidden
                    className="tc-benefit-line absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-orange via-orange/70 to-transparent"
                  />
                  <span
                    aria-hidden
                    className="tc-benefit-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-orange/12 text-orange ring-1 ring-orange/25"
                  >
                    <Icon className="h-5 w-5" strokeWidth={2} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="m-0 font-heading text-[17px] leading-[1.25] font-bold tracking-[-0.025em] text-white lg:text-[18px]">
                      {item.title}
                    </h3>
                    <p className="m-0 mt-1.5 text-[14.5px] leading-[1.5] text-white/68">
                      {i === BOOKING_INDEX && !schedulingLive
                        ? t("bookingPending")
                        : item.body}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <div
          data-reveal
          className="mt-[clamp(22px,3vw,36px)] flex justify-center"
        >
          <CTAButton
            href="/book-audit"
            variant="ember"
            size="lg"
            className="w-full justify-center sm:w-auto"
          >
            {cta("bookFreeDemo")}
            <ArrowRight aria-hidden className="h-4 w-4" />
          </CTAButton>
        </div>
      </Container>
    </section>
  );
}
