"use client";

import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { stopDemoSound } from "@/components/call-demo/audio-bus";

/**
 * Several ways to see the product in one section (the story video, a
 * simulated call, a simulated text conversation). Follows the ARIA tabs
 * pattern: arrow keys, Home and End move between tabs. The `initial` panel is
 * rendered on the server; the others are built only once first opened, so
 * the page HTML carries just that one, and without script the tab row is
 * hidden and that panel is all there is. Switching tabs stops any call
 * demonstration that has its sound on.
 */
export function DemoTabs({
  label,
  tabs,
  panels,
  initial = 0,
}: {
  label: string;
  tabs: string[];
  panels: ReactNode[];
  initial?: number;
}) {
  const [active, setActive] = useState(initial);
  const [opened, setOpened] = useState<Set<number>>(() => new Set([initial]));
  // Panels fade in only after the visitor switches, never on page load.
  const [touched, setTouched] = useState(false);
  const select = (i: number) => {
    if (i !== active) stopDemoSound();
    setTouched(true);
    setActive(i);
    setOpened((prev) => (prev.has(i) ? prev : new Set(prev).add(i)));
  };
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const keys: Record<string, number> = {
      ArrowRight: (active + 1) % tabs.length,
      ArrowLeft: (active - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const next = keys[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
    refs.current[next]?.focus();
  };

  return (
    <div className="tc-tabs" data-touched={touched ? "" : undefined}>
      <div
        role="tablist"
        aria-label={label}
        className="tc-tabs-list relative mb-[clamp(18px,2.4vw,28px)] inline-flex max-w-full flex-wrap rounded-[22px] border border-[rgb(var(--ink-rgb)/0.14)] bg-surface p-1"
      >
        {tabs.map((tab, i) => (
          <button
            key={tab}
            ref={(node) => {
              refs.current[i] = node;
            }}
            id={`${base}-tab-${i}`}
            role="tab"
            type="button"
            aria-selected={active === i}
            aria-controls={`${base}-panel-${i}`}
            tabIndex={active === i ? 0 : -1}
            onClick={() => select(i)}
            onKeyDown={onKeyDown}
            className="tc-tab min-h-10 rounded-full px-4 text-[14px] font-semibold text-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
          >
            {tab}
          </button>
        ))}
      </div>
      {panels.map((panel, i) => (
        <div
          key={i}
          id={`${base}-panel-${i}`}
          role="tabpanel"
          aria-labelledby={`${base}-tab-${i}`}
          hidden={active !== i}
          className="tc-tab-panel"
        >
          {opened.has(i) ? panel : null}
        </div>
      ))}
    </div>
  );
}
