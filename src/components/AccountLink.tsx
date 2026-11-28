import type { AccountNav } from "@/components/useAccountNav";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange/60";

/**
 * The header's account entry, as a quiet text link. One real link whose
 * destination depends on who is signed in (see useAccountNav). The visible
 * words are short enough for a phone; the accessible name is the full label,
 * which always contains them (WCAG 2.5.3).
 */
export function AccountLink({ account }: { account: AccountNav }) {
  return (
    <a
      href={account.href}
      aria-label={account.label}
      title={account.label === account.shortLabel ? undefined : account.label}
      aria-busy={account.busy || undefined}
      data-account-state={account.state}
      onClick={account.onActivate}
      className={`flex h-10 min-w-10 shrink-0 items-center justify-center whitespace-nowrap rounded-[var(--radius-sm)] px-2 text-[14px] font-medium text-secondary transition-colors hover:bg-[rgb(var(--ink-rgb)/0.05)] hover:text-heading min-[1080px]:px-2.5 min-[1080px]:text-[14.5px] min-[1280px]:text-[15px] max-[420px]:px-1 max-[360px]:px-0.5 max-[360px]:text-[12px] ${
        account.busy ? "cursor-progress opacity-60" : ""
      } ${FOCUS_RING}`}
    >
      {account.shortLabel}
    </a>
  );
}
