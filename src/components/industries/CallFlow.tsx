"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { OutcomeBadge } from "@/components/industries/OutcomeBadge";
import type { OutcomeKind } from "@/content/industries/types";
import styles from "./call-flow.module.css";

export type CallFlowOutcome = {
  kind: OutcomeKind;
  kindLabel: string;
  title: string;
  body: string;
  caller: string;
  receptionist: string;
};

export type CallFlowLabels = {
  badge: string;
  hint: string;
  controls: string;
  outcomes: string;
  incoming: string;
  ringing: string;
  answered: string;
  listening: string;
  speaking: string;
  done: string;
  caller: string;
  receptionist: string;
  play: string;
  pause: string;
  replay: string;
};

/** One call, in order: it rings, the caller talks, TradeCatch answers, the line reaches its outcome. */
const RING = 0;
const CALLER = 1;
const RECEPTIONIST = 2;
const ROUTE = 3;
const LANDED = 4;

/** Waveform bars: a fixed, speech-like outline (no randomness, so server and client agree). */
const BARS = [
  0.3, 0.5, 0.36, 0.7, 0.52, 0.9, 0.6, 0.42, 0.78, 1, 0.66, 0.48, 0.84, 0.58, 0.34, 0.62, 0.92, 0.7, 0.46, 0.8,
  0.54, 0.96, 0.64, 0.4, 0.74, 0.5, 0.86, 0.56, 0.32, 0.6, 0.44, 0.28,
];

/** From the middle of the stage to the middle of each third. */
const FAN = [
  "M0 150 C56 150 44 50 100 50",
  "M0 150 L100 150",
  "M0 150 C56 150 44 250 100 250",
];

/** Reading time, within reason. */
function readingTime(text: string) {
  return Math.min(3600, 1100 + text.length * 30);
}

function stepDuration(step: number, outcome: CallFlowOutcome, first: boolean) {
  switch (step) {
    case RING:
      return first ? 2100 : 1400;
    case CALLER:
      return readingTime(outcome.caller);
    case RECEPTIONIST:
      return readingTime(outcome.receptionist);
    case ROUTE:
      return 850;
    default:
      return 2400;
  }
}

function PhoneGlyph({ size }: { size: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      <path d="M21 16.4v2.7a1.9 1.9 0 0 1-2 1.9A17.6 17.6 0 0 1 3 5a1.9 1.9 0 0 1 1.900-2h2.700c.9 0 1.700.7 1.800 1.600l.5 2.400c.100.6-.100 1.200-.6 1.600L8 9.900a14 14 0 0 0 6.100 6.100l1.300-1.300c.4-.5 1-.7 1.600-.6l2.400.5c.9.100 1.600.9 1.600 1.800z" />
    </svg>
  );
}

/**
 * "One call, three possible outcomes": a phone rings, TradeCatch answers, and
 * the line runs to the outcome that call leads to. It plays the three calls
 * once, in turn, the first time it scrolls into view, then rests. Choosing an
 * outcome plays its call only. Pause and replay are always there.
 *
 * The server renders the finished state, which is also what people without
 * JavaScript or with reduced motion see (choosing an outcome still shows its
 * conversation). All three conversations share one grid cell and the stage
 * never changes height, so nothing on the page moves while it plays. Timers
 * and looping CSS stop off screen. Only transform, opacity and clip-path move.
 */
export function CallFlow({
  labelledBy,
  inbound,
  middle,
  outcomes,
  labels,
}: {
  labelledBy: string;
  inbound: string;
  middle: string;
  outcomes: CallFlowOutcome[];
  labels: CallFlowLabels;
}) {
  const [active, setActive] = useState(0);
  const [step, setStep] = useState(LANDED);
  const [playing, setPlaying] = useState(false);
  /** True while the three calls play in turn; false for a single chosen call. */
  const [tour, setTour] = useState(true);
  const [inView, setInView] = useState(false);
  const [motion, setMotion] = useState(false);
  /** Said aloud only after a person chooses an outcome, never during autoplay. */
  const [announcement, setAnnouncement] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const node = root.current;
    if (!node || !("IntersectionObserver" in window)) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = Boolean(entry?.isIntersecting);
        setInView(visible);
        if (!visible || started.current || reduced.matches) return;
        started.current = true;
        setMotion(true);
        setStep(RING);
        setPlaying(true);
      },
      // A fixed share of the screen rather than of the component, which is
      // taller than a phone screen.
      { rootMargin: "-30% 0px -30% 0px" },
    );
    observer.observe(node);

    function onPreference() {
      if (!reduced.matches) return;
      setMotion(false);
      setPlaying(false);
      setStep(LANDED);
    }
    reduced.addEventListener("change", onPreference);
    return () => {
      observer.disconnect();
      reduced.removeEventListener("change", onPreference);
    };
  }, []);

  useEffect(() => {
    if (!playing || !inView) return;
    const timer = window.setTimeout(
      () => {
        if (step < LANDED) setStep(step + 1);
        else if (tour && active < outcomes.length - 1) {
          setActive(active + 1);
          setStep(RING);
        } else setPlaying(false);
      },
      stepDuration(step, outcomes[active]!, active === 0),
    );
    return () => window.clearTimeout(timer);
  }, [playing, inView, step, active, tour, outcomes]);

  function choose(index: number) {
    const outcome = outcomes[index]!;
    started.current = true;
    setActive(index);
    setTour(false);
    setAnnouncement(
      `${labels.caller}: ${outcome.caller} ${labels.receptionist}: ${outcome.receptionist}`,
    );
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setMotion(!still);
    setStep(still ? LANDED : CALLER);
    setPlaying(!still);
  }

  function replay() {
    started.current = true;
    setAnnouncement("");
    setTour(true);
    setActive(0);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setMotion(!still);
    setStep(still ? LANDED : RING);
    setPlaying(!still);
  }

  const finished = !playing && step === LANDED;
  const status =
    step === RING
      ? labels.ringing
      : step === CALLER
        ? labels.listening
        : step === RECEPTIONIST
          ? labels.speaking
          : labels.done;

  return (
    <div
      ref={root}
      role="group"
      aria-labelledby={labelledBy}
      className={styles.flow}
      data-step={step}
      data-motion={motion ? "" : undefined}
      data-running={playing && inView ? "" : undefined}
    >
      <div className={styles.bar}>
        <p className={styles.badge}>
          <span aria-hidden="true" className={styles.badgeDot} />
          {labels.badge}
        </p>
        <p className={styles.hint}>{labels.hint}</p>
        <div role="group" aria-label={labels.controls} className={styles.controls}>
          {finished ? null : (
            <button type="button" className={styles.control} onClick={() => setPlaying((p) => !p)}>
              <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true" focusable="false">
                {playing ? <path d="M4 3h3v10H4zM9 3h3v10H9z" /> : <path d="M4.5 2.8v10.4L13 8z" />}
              </svg>
              {playing ? labels.pause : labels.play}
            </button>
          )}
          <button type="button" className={styles.control} onClick={replay}>
            <svg
              viewBox="0 0 16 16"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M2.8 8a5.2 5.2 0 1 0 1.6-3.7M2.6 2.6v2.8h2.8" />
            </svg>
            {labels.replay}
          </button>
        </div>
      </div>

      <div className={styles.stage}>
        {/* The phone */}
        <div className={styles.phone}>
          <span aria-hidden="true" className={styles.handset}>
            <span className={styles.ring} />
            <span className={styles.ring} />
            <span className={styles.ring} />
            <span className={styles.handsetIcon}>
              <PhoneGlyph size={26} />
            </span>
          </span>
          <span className={styles.phoneText}>
            <span className={styles.kicker}>{labels.incoming}</span>
            <span className={styles.phoneTitle}>{inbound}</span>
          </span>
        </div>

        <div aria-hidden="true" className={styles.wire} data-dir={step === RECEPTIONIST ? "back" : "out"}>
          <span className={styles.pulse} />
          <span className={styles.pulse} />
          <span className={styles.pulse} />
        </div>

        {/* TradeCatch on the line */}
        <div className={styles.console}>
          <div className={styles.consoleHead}>
            <span className={styles.consoleName}>TradeCatch</span>
            <span className={styles.status} aria-hidden="true">
              <span className={styles.statusDot} />
              {status}
            </span>
          </div>
          <div
            aria-hidden="true"
            className={styles.wave}
            data-voice={step === CALLER ? "caller" : step === RECEPTIONIST ? "receptionist" : "idle"}
          >
            {BARS.map((height, i) => (
              <span
                key={i}
                style={
                  {
                    "--h": height,
                    animationDuration: `${620 + ((i * 97) % 380)}ms`,
                    animationDelay: `${-((i * 131) % 700)}ms`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
          <div className={styles.talk}>
            {step === RING ? (
              <div aria-hidden="true" className={styles.pickup}>
                <span className={styles.pickupIcon}>
                  <PhoneGlyph size={22} />
                </span>
                {labels.answered}
              </div>
            ) : null}
            {outcomes.map((outcome, i) => (
              <div key={outcome.title} className={styles.exchange} data-shown={i === active ? "" : undefined}>
                <p className={styles.line} data-speaker="caller" data-on={i === active && step >= CALLER ? "" : undefined}>
                  <span className={styles.speaker}>{labels.caller}</span>
                  {outcome.caller}
                </p>
                <p
                  className={styles.line}
                  data-speaker="receptionist"
                  data-on={i === active && step >= RECEPTIONIST ? "" : undefined}
                >
                  <span className={styles.speaker}>{labels.receptionist}</span>
                  {outcome.receptionist}
                </p>
              </div>
            ))}
          </div>
          <p className={styles.middle}>{middle}</p>
        </div>

        {/* The line to each outcome */}
        <div aria-hidden="true" className={styles.fan}>
          <svg viewBox="0 0 100 300" preserveAspectRatio="none" focusable="false">
            {FAN.slice(0, outcomes.length).map((d) => (
              <path key={d} d={d} className={styles.fanBase} />
            ))}
            {FAN.slice(0, outcomes.length).map((d, i) => (
              <path
                key={`lit-${d}`}
                d={d}
                className={styles.fanLit}
                data-lit={i === active && step >= ROUTE ? "" : undefined}
              />
            ))}
          </svg>
          <span className={styles.drop} data-lit={step >= ROUTE ? "" : undefined} />
        </div>

        <ul aria-label={labels.outcomes} className={styles.outcomes}>
          {outcomes.map((outcome, i) => (
            <li key={outcome.title}>
              <button
                type="button"
                aria-pressed={i === active}
                onClick={() => choose(i)}
                className={styles.outcome}
                data-landed={i === active && step === LANDED ? "" : undefined}
              >
                <OutcomeBadge kind={outcome.kind} label={outcome.kindLabel} dark />
                <span className={styles.outcomeTitle}>{outcome.title}</span>
                <span className={styles.outcomeBody}>{outcome.body}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
