"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { primaryButton } from "@/components/admin/console/ui";

/** An admin page that failed to render: the menu stays, and the page can be tried again. */
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("admin.platform");
  useEffect(() => {
    console.error("[admin-error]", error);
  }, [error]);
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-5 py-6">
      <h1 className="font-heading text-xl font-extrabold text-navy">{t("pageErrorTitle")}</h1>
      <p className="text-sm text-navy/80">{t("pageErrorBody")}</p>
      <button type="button" onClick={reset} className={primaryButton}>
        {t("pageErrorRetry")}
      </button>
    </div>
  );
}
