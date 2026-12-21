import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

/** Keep retired demo URLs pointing to the localized home page. */
export default async function DemoVideoPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  redirect(locale === "fr" ? "/fr" : "/");
}
