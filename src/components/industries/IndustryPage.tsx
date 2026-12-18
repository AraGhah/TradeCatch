import { getTranslations } from "next-intl/server";
import styles from "./industries.module.css";
import { Container } from "@/components/Container";
import { CTAButton } from "@/components/CTAButton";
import { FaqAccordion } from "@/components/FaqAccordion";
import { launchFlagEnabled } from "@/lib/launch-flags";
import { Link } from "@/i18n/navigation";
import { FeatureTabs } from "@/components/industries/FeatureTabs";
import { BenefitIcon } from "@/components/industries/BenefitIcon";
import { CallFlow } from "@/components/industries/CallFlow";
import { HeroCall } from "@/components/industries/HeroCall";
import { IndustryDemo } from "@/components/industries/IndustryDemo";
import { IndustryPhoto } from "@/components/industries/IndustryArt";
import {
  getIndustryById,
  relatedIndustries,
  tradeAnchor,
} from "@/content/industries/registry";
import type {
  IndustryEntry,
  IndustryLocale,
  IndustryPageContent,
  OutcomeKind,
  PhotoSlot,
} from "@/content/industries/types";

type Labels = Awaited<ReturnType<typeof getTranslations>>;

const OUTCOME_LABEL_KEY: Record<
  OutcomeKind,
  "outcomeConfirmed" | "outcomeRequested" | "outcomeHandled" | "outcomeHumanFollowUp"
> = {
  confirmed: "outcomeConfirmed",
  requested: "outcomeRequested",
  handled: "outcomeHandled",
  humanFollowUp: "outcomeHumanFollowUp",
};

const EYEBROW = "text-mono-label m-0 text-ember-text";
const SECTION_TITLE =
  "m-0 font-heading text-[clamp(1.75rem,3.4vw,2.875rem)] font-bold leading-[1.06] tracking-[-0.035em] text-heading text-balance";

/**
 * The one template every published industry renders through. Each section
 * takes typed content from the registry; optional sections (photos, tabs,
 * trades, related industries) are omitted when there is nothing to show, so
 * no page ever has an empty grid or invented proof.
 */
export async function IndustryPage({
  entry,
  locale,
  preview = false,
}: {
  entry: IndustryEntry & { page: IndustryPageContent };
  locale: IndustryLocale;
  preview?: boolean;
}) {
  const t = await getTranslations("industriesPage");
  const page = entry.page;
  const related = relatedIndustries(entry);

  return (
    <article data-industry={entry.id}>
      <Hero entry={entry} locale={locale} t={t} preview={preview} />
      <Problems page={page} locale={locale} t={t} />
      <DemoSection page={page} locale={locale} t={t} />
      <Benefits page={page} locale={locale} t={t} />
      <Workflow page={page} locale={locale} t={t} />
      {page.tabs?.length ? <Features page={page} locale={locale} t={t} /> : null}
      {page.trades?.length ? <Trades entry={entry} locale={locale} t={t} /> : null}
      <Answers entry={entry} locale={locale} t={t} />
      {related.length ? <Related entries={related} locale={locale} t={t} /> : null}
      <ClosingCta entry={entry} locale={locale} t={t} />
    </article>
  );
}

function demoHref(entry: IndustryEntry) {
  return { pathname: "/book-audit" as const, query: { industry: entry.id } };
}

function Breadcrumbs({ entry, locale, t }: { entry: IndustryEntry; locale: IndustryLocale; t: Labels }) {
  const link = "rounded-sm text-white/65 underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange";
  return (
    <nav aria-label={t("breadcrumbLabel")}>
      <ol className="m-0 flex list-none flex-wrap items-center gap-x-2 gap-y-1 p-0 text-[13.5px]">
        <li>
          <Link href="/" className={link}>
            {t("breadcrumbHome")}
          </Link>
        </li>
        <li aria-hidden="true" className="text-white/30">/</li>
        <li>
          <Link href="/industries" className={link}>
            {t("breadcrumbIndustries")}
          </Link>
        </li>
        <li aria-hidden="true" className="text-white/30">/</li>
        <li>
          <span aria-current="page" className="text-white">
            {entry.title[locale]}
          </span>
        </li>
      </ol>
    </nav>
  );
}

function Hero({
  entry,
  locale,
  t,
  preview,
}: {
  entry: IndustryEntry & { page: IndustryPageContent };
  locale: IndustryLocale;
  t: Labels;
  preview: boolean;
}) {
  const { hero, photos, demo, workflow } = entry.page;
  const [first, second] = hero.headline[locale];
  return (
    <section className="relative isolate overflow-hidden bg-navy text-white">
      <span aria-hidden="true" className={styles.heroRule} />
      <Container className="pt-[clamp(24px,3.4vw,40px)] pb-[clamp(48px,7vw,104px)]">
        <Breadcrumbs entry={entry} locale={locale} t={t} />
        {preview ? (
          <p role="status" className="mt-5 mb-0 inline-flex rounded-[var(--radius-sm)] border border-orange/50 bg-orange/10 px-3 py-2 text-[13.5px] text-white">
            {t("previewNotice")}
          </p>
        ) : null}
        <div
          className={`mt-[clamp(32px,5vw,64px)] grid items-end gap-x-[clamp(32px,5vw,80px)] gap-y-10 ${
            photos?.length ? "lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]" : ""
          }`}
        >
          <div className="min-w-0">
            <p className="text-mono-label m-0 text-orange-dark">{hero.eyebrow[locale]}</p>
            <h1 className="mt-5 mb-0 max-w-[16ch] font-heading text-[clamp(2.25rem,5.6vw,4.625rem)] font-extrabold leading-[1.02] tracking-[-0.042em] text-balance [overflow-wrap:anywhere] [hyphens:auto]">
              <span className="tc-rise block">{first}</span>
              <span className="tc-rise block text-white/55 [--rise-delay:90ms]">{second}</span>
            </h1>
            <p className="mt-7 mb-0 max-w-[58ch] text-[clamp(16px,1.35vw,19px)] leading-[1.6] text-white/72">
              {hero.subheading[locale]}
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <CTAButton href={demoHref(entry)} variant="ember" size="lg">
                {t("heroPrimaryCta")}
              </CTAButton>
              <CTAButton href="/pricing" variant="ghost-ink" size="lg">
                {t("heroSecondaryCta")}
              </CTAButton>
            </div>
          </div>
          {photos?.length ? (
            <div className="tc-art-intro relative pb-9">
              <Mosaic photos={photos} locale={locale} />
              <HeroCall
                incoming={t("flowIncoming")}
                inbound={workflow.inbound[locale]}
                answered={t("heroAnswered")}
                outcome={{
                  kind: demo.outcome.kind,
                  kindLabel: t(OUTCOME_LABEL_KEY[demo.outcome.kind]),
                  title: demo.outcome.title[locale],
                }}
              />
            </div>
          ) : null}
        </div>
      </Container>
    </section>
  );
}

/** One, two or three slots, composed as an asymmetric mosaic. */
function Mosaic({ photos, locale }: { photos: PhotoSlot[]; locale: IndustryLocale }) {
  const [a, b, c] = photos;
  // One drawing: the call card covers its lower edge, so it goes without a caption.
  if (!b)
    return <IndustryPhoto slot={a!} locale={locale} priority captioned={false} className="aspect-[5/4] w-full" />;
  return (
    <div className="grid grid-cols-[1.15fr_0.85fr] grid-rows-2 gap-3 [height:clamp(280px,34vw,440px)]">
      <IndustryPhoto slot={a!} locale={locale} priority className="row-span-2" sizes="(min-width: 1024px) 24vw, 55vw" />
      <IndustryPhoto slot={b} locale={locale} className={c ? "" : "row-span-2"} sizes="(min-width: 1024px) 18vw, 45vw" />
      {c ? <IndustryPhoto slot={c} locale={locale} sizes="(min-width: 1024px) 18vw, 45vw" /> : null}
    </div>
  );
}

function Problems({ page, locale, t }: { page: IndustryPageContent; locale: IndustryLocale; t: Labels }) {
  return (
    <section className="bg-paper py-[clamp(56px,8vw,112px)]" aria-labelledby="industry-problems">
      <Container className="grid gap-x-[clamp(32px,6vw,96px)] gap-y-10 lg:grid-cols-[minmax(0,0.36fr)_minmax(0,0.64fr)]">
        <div className="lg:sticky lg:top-[calc(var(--header-h)+32px)] lg:self-start">
          <h2 id="industry-problems" className={SECTION_TITLE}>
            {t("problemsEyebrow")}
          </h2>
        </div>
        <ol className="m-0 list-none p-0">
          {page.problems.map((problem, i) => (
            <li
              key={problem.title.en}
              data-reveal
              data-reveal-index={i}
              className="tc-lineitem relative grid gap-x-6 gap-y-2 border-t border-[rgb(var(--ink-rgb)/0.14)] py-[clamp(22px,3vw,34px)] sm:grid-cols-[72px_minmax(0,1fr)]"
            >
              <span aria-hidden="true" className="font-mono text-[13px] font-medium tabular-nums text-ember-text">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="m-0 font-heading text-[clamp(20px,2vw,26px)] font-bold leading-[1.2] tracking-[-0.025em] text-heading">
                  {problem.title[locale]}
                </h3>
                <p className="mt-2.5 mb-0 max-w-[60ch] text-[16px] leading-[1.65] text-muted">{problem.body[locale]}</p>
              </div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}

function DemoSection({ page, locale, t }: { page: IndustryPageContent; locale: IndustryLocale; t: Labels }) {
  const demo = page.demo;
  const [stepBefore, rest = ""] = t.raw("demoStep").split("{current}") as [string, string?];
  const [stepMiddle, stepAfter = ""] = rest.split("{total}") as [string, string?];
  return (
    <section className="bg-paper-deep py-[clamp(56px,8vw,104px)]" aria-labelledby="industry-demo">
      <Container>
        <div className="mb-[clamp(24px,3.4vw,40px)] max-w-[44rem]">
          <p className={EYEBROW}>{t("demoEyebrow")}</p>
          <h2 id="industry-demo" className={`${SECTION_TITLE} mt-3`}>
            {t("demoTitle")}
          </h2>
        </div>
        <IndustryDemo
          setup={demo.setup[locale]}
          lines={demo.lines.map((line) => ({ speaker: line.speaker, text: line.text[locale] }))}
          fields={demo.fields.map((field) => ({ label: field.label[locale], value: field.value[locale] }))}
          outcome={{
            kind: demo.outcome.kind,
            kindLabel: t(OUTCOME_LABEL_KEY[demo.outcome.kind]),
            title: demo.outcome.title[locale],
            body: demo.outcome.body[locale],
          }}
          labels={{
            badge: t("demoBadge"),
            call: t("demoCall"),
            fields: t("demoFields"),
            outcome: t("demoOutcome"),
            controls: t("demoControls"),
            play: t("demoPlay"),
            pause: t("demoPause"),
            replay: t("demoReplay"),
            next: t("demoNext"),
            previous: t("demoPrevious"),
            stepBefore,
            stepMiddle,
            stepAfter,
            caller: t("speakerCaller"),
            receptionist: t("speakerReceptionist"),
          }}
        />
      </Container>
    </section>
  );
}

/** Mixed-size bento: wide, narrow / narrow, wide. The first card is the dark anchor. */
const BENTO = [
  "lg:col-span-4 bg-navy text-white",
  "lg:col-span-2 bg-surface",
  "lg:col-span-2 bg-surface",
  "lg:col-span-4 bg-surface",
];

function Benefits({ page, locale, t }: { page: IndustryPageContent; locale: IndustryLocale; t: Labels }) {
  return (
    <section className="bg-paper py-[clamp(56px,8vw,112px)]" aria-labelledby="industry-benefits">
      <Container>
        <div className="mb-[clamp(24px,3.4vw,44px)] grid gap-4 lg:grid-cols-[minmax(0,0.5fr)_minmax(0,0.5fr)] lg:items-end">
          <div>
            <p className={EYEBROW}>{t("benefitsEyebrow")}</p>
            <h2 id="industry-benefits" className={`${SECTION_TITLE} mt-3`}>
              {t("benefitsTitle")}
            </h2>
          </div>
        </div>
        <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 lg:grid-cols-6">
          {page.benefits.map((benefit, i) => {
            const dark = i === 0;
            return (
              <li
                key={benefit.title.en}
                data-reveal
                data-reveal-index={i}
                className={`tc-lift group flex min-h-[200px] flex-col justify-between gap-8 rounded-[var(--radius-lg)] border p-[clamp(22px,2.6vw,34px)] ${
                  dark ? "border-transparent" : "border-[rgb(var(--ink-rgb)/0.1)]"
                } ${BENTO[i] ?? "lg:col-span-3 bg-surface"} ${i === 0 || i === 3 ? "md:col-span-2" : ""}`}
              >
                <BenefitIcon id={benefit.icon} dark={dark} />
                <div>
                  <h3
                    className={`m-0 font-heading font-bold leading-[1.15] tracking-[-0.03em] ${
                      i === 0 || i === 3 ? "text-[clamp(22px,2.4vw,30px)]" : "text-[clamp(19px,1.8vw,22px)]"
                    } ${dark ? "text-white" : "text-heading"}`}
                  >
                    {benefit.title[locale]}
                  </h3>
                  <p className={`mt-3 mb-0 max-w-[52ch] text-[15.5px] leading-[1.6] ${dark ? "text-white/72" : "text-muted"}`}>
                    {benefit.body[locale]}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}

function Workflow({ page, locale, t }: { page: IndustryPageContent; locale: IndustryLocale; t: Labels }) {
  const { workflow } = page;
  return (
    <section className="bg-surface py-[clamp(56px,8vw,112px)]" aria-labelledby="industry-workflow">
      <Container>
        <div data-reveal className="mb-[clamp(24px,3.4vw,44px)] max-w-[44rem]">
          <p className={EYEBROW}>{t("workflowEyebrow")}</p>
          <h2 id="industry-workflow" className={`${SECTION_TITLE} mt-3`}>
            {t("workflowTitle")}
          </h2>
        </div>
        <CallFlow
          labelledBy="industry-workflow"
          inbound={workflow.inbound[locale]}
          middle={workflow.middle[locale]}
          outcomes={workflow.outcomes.map((outcome) => ({
            kind: outcome.kind,
            kindLabel: t(OUTCOME_LABEL_KEY[outcome.kind]),
            title: outcome.title[locale],
            body: outcome.body[locale],
            caller: outcome.exchange.caller[locale],
            receptionist: outcome.exchange.receptionist[locale],
          }))}
          labels={{
            badge: t("flowBadge"),
            hint: t("flowHint"),
            controls: t("flowControls"),
            outcomes: t("flowOutcomes"),
            incoming: t("flowIncoming"),
            ringing: t("flowRinging"),
            answered: t("flowAnswered"),
            listening: t("flowListening"),
            speaking: t("flowSpeaking"),
            done: t("flowDone"),
            caller: t("speakerCaller"),
            receptionist: t("speakerReceptionist"),
            play: t("demoPlay"),
            pause: t("demoPause"),
            replay: t("demoReplay"),
          }}
        />
      </Container>
    </section>
  );
}

function Features({ page, locale, t }: { page: IndustryPageContent; locale: IndustryLocale; t: Labels }) {
  return (
    <section className="bg-paper py-[clamp(56px,8vw,112px)]" aria-labelledby="industry-features">
      <Container>
        <div className="mb-[clamp(24px,3.4vw,44px)] max-w-[44rem]">
          <p className={EYEBROW}>{t("featuresEyebrow")}</p>
          <h2 id="industry-features" className={`${SECTION_TITLE} mt-3`}>
            {t("featuresTitle")}
          </h2>
        </div>
        <FeatureTabs
          label={t("featuresLabel")}
          items={(page.tabs ?? []).map((tab) => ({
            id: tab.id,
            label: tab.label[locale],
            title: tab.title[locale],
            body: tab.body[locale],
            points: tab.points[locale],
          }))}
        />
      </Container>
    </section>
  );
}

function Trades({ entry, locale, t }: { entry: IndustryEntry & { page: IndustryPageContent }; locale: IndustryLocale; t: Labels }) {
  const sections = (entry.page.trades ?? [])
    .map((section) => ({ section, trade: getIndustryById(section.tradeId) }))
    .filter(({ trade }) => trade?.state === "published");
  if (!sections.length) return null;
  return (
    <section className="bg-surface py-[clamp(56px,8vw,112px)]" aria-labelledby="industry-trades">
      <Container>
        <div className="mb-[clamp(16px,2.4vw,28px)] max-w-[44rem]">
          <p className={EYEBROW}>{t("tradesEyebrow")}</p>
          <h2 id="industry-trades" className={`${SECTION_TITLE} mt-3`}>
            {t("tradesTitle")}
          </h2>
        </div>
        <ul className="m-0 list-none p-0">
          {sections.map(({ section, trade }) => (
            <li
              key={section.tradeId}
              id={tradeAnchor(section.tradeId)}
              data-reveal
              className="tc-lineitem group relative grid scroll-mt-[calc(var(--header-h)+24px)] gap-x-[clamp(24px,4vw,56px)] gap-y-3 border-b border-[rgb(var(--ink-rgb)/0.12)] py-[clamp(22px,3vw,34px)] lg:grid-cols-[minmax(0,0.26fr)_minmax(0,0.4fr)_minmax(0,0.34fr)]"
            >
              <h3 className="m-0 font-heading text-[clamp(19px,1.8vw,22px)] font-bold tracking-[-0.025em] text-heading transition-[translate,color] duration-300 ease-(--ease-out) group-hover:translate-x-1.5 group-hover:text-ember-text">
                {trade!.title[locale]}
              </h3>
              <div>
                <p className="m-0 text-[17px] leading-[1.45] text-text">{section.headline[locale]}</p>
                {trade!.page ? (
                  <Link
                    href={{ pathname: "/industries/[slug]", params: { slug: trade!.slug } }}
                    aria-label={`${t("exploreLink")}: ${trade!.title[locale]}`}
                    className="mt-2 inline-flex min-h-8 items-center gap-2 text-[14.5px] font-semibold text-ember-text underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
                  >
                    {t("exploreLink")}
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                      <path d="M3 8h10M9 4l4 4-4 4" />
                    </svg>
                  </Link>
                ) : null}
              </div>
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {section.focus[locale].map((item) => (
                  <li
                    key={item}
                    className="rounded-full border border-[rgb(var(--ink-rgb)/0.14)] bg-paper px-3 py-1.5 text-[13.5px] leading-tight text-secondary"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

function Answers({ entry, locale, t }: { entry: IndustryEntry & { page: IndustryPageContent }; locale: IndustryLocale; t: Labels }) {
  const transferOn = launchFlagEnabled("callTransfer");
  return (
    <section className="bg-paper py-[clamp(56px,8vw,112px)]" aria-labelledby="industry-faq">
      <Container className="grid gap-x-[clamp(32px,6vw,96px)] gap-y-8 lg:grid-cols-[minmax(0,0.36fr)_minmax(0,0.64fr)]">
        <div className="lg:sticky lg:top-[calc(var(--header-h)+32px)] lg:self-start">
          <h2 id="industry-faq" className={SECTION_TITLE}>
            {t("faqTitle")}
          </h2>
          <p className="mt-4 mb-0 max-w-[36ch] text-[16px] leading-[1.6] text-muted">{t("faqIntro")}</p>
          <CTAButton href={demoHref(entry)} variant="link" className="mt-5 min-h-11">
            {t("heroPrimaryCta")}
          </CTAButton>
        </div>
        <div className="min-w-0 border-y border-[rgb(var(--ink-rgb)/0.14)]">
          <FaqAccordion
            items={entry.page.faqs.map((faq) => ({
              q: faq.q[locale],
              a: (transferOn && faq.aWhenTransfer ? faq.aWhenTransfer : faq.a)[locale],
            }))}
          />
        </div>
      </Container>
    </section>
  );
}

function Related({ entries, locale, t }: { entries: IndustryEntry[]; locale: IndustryLocale; t: Labels }) {
  return (
    <section className="border-t border-[rgb(var(--ink-rgb)/0.1)] bg-paper py-[clamp(40px,5vw,64px)]" aria-labelledby="industry-related">
      <Container>
        <h2 id="industry-related" className="m-0 font-heading text-[22px] font-bold tracking-[-0.025em] text-heading">
          {t("relatedTitle")}
        </h2>
        <ul className="mt-5 mb-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((other) => (
            <li key={other.id}>
              <Link
                href={{ pathname: "/industries/[slug]", params: { slug: other.slug } }}
                className="group flex h-full flex-col gap-1.5 rounded-[var(--radius-md)] border border-[rgb(var(--ink-rgb)/0.12)] bg-surface p-5 transition-[border-color,translate] duration-200 ease-(--ease-out) hover:-translate-y-0.5 hover:border-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange motion-reduce:hover:translate-y-0"
              >
                <span className="flex items-center justify-between gap-3 font-heading text-[18px] font-bold tracking-[-0.02em] text-heading">
                  {other.title[locale]}
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className="shrink-0 text-ember-text transition-[translate] duration-200 group-hover:translate-x-0.5">
                    <path d="M3 8h10M9 4l4 4-4 4" />
                  </svg>
                </span>
                <span className="text-[14.5px] leading-[1.5] text-muted">{other.summary[locale]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

function ClosingCta({ entry, locale, t }: { entry: IndustryEntry & { page: IndustryPageContent }; locale: IndustryLocale; t: Labels }) {
  const { cta } = entry.page;
  return (
    <section className="relative isolate overflow-hidden bg-navy py-[clamp(64px,9vw,128px)] text-white" aria-labelledby="industry-cta">
      <span aria-hidden="true" className={styles.heroRule} />
      <Container className="grid gap-8 lg:grid-cols-[minmax(0,0.62fr)_minmax(0,0.38fr)] lg:items-end">
        <div>
          <h2 id="industry-cta" className="m-0 max-w-[18ch] font-heading text-[clamp(2rem,4.4vw,3.5rem)] font-extrabold leading-[1.04] tracking-[-0.04em] text-balance">
            {cta.title[locale]}
          </h2>
          <p className="mt-5 mb-0 max-w-[52ch] text-[clamp(16px,1.3vw,18px)] leading-[1.6] text-white/72">{cta.body[locale]}</p>
        </div>
        <div className="flex flex-wrap gap-3 lg:justify-end">
          <CTAButton href={demoHref(entry)} variant="ember" size="lg">
            {t("heroPrimaryCta")}
          </CTAButton>
          <CTAButton href="/pricing" variant="ghost-ink" size="lg">
            {t("ctaSecondary")}
          </CTAButton>
        </div>
      </Container>
    </section>
  );
}
