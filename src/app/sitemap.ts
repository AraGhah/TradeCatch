import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { industrySitemapEntries } from "@/content/industries/sitemap";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://tradecatch.ca";

// Fixed content revision date — bump when marketing copy/structure meaningfully
// changes. Avoid `new Date()` which reports "just modified" on every build.
const CONTENT_LAST_MODIFIED = new Date("2026-09-17");

const PATHS = Object.keys(routing.pathnames).filter(
  (path) => path !== "/demo-video" && !path.includes("["),
);

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPages = routing.locales.flatMap((locale) =>
    PATHS.map((path) => {
      const pathnames =
        routing.pathnames[path as keyof typeof routing.pathnames];
      const localizedPath =
        typeof pathnames === "string" ? pathnames : pathnames[locale];

      return {
        url: `${SITE_URL}${locale === routing.defaultLocale ? "" : `/${locale}`}${
          localizedPath === "/" ? "" : localizedPath
        }`,
        lastModified: CONTENT_LAST_MODIFIED,
        changeFrequency: "monthly" as const,
        priority: path === "/" ? 1 : 0.7,
      };
    }),
  );

  // Industry pages come from the registry: published entries only.
  return [...staticPages, ...industrySitemapEntries(SITE_URL)];
}
