"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { BrandLockup } from "@/components/BrandLockup";
import { LocaleSwitcher } from "@/components/LocaleSwitcher";
import { MobileSolutions, type SolutionsNav } from "@/components/SolutionsMenu";
import type { AccountNav } from "@/components/useAccountNav";
import { LinkPendingHint } from "@/components/ui/LinkPendingHint";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange/50 focus-visible:ring-offset-2";

export function MobileNav({
  links,
  solutions,
  account,
  ctaLabel,
  email,
  emailLabel,
}: {
  links: { href: string; label: string }[];
  solutions: SolutionsNav;
  /** The last entry: "Login" when signed out, otherwise the person's dashboard. Same destination as the header icon. */
  account: AccountNav;
  ctaLabel: string;
  /** The public support and sales address. TradeCatch has no public phone line. */
  email: string;
  emailLabel: string;
}) {
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  function close() {
    setOpen(false);
    toggleButtonRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        close();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const overlay = open ? (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[80] flex flex-col bg-navy animate-tc-in"
    >
      <div className="flex h-(--header-h) items-center justify-between px-[clamp(20px,4vw,40px)]">
        <BrandLockup inverted />
        <span id={titleId} className="sr-only">
          {t("mobileNav")}
        </span>
        <button
          ref={closeButtonRef}
          type="button"
          aria-label={t("close")}
          onClick={close}
          className={`-mr-1.5 flex h-11 w-11 items-center justify-center rounded-[10px] text-white transition-colors hover:bg-white/[0.08] ${FOCUS_RING}`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
      </div>

      <nav className="flex flex-1 flex-col overflow-y-auto px-[clamp(20px,4vw,40px)] pt-4">
        <MobileSolutions nav={solutions} onNavigate={close} focusRing={FOCUS_RING} />
        {links.map((link, i) => (
          <Link
            key={link.href}
            // @ts-expect-error - href comes from a typed union at call sites
            href={link.href}
            onClick={close}
            // The menu opens rarely, so its links earn a short staggered entrance.
            style={{ animationDelay: `${60 + i * 40}ms` }}
            className={`animate-tc-in inline-flex items-center border-b border-white/[0.09] py-3.5 font-heading text-[22px] font-bold tracking-[-0.03em] text-white ${FOCUS_RING}`}
          >
            {link.label}
            <LinkPendingHint />
          </Link>
        ))}
        <a
          href={account.href}
          data-account-state={account.state}
          aria-busy={account.busy || undefined}
          onClick={account.onActivate}
          style={{ animationDelay: `${60 + links.length * 40}ms` }}
          className={`animate-tc-in border-b border-white/[0.09] py-3.5 font-heading text-[22px] font-bold tracking-[-0.03em] text-white ${
            account.busy ? "cursor-progress opacity-60" : ""
          } ${FOCUS_RING}`}
        >
          {account.label}
        </a>
      </nav>

      <div className="px-[clamp(20px,4vw,40px)] pb-10 pt-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <LocaleSwitcher inverted placement="top" />
        </div>
        <a
          href={`mailto:${email}`}
          onClick={close}
          className={`mb-3 flex min-h-11 items-center text-[15px] text-[rgba(255,255,255,0.8)] ${FOCUS_RING}`}
        >
          {emailLabel}: {email}
        </a>
        <Link
          href="/book-audit"
          onClick={close}
          className={`flex w-full items-center justify-center gap-2.5 rounded-[var(--radius-sm)] bg-orange px-6 py-4 text-[16px] font-bold text-navy transition-colors hover:bg-orange-dark ${FOCUS_RING}`}
        >
          {ctaLabel}
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M3 8h10M9 4l4 4-4 4" />
          </svg>
          <LinkPendingHint />
        </Link>
      </div>
    </div>
  ) : null;

  return (
    <div>
      <button
        ref={toggleButtonRef}
        type="button"
        aria-label={open ? t("closeMenu") : t("menu")}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-11 w-11 flex-col items-center justify-center gap-[6px] rounded-[var(--radius-sm)] transition-colors hover:bg-[rgb(var(--ink-rgb)/0.05)] ${FOCUS_RING}`}
      >
        <span className="block h-[1.8px] w-[17px] rounded-full bg-navy" />
        <span className="block h-[1.8px] w-[17px] rounded-full bg-navy" />
      </button>

      {mounted && open ? createPortal(overlay, document.body) : null}
    </div>
  );
}
