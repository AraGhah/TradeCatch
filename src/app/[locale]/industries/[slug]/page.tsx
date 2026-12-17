import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { IndustryPage } from "@/components/industries/IndustryPage";
import {
  industryLocale,
  industryPreviewEnabled,
  industryStaticSlugs,
  resolveIndustryPage,
} from "@/content/industries/registry";
import { routing } from "@/i18n/routing";
import { buildIndustryMetadata } from "@/lib/seo";

/**
 * /industries/<slug> (same slug in both locales). Published sectors are
 * prerendered. Anything else (an unknown slug, a draft, a trade that is a
 * section of its parent, or a review page outside preview) is a real 404.
 */
export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    industryStaticSlugs().map((slug) => ({ locale, slug })),
  );
}

type Params = Promise<{ locale: string; slug: string }>;

function resolve(slug: string) {
  const preview = industryPreviewEnabled();
  const entry = resolveIndustryPage(slug, { preview });
  return entry ? { entry, isPreview: entry.state !== "published" } : null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params;
  const found = resolve(slug);
  if (!found) return {};
  const lang = industryLocale(locale);
  return buildIndustryMetadata({
    locale,
    slug: found.entry.slug,
    title: found.entry.seo.title[lang],
    description: found.entry.seo.description[lang],
    noindex: found.isPreview,
  });
}

export default async function IndustrySlugPage({ params }: { params: Params }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const found = resolve(slug);
  if (!found || !found.entry.page) notFound();
  return (
    <IndustryPage
      entry={{ ...found.entry, page: found.entry.page }}
      locale={industryLocale(locale)}
      preview={found.isPreview}
    />
  );
}
