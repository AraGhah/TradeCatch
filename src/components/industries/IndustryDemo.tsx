"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { OutcomeKind } from "@/content/industries/types";
import { OutcomeBadge } from "@/components/industries/OutcomeBadge";

export type IndustryDemoProps = {
  setup: string;
  lines: { speaker: "caller" | "receptionist"; text: string }[];
  fields: { label: string; value: string }[];
  outcome: { kind: OutcomeKind; kindLabel: string; title: string; body: string };
  labels: {
    badge: string;
    call: string;
    fields: string;
    outcome: string;
    controls: string;
    play: string;
    pause: string;
    replay: string;
    next: string;
    previous: string;
    /** "Step {current} of {total}" already split around the numbers by the server. */
    stepBefore: string;
    stepMiddle: string;
    stepAfter: string;
    caller: string;
    receptionist: string;
  };
};

/** When field `index` of `count` appears, given `lineCount` transcript steps. */
function fieldStep(index: number, count: number, lineCount: number) {
  return Math.min(lineCount, Math.ceil(((index + 1) * lineCount) / count));
}

/** Longer lines stay on screen longer, within reason. */
function dwell(text: string | undefined) {
  return Math.min(3200, 1100 + (text?.length ?? 0) * 22);
}

/**
 * One industry's fictional call, step by step: the transcript on the left,
 * the request filling in on the right, the outcome last.
 *
 * Without JavaScript, or with reduced motion, every step is shown at once
 * (the server renders the finished state). Otherwise it rewinds once it is
 * hydrated and plays once, the first time it scrolls into view. Lines that are
 * not reached yet keep their space (invisible, hidden from assistive tech), so
 * nothing below moves while it plays. Play/pause, replay and step buttons are
 * native buttons; the step counter is announced politely.
 */
export function IndustryDemo({ setup, lines, fields, outcome, labels }: IndustryDemoProps) {
  const total = lines.length + 1;
  const [step, setStep] = useState(total);
  const [playing, setPlaying] = useState(false);
  const [animated, setAnimated] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) return;
    /* eslint-disable react-hooks/set-state-in-effect -- rewind the server-rendered final state once, on the client */
    setAnimated(true);
    setStep(0);
    /* eslint-enable react-hooks/set-state-in-effect */
    const node = root.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (started.current || !entries.some((e) => e.isIntersecting)) return;
        started.current = true;
        setStep(1);
        setPlaying(true);
        observer.disconnect();
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (step >= total) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the run ends on its last step
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStep((s) => Math.min(total, s + 1)), dwell(lines[step - 1]?.text));
    return () => window.clearTimeout(timer);
  }, [playing, step, total, lines]);

  const togglePlay = useCallback(() => {
    started.current = true;
    if (step >= total) {
      setStep(1);
      setPlaying(true);
      return;
    }
    if (step === 0) setStep(1);
    setPlaying((p) => !p);
  }, [step, total]);

  const go = useCallback(
    (delta: number) => {
      started.current = true;
      setPlaying(false);
      setStep((s) => Math.max(1, Math.min(total, s + delta)));
    },
    [total],
  );

  const shownStep = Math.max(step, animated ? 0 : total);
  const atEnd = shownStep >= total;
  const reveal = (visible: boolean) =>
    `transition-[opacity,translate] duration-500 ease-(--ease-out) motion-reduce:transition-none ${
      visible ? "opacity-100 translate-y-0" : "invisible opacity-0 translate-y-2"
    }`;

  return (
    <div
      ref={root}
      className="overflow-hidden rounded-[var(--radius-xl)] border border-[rgb(var(--ink-rgb)/0.12)] bg-surface shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgb(var(--ink-rgb)/0.1)] bg-paper-hover px-[clamp(16px,2.4vw,28px)] py-3.5">
        <p className="m-0 text-[13px] leading-snug text-muted">{labels.badge}</p>
        <div role="group" aria-label={labels.controls} className="flex items-center gap-1.5">
          <DemoButton label={labels.previous} onClick={() => go(-1)} disabled={shownStep <= 1}>
            <path d="M10 3.5 5.5 8l4.5 4.5" />
          </DemoButton>
          <button
            type="button"
            onClick={togglePlay}
            aria-pressed={atEnd ? undefined : playing}
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] bg-navy px-4 text-[14px] font-semibold text-white transition-colors duration-200 hover:bg-navy-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="currentColor">
              {atEnd ? (
                <path d="M8 3a5 5 0 1 1-4.6 3H2l2.5-3L7 6H5.6A3.2 3.2 0 1 0 8 4.8z" />
              ) : playing ? (
                <path d="M4 3h3v10H4zM9 3h3v10H9z" />
              ) : (
                <path d="M4.5 2.8v10.4L13 8z" />
              )}
            </svg>
            {atEnd ? labels.replay : playing ? labels.pause : labels.play}
          </button>
          <DemoButton label={labels.next} onClick={() => go(1)} disabled={atEnd}>
            <path d="m6 3.5 4.5 4.5L6 12.5" />
          </DemoButton>
          <span aria-live="polite" className="ml-1.5 font-mono text-[12px] tabular-nums text-muted">
            {labels.stepBefore}
            {Math.max(shownStep, 1)}
            {labels.stepMiddle}
            {total}
            {labels.stepAfter}
          </span>
        </div>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <div className="min-w-0 px-[clamp(16px,2.4vw,28px)] py-6">
          <p className="text-mono-label m-0 text-ember-text">{labels.call}</p>
          <p className="mt-2 mb-5 text-[14.5px] leading-[1.5] text-muted">{setup}</p>
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {lines.map((line, i) => {
              const visible = shownStep > i;
              const caller = line.speaker === "caller";
              return (
                <li
                  key={i}
                  aria-hidden={visible ? undefined : true}
                  className={`flex ${caller ? "justify-start" : "justify-end"} ${reveal(visible)}`}
                >
                  <div
                    className={`max-w-[min(100%,34rem)] rounded-[16px] px-4 py-3 ${
                      caller
                        ? "rounded-bl-[4px] bg-paper text-text"
                        : "rounded-br-[4px] bg-navy text-white"
                    }`}
                  >
                    <span
                      className={`block text-[11.5px] font-semibold tracking-[0.02em] ${
                        caller ? "text-muted" : "text-orange-dark"
                      }`}
                    >
                      {caller ? labels.caller : labels.receptionist}
                    </span>
                    <span className="mt-1 block text-[15px] leading-[1.5]">{line.text}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="flex min-w-0 flex-col gap-4 border-t border-[rgb(var(--ink-rgb)/0.1)] bg-paper/60 px-[clamp(16px,2.4vw,28px)] py-6 lg:border-t-0 lg:border-l">
          <p className="text-mono-label m-0 text-ember-text">{labels.fields}</p>
          <dl className="m-0 flex flex-col gap-0 rounded-[var(--radius-md)] border border-[rgb(var(--ink-rgb)/0.1)] bg-surface">
            {fields.map((field, i) => {
              const visible = shownStep >= fieldStep(i, fields.length, lines.length);
              return (
                <div
                  key={field.label}
                  className="grid gap-0.5 border-b border-[rgb(var(--ink-rgb)/0.08)] px-4 py-3 last:border-b-0"
                >
                  <dt className="text-[12.5px] font-medium text-muted">{field.label}</dt>
                  <dd
                    aria-hidden={visible ? undefined : true}
                    className={`m-0 min-h-[1.5em] text-[14.5px] font-semibold leading-[1.45] text-heading ${reveal(visible)}`}
                  >
                    {field.value}
                  </dd>
                </div>
              );
            })}
          </dl>

          <div
            aria-hidden={atEnd ? undefined : true}
            className={`rounded-[var(--radius-md)] bg-navy p-4 text-white ${reveal(atEnd)}`}
          >
            <p className="text-mono-label m-0 text-white/60">{labels.outcome}</p>
            <div className="mt-2.5">
              <OutcomeBadge kind={outcome.kind} label={outcome.kindLabel} dark />
            </div>
            <p className="mt-3 mb-0 font-heading text-[17px] font-bold leading-[1.25] tracking-[-0.02em]">
              {outcome.title}
            </p>
            <p className="mt-1.5 mb-0 text-[14px] leading-[1.5] text-white/72">{outcome.body}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function DemoButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[rgb(var(--ink-rgb)/0.14)] bg-surface text-heading transition-colors duration-200 hover:border-navy disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {children}
      </svg>
    </button>
  );
}
