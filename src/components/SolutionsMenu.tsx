"use client";

import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import type { SolutionsMenuIndustry } from "@/content/industries/menu";

/** Built on the server (see the locale layout), so no page content ships with the header. */
export type SolutionsNav = {
  industries: (SolutionsMenuIndustry & { icon: ReactNode })[];
  labels: {
    trigger: string;
    toggle: string;
    industriesHeading: string;
    tradesHeading: string;
    exploreAll: string;
    asideTitle: string;
    asideBody: string;
    asideCta: string;
  };
};

const ITEM_FOCUS =
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange";

function ArrowIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

/**
 * The Solutions item of the desktop header: a link to the industries directory
 * (so it works without JavaScript and on touch), plus a button that opens the
 * panel. A mouse opens it on hover. Escape closes it and returns focus to the
 * button; tabbing out or following a link closes it too. These are plain links
 * in a disclosure, not an ARIA menu.
 */
export function SolutionsMenu({ nav, linkClassName }: { nav: SolutionsNav; linkClassName: string }) {
  const { industries, labels } = nav;
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const panelId = useId();
  const active = pathname === "/industries" || pathname.startsWith("/industries/");

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      const inside = root.current?.contains(document.activeElement);
      setOpen(false);
      if (inside) button.current?.focus();
    }
    function onPointerDown(event: globalThis.PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  function onPointerEnter(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    window.clearTimeout(closeTimer.current);
    setOpen(true);
  }
  function onPointerLeave(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    // A short grace period: cutting the corner to the panel must not close it.
    closeTimer.current = window.setTimeout(() => setOpen(false), 180);
  }

  const close = () => setOpen(false);

  return (
    <div
      ref={root}
      className="relative flex items-stretch"
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false);
      }}
    >
      <Link
        href="/industries"
        onClick={close}
        aria-current={pathname === "/industries" ? "page" : undefined}
        className={`${linkClassName} !pr-0 ${active || open ? "text-heading" : "text-text hover:text-heading"}`}
      >
        <span className="relative">
          {labels.trigger}
          <span
            aria-hidden="true"
            data-nav-underline
            className={`absolute inset-x-0 -bottom-[7px] h-0.5 origin-left rounded-full transition-[scale,background-color] duration-300 ease-(--ease-out) ${
              active
                ? "scale-x-100 bg-orange"
                : open
                  ? "scale-x-100 bg-[rgb(var(--ink-rgb)/0.28)]"
                  : "scale-x-0 bg-[rgb(var(--ink-rgb)/0.28)] group-hover:scale-x-100"
            }`}
          />
        </span>
      </Link>
      <button
        ref={button}
        type="button"
        aria-label={labels.toggle}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="my-auto mr-1.5 grid h-8 w-6 place-items-center rounded-[var(--radius-sm)] text-secondary hover:text-heading focus-visible:outline-2 focus-visible:outline-orange"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
          className={`transition-[rotate] duration-300 ease-(--ease-out) ${open ? "rotate-180" : ""}`}
        >
          <path d="M2.500 4.500 6 8l3.500-3.500" />
        </svg>
      </button>

      {open ? (
        <div id={panelId} className="absolute top-full -left-[160px] min-[1280px]:-left-[220px] z-10 pt-2">
          <div className="tc-menu-panel grid w-[min(860px,calc(100vw-48px))] grid-cols-[minmax(0,1fr)_248px] overflow-hidden rounded-[var(--radius-lg)] border border-[rgb(var(--ink-rgb)/0.1)] bg-surface shadow-[0_32px_64px_-28px_rgb(var(--ink-rgb)/0.4)]">
            <div className="p-3">
              <p className="m-0 px-3 pt-2 pb-1 text-[13px] font-semibold text-secondary">{labels.industriesHeading}</p>
              <ul className="m-0 grid list-none grid-cols-2 gap-1 p-0">
                {industries.map((industry, i) => (
                  <li key={industry.id} className="tc-menu-item" style={{ animationDelay: `${40 + i * 35}ms` }}>
                    <Link
                      href={{ pathname: "/industries/[slug]", params: { slug: industry.slug } }}
                      onClick={close}
                      className={`group flex h-full gap-3.5 rounded-[var(--radius-md)] p-3 transition-colors duration-200 hover:bg-paper ${ITEM_FOCUS}`}
                    >
                      <span className="tc-menu-icon grid h-12 w-14 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-navy">
                        {industry.icon}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-heading text-[16px] font-bold leading-tight tracking-[-0.02em] text-heading">
                          {industry.title}
                        </span>
                        <span className="mt-1 block text-[13.5px] leading-[1.4] text-muted">{industry.summary}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {industries
                .filter((industry) => industry.children.length)
                .map((industry) => (
                  <div key={industry.id} className="mt-2 border-t border-[rgb(var(--ink-rgb)/0.1)] px-3 pt-3 pb-2">
                    <p className="m-0 text-[13px] font-semibold text-secondary">{labels.tradesHeading}</p>
                    <ul className="m-0 mt-1 flex list-none flex-wrap gap-x-5 p-0">
                      {industry.children.map((child) => (
                        <li key={child.id}>
                          <Link
                            href={{ pathname: "/industries/[slug]", params: { slug: industry.slug }, hash: child.anchor }}
                            onClick={close}
                            className={`inline-flex min-h-8 items-center rounded-sm text-[14px] text-text underline-offset-4 hover:text-ember-text hover:underline ${ITEM_FOCUS}`}
                          >
                            {child.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
            </div>
            <div className="flex flex-col justify-between gap-8 bg-paper p-6">
              <div>
                <p className="m-0 font-heading text-[18px] font-bold leading-[1.2] tracking-[-0.025em] text-heading">
                  {labels.asideTitle}
                </p>
                <p className="mt-2 mb-0 text-[14px] leading-[1.5] text-muted">{labels.asideBody}</p>
              </div>
              <div className="grid gap-1">
                <Link
                  href="/book-audit"
                  onClick={close}
                  className={`group flex min-h-10 items-center justify-between gap-2 rounded-sm text-[14.5px] font-semibold text-ember-text ${ITEM_FOCUS}`}
                >
                  {labels.asideCta}
                  <span className="transition-[translate] duration-200 group-hover:translate-x-0.5">
                    <ArrowIcon />
                  </span>
                </Link>
                <Link
                  href="/industries"
                  onClick={close}
                  className={`group flex min-h-10 items-center justify-between gap-2 rounded-sm text-[14.5px] font-semibold text-heading ${ITEM_FOCUS}`}
                >
                  {labels.exploreAll}
                  <span className="transition-[translate] duration-200 group-hover:translate-x-0.5">
                    <ArrowIcon />
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** The same industries in the phone drawer, folded under one row. */
export function MobileSolutions({
  nav,
  onNavigate,
  focusRing,
}: {
  nav: SolutionsNav;
  onNavigate: () => void;
  focusRing: string;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="animate-tc-in border-b border-white/[0.09]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className={`flex w-full items-center justify-between py-3.5 text-left font-heading text-[22px] font-bold tracking-[-0.03em] text-white ${focusRing}`}
      >
        {nav.labels.trigger}
        <svg
          width="18"
          height="18"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
          className={`mr-2 text-orange transition-[rotate] duration-300 ease-(--ease-out) ${open ? "rotate-180" : ""}`}
        >
          <path d="M2.500 4.500 6 8l3.500-3.500" />
        </svg>
      </button>
      {open ? (
        <ul id={panelId} className="m-0 grid list-none gap-0.5 p-0 pb-4">
          {nav.industries.map((industry, i) => (
            <li key={industry.id} className="animate-tc-in" style={{ animationDelay: `${i * 40}ms` }}>
              <Link
                href={{ pathname: "/industries/[slug]", params: { slug: industry.slug } }}
                onClick={onNavigate}
                className={`flex min-h-12 items-center gap-3.5 text-[17px] font-medium text-white/85 ${focusRing}`}
              >
                <span className="grid h-9 w-11 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-white/[0.06]">
                  {industry.icon}
                </span>
                {industry.title}
              </Link>
            </li>
          ))}
          <li>
            <Link
              href="/industries"
              onClick={onNavigate}
              className={`flex min-h-12 items-center text-[16px] font-semibold text-orange ${focusRing}`}
            >
              {nav.labels.exploreAll}
            </Link>
          </li>
        </ul>
      ) : null}
    </div>
  );
}
