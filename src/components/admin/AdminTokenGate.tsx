"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { timedFetch } from "@/lib/client/timed-fetch";
import { InlineStatus } from "@/components/ui/Spinner";
import { secondaryButton, useCommon } from "./console/ui";

/** How long the page may take to come back once the token was issued. */
const REFRESH_LIMIT_MS = 20_000;


export function AdminTokenGate() {
  const t = useTranslations("admin.platform");
  const common = useCommon();
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      try {
        const res = await timedFetch("/api/auth/admin-token", { method: "POST" });
        if (cancelled) return;
        if (!res.ok) return setFailed(true);
        router.refresh();
        // The refresh replaces this gate with the page. If it never does (the
        // cookie was blocked, the refresh was lost), say so instead of waiting.
        timer = setTimeout(() => setFailed(true), REFRESH_LIMIT_MS);
      } catch {
        // Offline or no answer in time: show the error instead of waiting forever.
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [router]);

  if (failed) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-5 py-5 text-sm text-red-900">
        <p>{t("tokenError")}</p>
        <button type="button" className={secondaryButton} onClick={() => window.location.reload()}>
          {common.retry}
        </button>
      </div>
    );
  }
  return <InlineStatus>{t("tokenWait")}</InlineStatus>;
}
