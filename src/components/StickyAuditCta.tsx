"use client";

import { useEffect, useRef, useState } from "react";
import { CTAButton } from "@/components/CTAButton";

/**
 * Mobile-only sticky demo CTA (home and pricing, below `lg`).
 *
 * It only appears when it adds something: while one of the page's own buttons
 * (a plan's checkout button, the hero actions) or the footer is on screen, it
 * steps aside instead of covering them or repeating them. Hidden, it is inert,
 * so it never takes keyboard focus or a screen-reader stop.
 *
 * Uses --tc-cookie-offset (set by CookieConsent) so it sits above the banner,
 * and reserves body padding so the end of the page is never covered.
 */
export function StickyAuditCta({ label }: { label: string }) {
  const barRef = useRef<HTMLDivElement>(null);
  // Hidden until the first measurement: on load the hero's own buttons are
  // usually on screen, and a bar that flashes in and out reads as a glitch.
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const el = barRef.current;
    if (!el) return;

    const apply = () => {
      const height = Math.ceil(el.getBoundingClientRect().height);
      document.documentElement.style.setProperty(
        "--tc-sticky-cta-offset",
        `${height}px`,
      );
      document.body.style.paddingBottom =
        "calc(var(--tc-cookie-offset, 0px) + var(--tc-sticky-cta-offset, 0px))";
    };

    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.setProperty("--tc-sticky-cta-offset", "0px");
      document.body.style.paddingBottom =
        "calc(var(--tc-cookie-offset, 0px) + var(--tc-sticky-cta-offset, 0px))";
    };
  }, []);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar || typeof IntersectionObserver === "undefined") {
      // No observer (very old browser): always show the bar.
      setHidden(false);
      return;
    }
    const targets = [
      ...document.querySelectorAll<HTMLElement>(
        'main [data-cta-kind="button"], footer',
      ),
    ].filter((node) => !bar.contains(node));
    if (targets.length === 0) {
      setHidden(false);
      return;
    }

    const onScreen = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) onScreen.add(entry.target);
        else onScreen.delete(entry.target);
      }
      setHidden(onScreen.size > 0);
    });
    targets.forEach((node) => io.observe(node));
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={barRef}
      data-sticky-cta
      data-hidden={hidden || undefined}
      aria-hidden={hidden || undefined}
      inert={hidden}
      className={`pointer-events-none fixed inset-x-0 z-40 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-[translate,opacity] duration-300 ease-(--ease-out) motion-reduce:transition-none lg:hidden ${
        hidden ? "translate-y-full opacity-0" : "translate-y-0 opacity-100"
      }`}
      style={{ bottom: "var(--tc-cookie-offset, 0px)" }}
    >
      <div
        className={`mx-auto max-w-lg rounded-[var(--radius-md)] border border-[rgb(var(--ink-rgb)/0.12)] bg-surface/95 p-2 shadow-[0_-8px_30px_-18px_rgb(var(--ink-rgb)/0.35)] backdrop-blur-sm ${
          hidden ? "" : "pointer-events-auto"
        }`}
      >
        <CTAButton href="/book-audit" variant="ember" className="w-full">
          {label}
        </CTAButton>
      </div>
    </div>
  );
}
