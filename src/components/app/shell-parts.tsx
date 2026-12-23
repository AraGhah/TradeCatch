"use client";

import { motion } from "framer-motion";
import { LogOut } from "lucide-react";
import { LogoMark } from "@/components/BrandLockup";
import { BusyLabel } from "@/components/ui/Spinner";
import { useSidebar } from "@/components/ui/sidebar";
import { Link } from "@/i18n/navigation";
import { timedFetch } from "@/lib/client/timed-fetch";
import { useSingleFlight } from "@/lib/client/use-single-flight";
import { cn } from "@/lib/cn";

/**
 * The sidebar pieces the contractor workspace (AppShell) and the admin console
 * (AdminShell) share, so both look and sign out the same way.
 */

export const ICON_CLASS = "h-5 w-5 shrink-0 text-heading";
export const ICON_STROKE = 1.75;

/** Signs out, then leaves for the sign-in page. Stays put if the server did not answer. */
export function useLogout(locale: "en" | "fr") {
  const flight = useSingleFlight();
  async function logoutHandler() {
    try {
      await timedFetch("/api/auth/logout", { method: "POST" });
    } catch {
      return;
    }
    window.location.href = locale === "fr" ? "/fr/connexion" : "/login";
  }
  return { run: () => void flight.run(logoutHandler), pending: flight.pending };
}

function userInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

/** The logo at the top of the sidebar; the name hides while the sidebar is a rail. */
export function BrandHeader({
  href = "/app",
  label = "TradeCatch",
}: {
  href?: "/app" | "/admin";
  label?: string;
}) {
  const { open, animate } = useSidebar();
  return (
    <Link
      href={href}
      className="relative z-20 flex items-center gap-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
      aria-label={label}
    >
      <LogoMark className="h-8 w-8 rounded-[9px]" />
      <motion.span
        transition={{ duration: 0 }}
        animate={{
          display: animate ? (open ? "inline-block" : "none") : "inline-block",
          opacity: animate ? (open ? 1 : 0) : 1,
        }}
        className="font-cabinet text-[17px] font-extrabold tracking-[-0.03em] text-heading whitespace-pre"
      >
        {label}
      </motion.span>
    </Link>
  );
}

/** Who is signed in, and the way out. */
export function AccountFooter({
  userName,
  detail,
  onLogout,
  logoutPending,
  logoutLabel,
  loggingOutLabel,
}: {
  userName: string;
  /** The line under the name: the business and plan, or the administrator role. */
  detail: string;
  onLogout: () => void;
  logoutPending: boolean;
  logoutLabel: string;
  loggingOutLabel: string;
}) {
  const { open, animate } = useSidebar();
  const initials = userInitials(userName);

  return (
    <div className="flex flex-col gap-3 border-t border-[rgb(var(--ink-rgb)/0.08)] pt-4">
      <div className="flex items-center gap-2 px-2 py-1">
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy text-[11px] font-semibold tracking-wide text-white"
          aria-hidden
        >
          {initials}
        </span>
        <motion.div
          transition={{ duration: 0 }}
          animate={{
            display: animate ? (open ? "block" : "none") : "block",
            opacity: animate ? (open ? 1 : 0) : 1,
          }}
          className="min-w-0"
        >
          <p className="truncate text-sm font-medium text-heading">
            {userName}
          </p>
          <p className="truncate text-xs text-muted">
            {detail}
          </p>
        </motion.div>
      </div>
      <button
        type="button"
        disabled={logoutPending}
        aria-busy={logoutPending || undefined}
        aria-label={logoutLabel}
        title={!open && animate ? logoutLabel : undefined}
        onClick={onLogout}
        className={cn(
          "group/sidebar flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-muted",
          "hover:bg-[rgb(var(--ink-rgb)/0.05)] hover:text-heading",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2",
          "disabled:cursor-not-allowed disabled:opacity-60",
        )}
      >
        <LogOut className={ICON_CLASS} strokeWidth={ICON_STROKE} aria-hidden />
        <motion.span
          transition={{ duration: 0 }}
          animate={{
            display: animate
              ? open
                ? "inline-block"
                : "none"
              : "inline-block",
            opacity: animate ? (open ? 1 : 0) : 1,
          }}
          className="whitespace-pre"
        >
          <BusyLabel pending={logoutPending} busyLabel={loggingOutLabel}>
            {logoutLabel}
          </BusyLabel>
        </motion.span>
      </button>
    </div>
  );
}
