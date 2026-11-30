"use client";

import { MessageSquareText, PhoneCall } from "lucide-react";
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
  const icons = [PhoneCall, MessageSquareText];

  return (
    <div className="tc-hero-switch" data-touched={touched ? "" : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-1">
        <div
          role="tablist"
          aria-label={label}
          className="tc-seg relative inline-grid grid-cols-2 rounded-full border border-[rgb(var(--ink-rgb)/0.14)] bg-surface/90 p-1 shadow-[0_8px_20px_-16px_rgb(var(--ink-rgb)/0.5)] backdrop-blur-sm"
          data-active={active}
        >
          <span aria-hidden className="tc-seg-thumb absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-navy shadow-[0_6px_14px_-8px_rgb(var(--ink-rgb)/0.7)]" />
          {tabs.map((tab, i) => {
            const Icon = icons[i]!;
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
                className="tc-seg-option relative z-10 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange sm:px-3.5"
              >
                <Icon aria-hidden className="h-3.5 w-3.5" strokeWidth={2.3} />
                {tab}
              </button>
            );
          })}
        </div>
        <span className="text-[12.5px] text-secondary">{notes[active]}</span>
      </div>
      <div
        id={`${base}-panel`}
        role="tabpanel"
        aria-labelledby={`${base}-tab-${active}`}
        key={active}
        className="tc-seg-panel mt-3"
      >
        {active === 0 ? call : sms}
      </div>
    </div>
  );
}
