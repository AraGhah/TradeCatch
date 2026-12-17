"use client";

import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import type { SolutionsMenuItem } from "@/content/industries/menu";

/** Built on the server (see the locale layout), so no page content ships with the header. */
export type SolutionsNav = {
  groups: { id: string; title: string; items: (Omit<SolutionsMenuItem, "icon"> & { icon: ReactNode })[] }[];
  labels: {
    trigger: string;
    toggle: string;
    exploreAll: string;
    roiTitle: string;
    roiBody: string;
    roiCta: string;
  };
};

/** How long the closing transition of .tc-mega lasts (globals.css). */
const CLOSE_MS = 180;

const ITEM_FOCUS =
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange";
const ICON_TILE =
  "tc-mega-icon grid shrink-0 place-items-center rounded-[var(--radius-sm)] bg-orange/12 text-orange";

function ArrowIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

function Chevron({ open, size = 12, className = "" }: { open: boolean; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 transition-[rotate] duration-300 ease-(--ease-out) ${open ? "rotate-180" : ""} ${className}`}
    >
      <path d="M2.500 4.500 6 8l3.500-3.500" />
    </svg>
  );
}

/**
 * The Solutions item of the desktop header: a link to the industries directory
 * (so it works without JavaScript and on touch), plus a button that opens the
 * panel. A mouse opens it on hover. Escape closes it and returns focus to the
 * button; tabbing out or following a link closes it too. These are plain links
 * in a disclosure, not an ARIA menu.
 *
 * The panel stays mounted (and inert) for the length of its closing
 * transition; coming back during that time reverses it from where it is.
 */
export function SolutionsMenu({ nav, linkClassName }: { nav: SolutionsNav; linkClassName: string }) {
  const { groups, labels } = nav;
  const pathname = usePathname();
  const [phase, setPhase] = useState<"closed" | "open" | "closing">("closed");
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const id = useId();
  const open = phase === "open";
  const active = pathname === "/industries" || pathname.startsWith("/industries/");

  const close = () => setPhase((now) => (now === "open" ? "closing" : now));

  useEffect(() => {
    if (phase !== "closing") return;
    const timer = window.setTimeout(() => setPhase("closed"), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      const inside = root.current?.contains(document.activeElement);
      if (inside) button.current?.focus();
      close();
    }
    function onPointerDown(event: globalThis.PointerEvent) {
      if (!root.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  function onPointerEnter(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    window.clearTimeout(hoverTimer.current);
    setPhase("open");
  }
  function onPointerLeave(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    // A short grace period: cutting the corner to the panel must not close it.
    hoverTimer.current = window.setTimeout(close, 180);
  }

  return (
    <div
      ref={root}
      className="relative flex items-stretch"
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) close();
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
        aria-controls={open ? id : undefined}
        onClick={() => (open ? close() : setPhase("open"))}
        className="my-auto mr-1.5 grid h-8 w-6 place-items-center rounded-[var(--radius-sm)] text-secondary hover:text-heading focus-visible:outline-2 focus-visible:outline-orange"
      >
        <Chevron open={open} />
      </button>

      {phase === "closed" ? null : (
        <div
          id={id}
          inert={!open}
          className="absolute top-full -left-[160px] z-10 pt-2 min-[1280px]:-left-[220px]"
        >
          <div
            data-closing={open ? undefined : ""}
            className="tc-mega max-h-[calc(100dvh-var(--header-h)-24px)] w-[min(800px,calc(100vw-48px))] overflow-y-auto overscroll-contain rounded-[var(--radius-xl)] border border-white/10 bg-navy text-white shadow-[0_36px_72px_-28px_rgb(var(--ink-rgb)/0.65)]"
          >
            <div className="grid grid-cols-2 gap-x-4 p-5 pb-4">
              {groups.map((group, column) => (
                <div key={group.id} className="min-w-0">
                  <p id={`${id}-${group.id}`} className="m-0 px-3 pt-1 pb-2.5 text-[13px] font-semibold text-white/70">
                    {group.title}
                  </p>
                  <ul aria-labelledby={`${id}-${group.id}`} className="m-0 grid list-none gap-0.5 p-0">
                    {group.items.map((item, i) => (
                      <li key={item.id} className="tc-mega-item" style={{ animationDelay: `${50 + (i + column) * 32}ms` }}>
                        <Link
                          href={{ pathname: "/industries/[slug]", params: { slug: item.slug } }}
                          onClick={close}
                          aria-current={pathname === `/industries/${item.slug}` ? "page" : undefined}
                          className={`tc-mega-link flex items-center gap-3.5 rounded-[var(--radius-md)] px-3 py-2 ${ITEM_FOCUS}`}
                        >
                          <span className={`${ICON_TILE} h-10 w-10`}>{item.icon}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-heading text-[16px] font-bold leading-[1.2] tracking-[-0.015em] text-white">
                              {item.title}
                            </span>
                            <span className="mt-0.5 block text-[13.5px] leading-[1.35] text-white/70">{item.line}</span>
                          </span>
                          <ArrowIcon className="tc-mega-arrow text-orange" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div
              className="tc-mega-item flex items-center justify-between gap-6 border-t border-white/10 px-8 py-5"
              style={{ animationDelay: "280ms" }}
            >
              <div className="min-w-0">
                <p className="m-0 font-heading text-[16px] font-bold leading-[1.25] tracking-[-0.015em] text-white">
                  {labels.roiTitle}
                </p>
                <p className="mt-1 mb-0 text-[13.5px] leading-[1.4] text-white/70">{labels.roiBody}</p>
              </div>
              <Link
                href="/roi-calculator"
                onClick={close}
                className="tc-mega-cta inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-orange px-5 text-[14.5px] font-bold text-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
              >
                {labels.roiCta}
                <ArrowIcon />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** One category of the phone drawer: a row that unfolds into its industries. */
function MobileGroup({
  group,
  onNavigate,
  focusRing,
}: {
  group: SolutionsNav["groups"][number];
  onNavigate: () => void;
  focusRing: string;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="border-b border-white/[0.09]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className={`flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left font-heading text-[22px] leading-[1.15] font-bold tracking-[-0.03em] text-white ${focusRing}`}
      >
        {group.title}
        <Chevron open={open} size={18} className="mr-1.5 text-orange" />
      </button>
      <div
        id={panelId}
        inert={!open}
        data-open={open ? "" : undefined}
        className="tc-mega-fold grid"
      >
        <ul className="m-0 min-h-0 list-none overflow-hidden p-0">
          {group.items.map((item, i) => (
            <li key={item.id} className="tc-mega-fold-item last:pb-3" style={{ transitionDelay: open ? `${60 + i * 35}ms` : "0ms" }}>
              <Link
                href={{ pathname: "/industries/[slug]", params: { slug: item.slug } }}
                onClick={onNavigate}
                // Inset: the fold clips whatever is drawn outside the row.
                className={`flex min-h-14 items-center gap-3.5 rounded-[var(--radius-sm)] py-1.5 ${ITEM_FOCUS}`}
              >
                <span className={`${ICON_TILE} h-10 w-10`}>{item.icon}</span>
                <span className="min-w-0">
                  <span className="block text-[17px] font-semibold leading-[1.25] text-white">{item.title}</span>
                  <span className="mt-0.5 block text-[14px] leading-[1.35] text-white/70">{item.line}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The same menu in the phone drawer: expandable categories, then the calculator. */
export function MobileSolutions({
  nav,
  onNavigate,
  focusRing,
}: {
  nav: SolutionsNav;
  onNavigate: () => void;
  focusRing: string;
}) {
  const { groups, labels } = nav;
  return (
    <div className="animate-tc-in">
      <div className="flex items-center justify-between gap-4 border-b border-white/[0.09] pb-1">
        <p className="m-0 text-[14px] font-semibold text-white/70">{labels.trigger}</p>
        <Link
          href="/industries"
          onClick={onNavigate}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-sm text-[14px] font-semibold text-orange ${focusRing}`}
        >
          {labels.exploreAll}
          <ArrowIcon />
        </Link>
      </div>
      {groups.map((group) => (
        <MobileGroup key={group.id} group={group} onNavigate={onNavigate} focusRing={focusRing} />
      ))}
      <Link
        href="/roi-calculator"
        onClick={onNavigate}
        className={`my-4 flex items-center justify-between gap-4 rounded-[var(--radius-md)] bg-white/[0.06] p-4 ${focusRing}`}
      >
        <span className="min-w-0">
          <span className="block text-[14px] leading-[1.4] text-white/70">{labels.roiTitle}</span>
          <span className="mt-1 block text-[17px] font-semibold leading-[1.25] text-orange">{labels.roiCta}</span>
        </span>
        <ArrowIcon className="text-orange" />
      </Link>
    </div>
  );
}
