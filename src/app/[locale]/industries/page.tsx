import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { Container } from "@/components/Container";
import { CTAButton } from "@/components/CTAButton";
import { IndustryPhoto } from "@/components/industries/IndustryArt";
import styles from "@/components/industries/industries.module.css";
import {
  industryLocale,
  publishedSectors,
  publishedTrades,
  tradeAnchor,
} from "@/content/industries/registry";
import { Link } from "@/i18n/navigation";
import { buildMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "industriesPage" });
  return buildMetadata({
    locale,
    pathname: "/industries",
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

/**
 * The industries directory. Kept at /industries (the URL that already ranks
 * and is linked from the home page) instead of a new /solutions page: the
 * Solutions menu is the navigation, this is its "explore all" destination.
 * Everything listed comes from the registry; drafts and review entries never
 * appear.
 */
export default async function IndustriesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("industriesPage");
  const lang = industryLocale(locale);

  const sectors = publishedSectors();
  const featured = sectors.find((entry) => entry.id === "home-services") ?? sectors[0];
  const others = sectors.filter((entry) => entry.id !== featured?.id);
  const trades = featured ? publishedTrades(featured.id) : [];
  const featuredHref = featured
    ? ({ pathname: "/industries/[slug]", params: { slug: featured.slug } } as const)
    : null;

  return (
    <>
      <section className="relative isolate overflow-hidden bg-navy text-white">
        <span aria-hidden="true" className={styles.heroRule} />
        <Container className="grid items-center gap-x-[clamp(32px,5vw,80px)] gap-y-10 pt-[clamp(40px,6vw,88px)] pb-[clamp(44px,6vw,96px)] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <div className="min-w-0">
            <p className="text-mono-label m-0 text-orange-dark">{t("eyebrow")}</p>
            <h1 className="tc-rise mt-5 mb-0 max-w-[18ch] font-heading text-[clamp(2.25rem,5.4vw,4.5rem)] font-extrabold leading-[1.03] tracking-[-0.042em] text-balance">
              {t("headline")}
            </h1>
            <p className="mt-6 mb-0 max-w-[60ch] text-[clamp(16px,1.35vw,19px)] leading-[1.6] text-white/72">
              {t("intro")}
            </p>
          </div>
          {/* The directory as a small board of lines: pick one to open it. */}
          <ul className="tc-art-intro m-0 hidden list-none grid-cols-2 gap-3 p-0 lg:grid">
            {sectors.slice(0, 4).map((entry) => (
              <li key={entry.id}>
                <Link
                  href={{ pathname: "/industries/[slug]", params: { slug: entry.slug } }}
                  className="group block overflow-hidden rounded-[var(--radius-lg)] border border-white/10 bg-ink-panel transition-colors duration-300 hover:border-white/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
                >
                  {entry.page?.photos?.[0] ? (
                    <IndustryPhoto slot={{ ...entry.page.photos[0], id: `hero-${entry.id}` }} locale={lang} captioned={false} className="aspect-[8/5] min-h-0 rounded-none border-0" sizes="18vw" />
                  ) : null}
                  <span className="flex items-center justify-between gap-2 border-t border-white/10 px-4 py-3 text-[14px] font-semibold text-white">
                    {entry.title[lang]}
                    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className="shrink-0 text-orange transition-[translate] duration-200 group-hover:translate-x-1">
                      <path d="M3 8h10M9 4l4 4-4 4" />
                    </svg>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {featured?.page && featuredHref ? (
        <section className="bg-paper py-[clamp(56px,8vw,112px)]" aria-labelledby="featured-industry">
          <Container className="grid items-center gap-x-[clamp(32px,6vw,96px)] gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
            <div className="min-w-0">
              <p className="text-mono-label m-0 text-ember-text">{t("featuredEyebrow")}</p>
              <h2
                id="featured-industry"
                className="mt-3 mb-0 font-heading text-[clamp(2rem,4vw,3.25rem)] font-bold leading-[1.04] tracking-[-0.04em] text-heading text-balance"
              >
                {featured.title[lang]}
              </h2>
              <p className="mt-5 mb-0 max-w-[54ch] text-[17px] leading-[1.6] text-muted">
                {featured.page.hero.subheading[lang]}
              </p>
              {trades.length ? (
                <div className="mt-8">
                  <p className="m-0 text-[13px] font-semibold text-secondary">{t("tradesLabel")}</p>
                  <ul className="mt-3 mb-0 grid list-none gap-x-6 p-0 sm:grid-cols-2">
                    {trades.map((trade) => (
                      <li key={trade.id} className="border-b border-[rgb(var(--ink-rgb)/0.12)]">
                        <Link
                          href={
                            trade.page
                              ? { pathname: "/industries/[slug]", params: { slug: trade.slug } }
                              : { ...featuredHref, hash: tradeAnchor(trade.id) }
                          }
                          className="group flex min-h-12 items-center justify-between gap-3 py-2.5 text-[16px] font-semibold text-heading transition-colors hover:text-ember-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
                        >
                          {trade.title[lang]}
                          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className="shrink-0 text-ember-text transition-[translate] duration-200 group-hover:translate-x-0.5">
                            <path d="M3 8h10M9 4l4 4-4 4" />
                          </svg>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="mt-9">
                <CTAButton href={featuredHref} variant="ink" size="lg">
                  {t("featuredCta")}
                </CTAButton>
              </div>
            </div>
            {featured.page.photos?.length ? (
              <div data-reveal className="grid grid-cols-2 gap-3 [height:clamp(300px,36vw,480px)]">
                {featured.page.photos.slice(0, 3).map((slot, i) => (
                  <IndustryPhoto
                    key={slot.id}
                    slot={slot}
                    locale={lang}
                    className={i === 0 ? "row-span-2" : ""}
                    sizes="(min-width: 1024px) 22vw, 50vw"
                  />
                ))}
              </div>
            ) : null}
          </Container>
        </section>
      ) : null}

      {others.length ? (
        <section className="bg-surface py-[clamp(56px,8vw,104px)]" aria-labelledby="more-industries">
          <Container>
            <div className="max-w-[44rem]">
              <h2
                id="more-industries"
                className="m-0 font-heading text-[clamp(1.75rem,3.2vw,2.5rem)] font-bold leading-[1.08] tracking-[-0.035em] text-heading"
              >
                {t("gridTitle")}
              </h2>
              <p className="mt-3 mb-0 text-[16px] leading-[1.6] text-muted">{t("gridIntro")}</p>
            </div>
            <ul className="mt-8 mb-0 grid list-none gap-4 p-0 md:grid-cols-2 lg:grid-cols-4">
              {others.map((entry, i) => {
                const slot = entry.page?.photos?.[0];
                return (
                  // The first card is wide, so seven cards fill the grid at two and at four columns.
                  <li key={entry.id} data-reveal data-reveal-index={i} className={i === 0 && others.length % 2 ? "md:col-span-2" : ""}>
                    <Link
                      href={{ pathname: "/industries/[slug]", params: { slug: entry.slug } }}
                      className="group grid h-full grid-rows-[auto_1fr] overflow-hidden rounded-[var(--radius-lg)] border border-[rgb(var(--ink-rgb)/0.12)] bg-paper transition-[border-color,translate,box-shadow] duration-300 ease-(--ease-out) hover:-translate-y-0.5 hover:border-navy hover:shadow-[var(--shadow-card-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange motion-reduce:hover:translate-y-0"
                    >
                      {slot ? (
                        <IndustryPhoto slot={slot} locale={lang} captioned={false} className={`rounded-none border-0 ${i === 0 && others.length % 2 ? "aspect-[16/10] md:aspect-[16/5]" : "aspect-[16/10]"}`} sizes="(min-width: 768px) 30vw, 100vw" />
                      ) : (
                        <span aria-hidden="true" />
                      )}
                      <span className="flex flex-col justify-between gap-6 p-[clamp(20px,2.4vw,28px)]">
                        <span>
                          <span className="block font-heading text-[clamp(21px,2vw,26px)] font-bold leading-[1.15] tracking-[-0.03em] text-heading">
                            {entry.title[lang]}
                          </span>
                          <span className="mt-2 block text-[15px] leading-[1.55] text-muted">{entry.summary[lang]}</span>
                        </span>
                        <span className="inline-flex items-center gap-2 text-[14.5px] font-semibold text-ember-text">
                          {t("exploreLink")}
                          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className="transition-[translate] duration-200 group-hover:translate-x-0.5">
                            <path d="M3 8h10M9 4l4 4-4 4" />
                          </svg>
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Container>
        </section>
      ) : null}

      <section className="bg-paper py-[clamp(56px,7vw,96px)]" aria-labelledby="industry-contact">
        <Container>
          <div className="grid gap-6 rounded-[var(--radius-xl)] bg-navy p-[clamp(28px,4vw,56px)] text-white lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div>
              <h2 id="industry-contact" className="m-0 font-heading text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-[1.08] tracking-[-0.035em]">
                {t("contactTitle")}
              </h2>
              <p className="mt-3 mb-0 max-w-[52ch] text-[16px] leading-[1.6] text-white/72">{t("contactBody")}</p>
            </div>
            <CTAButton href="/book-audit" variant="ember" size="lg">
              {t("contactCta")}
            </CTAButton>
          </div>
        </Container>
      </section>
    </>
  );
}
