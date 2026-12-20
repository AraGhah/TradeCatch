"use client";

import { Sparkles } from "lucide-react";
import { useState } from "react";
import { stopDemoSound } from "./audio-bus";
import { CallDemoPlayer } from "./CallDemoPlayer";
import type { CallDemoData, CallUi } from "./copy";

export type HeroCallOption = {
  id: string;
  label: string;
  /** Set for a call that shows a Professional feature: the words of its badge. */
  badge?: string;
  data: CallDemoData;
};

/**
 * The hero's call, with a choice of which call to watch when there is more
 * than one (`heroScenarios`). Each choice is a toggle button; changing it
 * stops the sound and mounts a fresh player, so no two calls ever play or
 * speak at once. With a single call there is nothing to choose and the phone
 * renders exactly as before.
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
  const chosen = options[active] ?? options[0];
  if (!chosen) return null;
  const select = (i: number) => {
    if (i === active) return;
    stopDemoSound();
    setActive(i);
  };

  return (
    <>
      {options.length > 1 ? (
        <div
          role="group"
          aria-label={label}
          className="mb-3 flex flex-wrap items-center justify-center gap-2"
        >
          {options.map((option, i) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={i === active}
              onClick={() => select(i)}
              className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-[rgb(var(--ink-rgb)/0.16)] bg-surface/90 px-3.5 text-[13px] font-semibold text-heading transition-colors hover:border-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange aria-pressed:border-navy aria-pressed:bg-navy aria-pressed:text-white"
            >
              {option.label}
              {option.badge ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-navy px-2 py-0.5 text-[10.5px] font-bold text-white group-aria-pressed:bg-surface group-aria-pressed:text-heading">
                  <Sparkles
                    aria-hidden
                    className="h-3 w-3 text-orange"
                    strokeWidth={2.2}
                  />
                  {option.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
      <CallDemoPlayer key={chosen.id} data={chosen.data} ui={ui} notices />
    </>
  );
}
