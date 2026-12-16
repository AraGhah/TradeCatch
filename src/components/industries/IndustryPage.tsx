import { getTranslations } from "next-intl/server";
import styles from "./industries.module.css";
import { Container } from "@/components/Container";
import { CTAButton } from "@/components/CTAButton";
import { FaqAccordion } from "@/components/FaqAccordion";
import { Link } from "@/i18n/navigation";
import { FeatureTabs } from "@/components/industries/FeatureTabs";
import { IndustryDemo } from "@/components/industries/IndustryDemo";
import { IndustryPhoto } from "@/components/industries/IndustryArt";
import { OutcomeBadge } from "@/components/industries/OutcomeBadge";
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

const OUTCOME_LABEL_KEY: Record<OutcomeKind, "outcomeConfirmed" | "outcomeRequested" | "outcomeHumanFollowUp"> = {
  confirmed: "outcomeConfirmed",
  requested: "outcomeRequested",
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
      <AnswersAndLimits page={page} locale={locale} t={t} />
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
  const { hero, photos } = entry.page;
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
              <span className="block">{first}</span>
              <span className="block text-white/55">{second}</span>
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
          {photos?.length ? <Mosaic photos={photos} locale={locale} /> : null}
        </div>
      </Container>
    </section>
  );
}

/** One, two or three slots, composed as an asymmetric mosaic. */
function Mosaic({ photos, locale }: { photos: PhotoSlot[]; locale: IndustryLocale }) {
  const [a, b, c] = photos;
  if (!b)
    return <IndustryPhoto slot={a!} locale={locale} priority className="aspect-[5/4] w-full" />;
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
              className="grid gap-x-6 gap-y-2 border-t border-[rgb(var(--ink-rgb)/0.14)] py-[clamp(22px,3vw,34px)] sm:grid-cols-[72px_minmax(0,1fr)]"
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
                className={`flex min-h-[200px] flex-col justify-between gap-8 rounded-[var(--radius-lg)] border p-[clamp(22px,2.6vw,34px)] ${
                  dark ? "border-transparent" : "border-[rgb(var(--ink-rgb)/0.1)]"
                } ${BENTO[i] ?? "lg:col-span-3 bg-surface"} ${i === 0 || i === 3 ? "md:col-span-2" : ""}`}
              >
                <span
                  aria-hidden="true"
                  className={`font-mono text-[12px] tabular-nums ${dark ? "text-orange-dark" : "text-ember-text"}`}
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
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
        <div className="mb-[clamp(28px,4vw,52px)] max-w-[44rem]">
          <p className={EYEBROW}>{t("workflowEyebrow")}</p>
          <h2 id="industry-workflow" className={`${SECTION_TITLE} mt-3`}>
            {t("workflowTitle")}
          </h2>
        </div>
        <ol className="m-0 grid list-none items-center gap-0 p-0 lg:grid-cols-[minmax(0,0.9fr)_56px_minmax(0,1fr)_56px_minmax(0,1.5fr)]">
          <li data-reveal className="rounded-[var(--radius-lg)] border border-[rgb(var(--ink-rgb)/0.12)] bg-paper p-5">
            <span className="text-mono-label text-muted">01</span>
            <p className="mt-2 mb-0 font-heading text-[19px] font-bold leading-[1.25] tracking-[-0.02em] text-heading">
              {workflow.inbound[locale]}
            </p>
          </li>
          <Connector />
          <li data-reveal className="relative rounded-[var(--radius-lg)] bg-navy p-5 text-white shadow-[var(--shadow-ink-panel)]">
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className={`${styles.pulse} inline-block h-2 w-2 rounded-full bg-orange`} />
              <span className="text-mono-label text-white/60">02 · TradeCatch</span>
            </span>
            <p className="mt-2 mb-0 font-heading text-[19px] font-bold leading-[1.25] tracking-[-0.02em]">
              {workflow.middle[locale]}
            </p>
          </li>
          <Connector />
          <li data-reveal className="min-w-0">
            <span className="sr-only">03</span>
            <ul className="m-0 grid list-none gap-3 p-0">
              {workflow.outcomes.map((outcome) => (
                <li
                  key={`${outcome.kind}-${outcome.capability}`}
                  className="rounded-[var(--radius-md)] border border-[rgb(var(--ink-rgb)/0.12)] bg-surface p-4"
                >
                  <OutcomeBadge kind={outcome.kind} label={t(OUTCOME_LABEL_KEY[outcome.kind])} />
                  <p className="mt-2.5 mb-0 text-[16px] font-semibold leading-[1.3] text-heading">{outcome.title[locale]}</p>
                  <p className="mt-1 mb-0 text-[14.5px] leading-[1.55] text-muted">{outcome.body[locale]}</p>
                </li>
              ))}
            </ul>
          </li>
        </ol>
      </Container>
    </section>
  );
}

/** Decorative arrow between workflow stages: down on narrow screens, right on wide ones. */
function Connector() {
  return (
    <li aria-hidden="true" className="flex h-10 items-center justify-center lg:h-auto">
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" className="rotate-90 text-orange lg:rotate-0" focusable="false">
        <path d="M3 14h20M17 8l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </li>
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
              className="grid scroll-mt-[calc(var(--header-h)+24px)] gap-x-[clamp(24px,4vw,56px)] gap-y-3 border-b border-[rgb(var(--ink-rgb)/0.12)] py-[clamp(22px,3vw,34px)] lg:grid-cols-[minmax(0,0.26fr)_minmax(0,0.4fr)_minmax(0,0.34fr)]"
            >
              <h3 className="m-0 font-heading text-[clamp(19px,1.8vw,22px)] font-bold tracking-[-0.025em] text-heading">
                {trade!.title[locale]}
              </h3>
              <p className="m-0 text-[17px] leading-[1.45] text-text">{section.headline[locale]}</p>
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

function AnswersAndLimits({ page, locale, t }: { page: IndustryPageContent; locale: IndustryLocale; t: Labels }) {
  return (
    <section className="bg-paper py-[clamp(56px,8vw,112px)]" aria-labelledby="industry-faq">
      <Container className="grid gap-x-[clamp(32px,5vw,80px)] gap-y-12 lg:grid-cols-[minmax(0,0.38fr)_minmax(0,0.62fr)]">
        <aside aria-labelledby="industry-limits" className="lg:sticky lg:top-[calc(var(--header-h)+32px)] lg:self-start">
          <div className="rounded-[var(--radius-lg)] border border-[rgb(var(--ink-rgb)/0.12)] bg-paper-deep p-[clamp(22px,2.6vw,32px)]">
            <h2 id="industry-limits" className="m-0 font-heading text-[22px] font-bold tracking-[-0.025em] text-heading">
              {t("limitsTitle")}
            </h2>
            <p className="mt-2 mb-0 text-[14.5px] leading-[1.55] text-muted">{t("limitsIntro")}</p>
            <ul className="mt-5 mb-0 grid list-none gap-3 p-0">
              {page.limitations[locale].map((item) => (
                <li key={item} className="flex gap-3 text-[15px] leading-[1.5] text-text">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    aria-hidden="true"
                    focusable="false"
                    className="mt-[3px] shrink-0 text-muted"
                  >
                    <circle cx="8" cy="8" r="6.2" />
                    <path d="M5.6 8h4.8" />
                  </svg>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </aside>
        <div className="min-w-0">
          <h2 id="industry-faq" className={SECTION_TITLE}>
            {t("faqTitle")}
          </h2>
          <div className="mt-6">
            <FaqAccordion items={page.faqs.map((faq) => ({ q: faq.q[locale], a: faq.a[locale] }))} />
          </div>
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
