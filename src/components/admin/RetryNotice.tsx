"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { BusyLabel } from "@/components/ui/Spinner";
import { secondaryButton, useCommon } from "./console/ui";

/** Server-rendered figures that could not be read, with a way to ask for them again. */
export function RetryNotice() {
  const t = useTranslations("admin.platform");
  const common = useCommon();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-5 py-5 text-sm text-red-900">
      <p>{t("figuresError")}</p>
      <button
        type="button"
        disabled={pending}
        aria-busy={pending}
        onClick={() => startTransition(() => router.refresh())}
        className={secondaryButton}
      >
        <BusyLabel pending={pending} busyLabel={common.refreshing}>
          {common.retry}
        </BusyLabel>
      </button>
    </div>
  );
}
