"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { stopDemoSound } from "./audio-bus";
import { CallDemoPlayer } from "./CallDemoPlayer";
import type { CallDemoData, CallUi } from "./copy";

export type HeroCallOption = {
  id: string;
  label: string;
  /** Set for a call that shows a Professional feature: the words of its plan note. */
  badge?: string;
  data: CallDemoData;
};

/**
 * The hero's call, with a choice of which call to watch when there is more
 * than one (`heroScenarios`). Each choice is a toggle button laid out like an
 * entry in a call log: what kind of call it is, what the customer called
 * about (from the scenario itself), and the plan it needs when that is
 * Professional. Changing it stops the sound and mounts a fresh player, so no
 * two calls ever play or speak at once. With a single call there is nothing
 * to choose and only the phone renders.
 *
 * Below xl the choices sit above the phone, two across; from xl they stand in
 * a column beside it, so the phone keeps its full height on a laptop screen.
 */
export function HeroCallChooser({
  label,
  options,
  ui,
}: {
  label: string;
  options: HeroCallOption[];
  ui: CallUi;
}) {
  const [active, setActive] = useState(0);
  const labelId = useId();
  const chosen = options[active] ?? options[0];
  if (!chosen) return null;
  const select = (i: number) => {
    if (i === active) return;
    stopDemoSound();
    setActive(i);
  };
  const choosing = options.length > 1;

  return (
    <div
      className={cn(
        choosing &&
          "xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,188px)] xl:items-start xl:gap-6",
      )}
    >
      {choosing ? (
        <div
          role="group"
          aria-labelledby={labelId}
          className="mb-5 xl:order-2 xl:mb-0 xl:pt-10"
        >
          <p
            id={labelId}
            className="m-0 mb-2.5 font-mono text-[11px] tracking-[0.08em] text-secondary uppercase"
          >
            {label}
          </p>
          <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-1 xl:gap-3">
            {options.map((option, i) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={i === active}
                onClick={() => select(i)}
                className="tc-call-option flex min-h-11 flex-col items-start gap-1 rounded-[12px] border px-3.5 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
              >
                <span className="flex items-center gap-2 text-[14px] leading-tight font-semibold text-heading">
                  {/* Marks the call on the phone right now. */}
                  <span
                    aria-hidden
                    className="tc-call-option-dot h-1.5 w-1.5 shrink-0 rounded-full"
                  />
                  {option.label}
                </span>
                <span className="text-[12.5px] leading-snug text-secondary">
                  {option.data.scenario.service}
                </span>
                {option.badge ? (
                  <span className="mt-auto pt-1.5 text-[12px] leading-tight font-semibold text-ember-text">
                    {option.badge}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="min-w-0 xl:order-1">
        <CallDemoPlayer key={chosen.id} data={chosen.data} ui={ui} />
      </div>
    </div>
  );
}
