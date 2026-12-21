"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { stopDemoSound } from "./audio-bus";

/**
 * The hero's choice between the two ways TradeCatch handles a customer: the
 * phone call (first, and what the server renders) and the text follow-up.
 * ARIA tabs: arrow keys, Home and End move between the two. Only the chosen
 * one is mounted, so switching stops the call and its sound at once; the SMS
 * phone is built only when first asked for. Without script the switch is
 * hidden and the call is what the page shows.
 */
export function HeroDemoSwitch({
  label,
  tabs,
  notes,
  call,
  sms,
}: {
  label: string;
  /** [phone call, SMS conversation] */
  tabs: [string, string];
  /** The honesty note beside the switch, for each view. */
  notes: [string, string];
  call: ReactNode;
  sms: ReactNode;
}) {
  const [active, setActive] = useState(0);
  const [touched, setTouched] = useState(false);
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const select = (i: number) => {
    if (i === active) return;
    stopDemoSound();
    setTouched(true);
    setActive(i);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const next = { ArrowRight: 1 - active, ArrowLeft: 1 - active, Home: 0, End: 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
    refs.current[next]?.focus();
  };

  return (
    <div className="tc-hero-switch" data-touched={touched ? "" : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[rgb(var(--ink-rgb)/0.1)] pb-4">
        <div
          role="tablist"
          aria-label={label}
          className="tc-seg relative grid w-full grid-cols-2 rounded-[11px] sm:inline-grid sm:w-auto bg-[rgb(var(--ink-rgb)/0.07)] p-[3px]"
          data-active={active}
        >
          <span aria-hidden className="tc-seg-thumb absolute inset-y-[3px] left-[3px] w-[calc(50%-3px)] rounded-[8px] bg-surface shadow-[0_1px_2px_rgb(var(--ink-rgb)/0.12),0_4px_12px_-6px_rgb(var(--ink-rgb)/0.25)]" />
          {tabs.map((tab, i) => {
            return (
              <button
                key={tab}
                ref={(node) => {
                  refs.current[i] = node;
                }}
                id={`${base}-tab-${i}`}
                role="tab"
                type="button"
                aria-selected={active === i}
                aria-controls={`${base}-panel`}
                tabIndex={active === i ? 0 : -1}
                onClick={() => select(i)}
                onKeyDown={onKeyDown}
                className="tc-seg-option relative z-10 inline-flex min-h-10 items-center justify-center rounded-[8px] px-3.5 text-[13.5px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange sm:px-4"
              >
                {tab}
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[11px] tracking-[0.06em] text-secondary uppercase">{notes[active]}</span>
      </div>
      <div
        id={`${base}-panel`}
        role="tabpanel"
        aria-labelledby={`${base}-tab-${active}`}
        key={active}
        className="tc-seg-panel pt-5 sm:pt-6"
      >
        {active === 0 ? call : sms}
      </div>
    </div>
  );
}
