import type { Metadata } from "next";
import { getPathname } from "@/i18n/pathname";
import type { AppPathnames } from "@/i18n/routing";

type StaticPathname = Exclude<AppPathnames, `${string}[${string}`>;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://tradecatch.ca";

const OG_IMAGE_PATH = "/og.svg";

export function getSiteUrl() {
  return SITE_URL.replace(/\/$/, "");
}

function absoluteOgImageUrl() {
  return `${getSiteUrl()}${OG_IMAGE_PATH}`;
}

export function buildMetadata({
  locale,
  pathname,
  title,
  description,
}: {
  locale: string;
  pathname: StaticPathname;
  title: string;
  description?: string;
}): Metadata {
  return localizedMetadata({
    locale,
    enPath: getPathname({ href: pathname, locale: "en" }),
    frPath: getPathname({ href: pathname, locale: "fr" }),
    title,
    description,
  });
}

/**
 * Metadata for an industry page (/industries/[slug]). `noindex` is for review
 * pages shown under INDUSTRY_PREVIEW: they keep no canonical or hreflang so
 * nothing points search engines at them.
 */
export function buildIndustryMetadata({
  locale,
  slug,
  title,
  description,
  noindex = false,
}: {
  locale: string;
  slug: string;
  title: string;
  description?: string;
  noindex?: boolean;
}): Metadata {
  const href = { pathname: "/industries/[slug]" as const, params: { slug } };
  const metadata = localizedMetadata({
    locale,
    enPath: getPathname({ href, locale: "en" }),
    frPath: getPathname({ href, locale: "fr" }),
    title,
    description,
  });
  if (!noindex) return metadata;
  return {
    ...metadata,
    alternates: undefined,
    robots: { index: false, follow: false },
  };
}

function localizedMetadata({
  locale,
  enPath,
  frPath,
  title,
  description,
}: {
  locale: string;
  enPath: string;
  frPath: string;
  title: string;
  description?: string;
}): Metadata {
  const currentPath = locale === "fr" ? frPath : enPath;

  return {
    title,
    description,
    alternates: {
      canonical: `${SITE_URL}${currentPath}`,
      languages: {
        "en-CA": `${SITE_URL}${enPath}`,
        "fr-CA": `${SITE_URL}${frPath}`,
        "x-default": `${SITE_URL}${enPath}`,
      },
    },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}${currentPath}`,
      siteName: "TradeCatch",
      locale: locale === "fr" ? "fr_CA" : "en_CA",
      type: "website",
      images: [
        {
          url: absoluteOgImageUrl(),
          width: 1200,
          height: 630,
          alt: "TradeCatch",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [absoluteOgImageUrl()],
    },
  };
}
