"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";

export type FeatureTabItem = {
  id: string;
  label: string;
  title: string;
  body: string;
  points: string[];
};

/**
 * WAI-ARIA tabs: arrow keys move between tabs (and select them), Home/End
 * jump to the ends, Tab moves into the panel. Without JavaScript the first
 * panel shows and the others stay in the HTML (hidden), so their text is
 * still in the page for search engines.
 */
export function FeatureTabs({ label, items }: { label: string; items: FeatureTabItem[] }) {
  const [active, setActive] = useState(0);
  const base = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  function select(index: number) {
    const next = (index + items.length) % items.length;
    setActive(next);
    tabs.current[next]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const keys: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: items.length - 1,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    select(keys[event.key]!);
  }

  return (
    <div className="grid gap-[clamp(20px,3vw,40px)] lg:grid-cols-[minmax(0,0.38fr)_minmax(0,0.62fr)]">
      <div
        role="tablist"
        aria-label={label}
        className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0"
      >
        {items.map((item, i) => {
          const selected = i === active;
          return (
            <button
              key={item.id}
              ref={(node) => {
                tabs.current[i] = node;
              }}
              id={`${base}-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${base}-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`group relative flex min-h-12 shrink-0 items-center gap-3 rounded-[var(--radius-md)] px-4 py-3 text-left text-[15px] font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange lg:w-full ${
                selected
                  ? "bg-navy text-white"
                  : "text-secondary hover:bg-[rgb(var(--ink-rgb)/0.05)] hover:text-heading"
              }`}
            >
              <span
                aria-hidden="true"
                className={`font-mono text-[11px] tabular-nums ${selected ? "text-orange-dark" : "text-muted"}`}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="whitespace-nowrap lg:whitespace-normal">{item.label}</span>
            </button>
          );
        })}
      </div>

      {items.map((item, i) => (
        <div
          key={item.id}
          id={`${base}-panel-${item.id}`}
          role="tabpanel"
          aria-labelledby={`${base}-tab-${item.id}`}
          tabIndex={0}
          hidden={i !== active}
          className="tc-tab-panel min-w-0 rounded-[var(--radius-lg)] border border-[rgb(var(--ink-rgb)/0.1)] bg-surface p-[clamp(20px,3vw,36px)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
        >
          <h3 className="m-0 font-heading text-[clamp(21px,2.2vw,28px)] font-bold leading-[1.15] tracking-[-0.03em] text-heading">
            {item.title}
          </h3>
          <p className="mt-3 mb-0 max-w-[58ch] text-[16px] leading-[1.6] text-muted">{item.body}</p>
          <ul className="mt-6 mb-0 grid list-none gap-3 p-0">
            {item.points.map((point) => (
              <li key={point} className="flex gap-3 text-[15px] leading-[1.5] text-text">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                  className="mt-0.5 shrink-0 text-signal-text"
                >
                  <path d="m3 8.5 3.2 3L13 4.5" />
                </svg>
                {point}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
