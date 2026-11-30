"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";

/** Each language is named in itself, whatever the page's language is. */
const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "fr", name: "Français" },
] as const;

/**
 * A compact language dropdown: a plain disclosure button and two buttons under
 * it, so it works with Tab, Enter and Escape without menu-role key handling
 * (the arrow keys also move between the two choices).
 */
export function LocaleSwitcher({
  inverted = false,
  placement = "bottom",
}: {
  inverted?: boolean;
  /** "top" opens upward, for a switcher near the bottom of the screen. */
  placement?: "bottom" | "top";
}) {
  const t = useTranslations("nav");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function switchTo(nextLocale: string) {
    setOpen(false);
    trigger.current?.focus();
    if (nextLocale === locale) return;
    // Pass locale only via the options object. Including `locale` from
    // useParams() in the href object can produce a soft-nav to `/en`, which
    // next-intl then redirects away under localePrefix: "as-needed" and
    // breaks the RSC payload fetch.
    router.replace(
      pathname as Exclude<typeof pathname, `${string}[${string}`>,
      { locale: nextLocale },
    );
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === "Escape") {
      // Inside the mobile menu, the first Escape closes only this list.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const choices = [...(list.current?.querySelectorAll("button") ?? [])];
    const from = choices.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    const next = from < 0 ? 0 : (from + step + choices.length) % choices.length;
    choices[next]?.focus();
  }

  const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange/60";

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        // relatedTarget is null when a browser does not focus clicked buttons
        // (Safari); the outside-click listener covers that case.
        const next = event.relatedTarget as Node | null;
        if (next && !event.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        data-locale-trigger
        // WCAG 2.5.3 (label in name): the name starts with the visible "EN" / "FR".
        aria-label={`${locale.toUpperCase()}, ${t("changeLanguage")}`}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen((value) => !value)}
        className={`flex h-10 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-[13px] font-semibold tracking-[0.02em] transition-colors ${
          inverted
            ? "text-white/80 hover:bg-white/10 hover:text-white"
            : "text-secondary hover:bg-[rgb(var(--ink-rgb)/0.05)] hover:text-heading"
        } ${focusRing}`}
      >
        {locale.toUpperCase()}
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
          className={`opacity-60 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          <path d="m2 3.75 3 3 3-3" />
        </svg>
      </button>

      {open ? (
        <ul
          ref={list}
          id={listId}
          aria-label={t("language")}
          className={`absolute z-10 min-w-[140px] rounded-[10px] border border-[rgb(var(--ink-rgb)/0.1)] bg-surface p-1 shadow-card ${
            placement === "top"
              ? "bottom-[calc(100%+6px)] left-0"
              : "right-0 top-[calc(100%+6px)]"
          }`}
        >
          {LANGUAGES.map(({ code, name }) => {
            const active = locale === code;
            return (
              <li key={code}>
                <button
                  type="button"
                  lang={code}
                  data-locale-option={code}
                  aria-current={active ? "true" : undefined}
                  onClick={() => switchTo(code)}
                  className={`flex h-9 w-full items-center justify-between gap-4 rounded-[6px] px-2.5 text-left text-[13.5px] font-medium transition-colors hover:bg-[rgb(var(--ink-rgb)/0.05)] ${
                    active ? "text-heading" : "text-muted hover:text-heading"
                  } ${focusRing}`}
                >
                  {name}
                  {active ? (
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 14 14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      focusable="false"
                      className="text-ember-text"
                    >
                      <path d="m2.5 7.25 3 3 6-6.5" />
                    </svg>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
