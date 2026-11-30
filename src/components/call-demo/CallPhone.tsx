"use client";

import {
  BatteryFull,
  CalendarCheck,
  Check,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LoaderCircle,
  Phone,
  PhoneCall,
  PhoneForwarded,
  PhoneIncoming,
  Signal,
  Siren,
  Sparkles,
  UserRound,
  Wifi,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import { fill, type CallUi, type ScenarioCopy } from "./copy";
import { PROFESSIONAL_CAPS, type Speaker, type VariantSpec } from "./scenarios";
import { clock, loudness, wordsSaid, type CallState } from "./timeline";
import type { CallPlayer } from "./use-call-player";

/** Waveform bars: a resting height each, uneven so the lane reads as a voice. */
const BARS = [
  0.45, 0.7, 0.55, 0.9, 0.6, 1, 0.75, 0.5, 0.85, 0.65, 0.95, 0.55, 0.8, 0.6, 0.9, 0.5, 0.7, 0.45,
  0.6, 0.4, 0.75, 0.55,
];
/** How far back in the recording each bar looks, ms (the newest is on the right). */
const BAR_STEP = 38;

/** The transcript list's bottom padding (pb-1.5), kept under the newest line. */
const LIST_PAD = 6;

const NOTICE =
  "tc-wf-notice absolute z-10 hidden items-center gap-2.5 rounded-[var(--radius-md)] border border-[rgb(var(--ink-rgb)/0.12)] bg-surface py-2 pr-3.5 pl-2.5 shadow-[0_18px_36px_-20px_rgb(var(--ink-rgb)/0.42)] sm:flex";

const TONE: Record<Speaker, string> = {
  agent: "bg-orange",
  caller: "bg-[#9cc7ff]",
  owner: "bg-[#4ade80]",
};
const TONE_TEXT: Record<Speaker, string> = {
  agent: "text-orange",
  caller: "text-[#9cc7ff]",
  owner: "text-[#4ade80]",
};

/**
 * A call answered by the receptionist, on a phone, from the first ring to the
 * summary on the contractor's dashboard. Everything on it comes from the
 * player's clock: who speaks, the words as they are said, the details ticked
 * off, the calendar, the transfer and the summary. The waveform follows the
 * recording's real loudness, with or without sound.
 *
 * The server renders the finished call (the summary), so the page is complete
 * without script and for anyone who prefers reduced motion. It keeps the
 * `.tc-wf` contract (data-wf-live, data-wf-hold, data-wf-phase, data-wf-beat)
 * that the hero copy and the no-script fallback in globals.css rely on.
 */
export function CallPhone({
  player,
  ui,
  scenario,
  spec,
  notices = false,
  className,
  sizeClass = "[--wf-phone:min(100%,304px)] sm:[--wf-phone:320px] lg:[--wf-phone:336px]",
  children,
}: {
  player: CallPlayer;
  ui: CallUi;
  scenario: ScenarioCopy;
  spec: VariantSpec;
  /** The floating notices beside the phone (the hero has room for them). */
  notices?: boolean;
  className?: string;
  /** Sets --wf-phone, the phone's width. */
  sizeClass?: string;
  /** The controls, under the phone. */
  children?: ReactNode;
}) {
  const { state, live, timeline: tl, reduced, attach, running } = player;
  const list = useRef<HTMLOListElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const timer = useRef<HTMLSpanElement>(null);

  // Every frame: the call timer, the words being said, both waveforms.
  useEffect(() => {
    const root = screen.current;
    if (!root) return;
    const lanes = {
      agent: [...root.querySelectorAll<HTMLElement>('[data-lane="agent"] [data-bar]')],
      caller: [...root.querySelectorAll<HTMLElement>('[data-lane="caller"] [data-bar]')],
    };
    return player.onFrame((t, s) => {
      if (timer.current) {
        const talking = s.stage !== "ring" && s.stage !== "answer";
        timer.current.textContent = clock(talking ? Math.min(t, tl.endedAt) - tl.answerAt : 0);
      }
      const current = root.querySelector<HTMLElement>("[data-rc-current]");
      if (current) {
        const index = Number(current.dataset.rcLine);
        const said = reduced ? 999 : wordsSaid(scenario.lines[index] ?? "", tl.lines[index]!, t);
        current.style.setProperty("--rc-shown", said.toFixed(2));
      }
      const animate = live && !reduced && s.stage === "talk";
      const speaking = s.speaking;
      for (const [lane, bars] of Object.entries(lanes)) {
        const active =
          lane === "caller" ? speaking === "caller" : speaking === "agent" || speaking === "owner";
        bars.forEach((bar, j) => {
          if (!animate) {
            bar.style.transform = "";
            return;
          }
          let v: number;
          if (active) {
            const level = loudness(tl, t - (BARS.length - 1 - j) * BAR_STEP);
            const wobble = 0.78 + 0.22 * Math.sin(j * 1.7 + t / 170);
            v = 0.1 + 0.9 * Math.min(1, Math.pow(level, 0.85) * wobble * (0.6 + 0.4 * BARS[j]!) * 1.25);
          } else {
            v = s.hold ? 0.07 : 0.08 + 0.05 * (1 + Math.sin(t / 430 + j * 0.9)) * 0.5;
          }
          bar.style.transform = `scaleY(${v.toFixed(3)})`;
        });
      }
    });
  }, [player, tl, scenario.lines, live, reduced]);

  // Slide the transcript so the newest line sits on the card below it. A
  // transform only: no re-render, no layout change.
  useLayoutEffect(() => {
    const node = list.current;
    if (!node) return;
    if (!live) {
      node.style.transform = "";
      return;
    }
    const place = () => {
      const slot =
        state.line >= 0 ? node.querySelector<HTMLElement>(`[data-rc-line="${state.line}"]`) : null;
      const bottom = slot ? slot.offsetTop + slot.offsetHeight : 0;
      node.style.transform = `translateY(${Math.max(0, node.offsetHeight - LIST_PAD - bottom)}px)`;
    };
    place();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(place);
    observer.observe(node);
    return () => observer.disconnect();
  }, [live, state.line]);

  const ringing = state.stage === "ring" || state.stage === "answer";
  const ended = state.stage === "ended" || state.stage === "summary";
  const summary = state.stage === "summary";
  const named = state.fields >= 4;
  const agentLane: Speaker = state.connected ? "owner" : "agent";
  const pro = spec.caps.some((cap) => PROFESSIONAL_CAPS.includes(cap));
  const status = state.connected
    ? fill(ui.dashStatus.connected, { name: scenario.owner ?? "" })
    : ended
      ? ui.callEnded
      : state.hold
        ? ui.onHold
        : ui.onCall;
  const finalLength = clock(tl.endedAt - tl.answerAt);
  const speakerName = (who: Speaker) =>
    who === "agent" ? ui.agentName : who === "owner" ? (scenario.owner ?? "") : ui.speakerCaller;

  return (
    <div
      ref={attach}
      className={cn("tc-wf tc-rc relative mx-auto flex w-full max-w-[476px] flex-col items-center", className)}
      data-wf-live={live ? "" : undefined}
      // Coarse chapter of the story, for the hero copy beside the phone.
      data-wf-phase={state.phase}
      data-wf-hold={live && !running ? "" : undefined}
      data-speaking={live ? (state.speaking ?? undefined) : undefined}
    >
      {/* The story and every word of the call, for screen readers (the screen itself is decoration). */}
      <div className="sr-only">
        <p>{scenario.srSummary}</p>
        <p>{ui.chipTranscript}</p>
        <ol>
          {scenario.lines.map((text, index) => (
            <li key={index}>
              {speakerName(tl.speakers[index]!)}: {text}
            </li>
          ))}
        </ol>
      </div>
      <div className={cn("relative flex w-full justify-center sm:py-3", sizeClass)}>
        {/* Phone body: navy shell, side keys, glass screen. */}
        <div data-motion="phone" className="relative w-[var(--wf-phone)] shrink-0">
          <span aria-hidden className="absolute top-[118px] -left-[3px] h-9 w-[3px] rounded-l-sm bg-navy-light" />
          <span aria-hidden className="absolute top-[166px] -left-[3px] h-14 w-[3px] rounded-l-sm bg-navy-light" />
          <span aria-hidden className="absolute top-[150px] -right-[3px] h-20 w-[3px] rounded-r-sm bg-navy-light" />

          <div className="rounded-[48px] bg-[linear-gradient(150deg,#2a3746_0%,var(--color-navy)_38%,#05090e_100%)] p-[9px] shadow-[0_44px_70px_-34px_rgb(var(--ink-rgb)/0.62),0_14px_28px_-18px_rgb(var(--ink-rgb)/0.4),inset_0_0_0_1px_rgb(255_255_255/0.08)]">
            <div
              ref={screen}
              aria-hidden
              className="relative isolate flex aspect-[9/19] flex-col overflow-hidden rounded-[39px] bg-[radial-gradient(130%_80%_at_50%_0%,#1d2b3a_0%,var(--color-navy)_52%,#070c12_100%)] text-white sm:aspect-[9/17.4]"
            >
              <StatusBar dark={!summary} />

              {/* 1. The call rings, and the receptionist picks up. */}
              <Beat
                on={ringing}
                className="tc-wf-call tc-wf-first absolute inset-0 z-20 flex flex-col bg-[radial-gradient(120%_70%_at_50%_0%,#1d2b3a_0%,var(--color-navy)_55%,#070c12_100%)] px-4 pt-[58px] pb-7"
              >
                <p className="m-0 text-center text-[12.5px] text-white/70">{ui.incoming}</p>
                <div className="relative mx-auto mt-5 flex h-[92px] w-[92px] items-center justify-center">
                  <span className={cn("tc-wf-ring absolute inset-0 rounded-full border border-orange/60", state.stage === "ring" && "is-ringing")} />
                  <span className={cn("tc-wf-ring tc-wf-ring-late absolute inset-0 rounded-full border border-orange/40", state.stage === "ring" && "is-ringing")} />
                  <span className="relative flex h-[76px] w-[76px] items-center justify-center rounded-full bg-white/10 ring-1 ring-white/15">
                    <UserRound className="h-9 w-9 text-white/85" strokeWidth={1.6} />
                  </span>
                </div>
                <p className="m-0 mt-4 text-center leading-tight">
                  <span className="block text-[20px] font-extrabold tracking-[-0.02em] tabular-nums">{scenario.phone}</span>
                  <span className="mt-1.5 block text-[13px] text-white/70">{ui.line}</span>
                </p>
                <p className="m-0 mt-3 flex justify-center">
                  <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full bg-white/10 px-3 py-1 text-[12px] font-medium text-white/85 ring-1 ring-white/10">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-orange" />
                    {scenario.business}
                  </span>
                </p>

                <div className="relative mt-auto h-[92px]">
                  <Beat on={state.stage === "ring"} className="tc-wf-fade tc-wf-first absolute inset-x-0 bottom-0 flex flex-col items-center gap-2.5">
                    <span className="tc-wf-answer flex h-14 w-14 items-center justify-center rounded-full bg-green text-navy">
                      <Phone className="h-6 w-6" strokeWidth={2} />
                    </span>
                    <span className="text-[12.5px] font-semibold text-white/85">{ui.answering}</span>
                  </Beat>
                  <Beat on={state.stage === "answer"} className="tc-wf-pop absolute inset-x-0 bottom-4 flex justify-center">
                    <span className="inline-flex items-center gap-2 rounded-full bg-orange px-4 py-2.5 text-[13px] font-bold text-navy shadow-[0_14px_30px_-14px_rgb(228_118_43/0.8)]">
                      <PhoneCall className="h-4 w-4" strokeWidth={2.4} />
                      {ui.answered}
                    </span>
                  </Beat>
                </div>
              </Beat>

              {/* 2. The live call: who is speaking, what was said, what is captured. */}
              <div className="flex min-h-0 flex-1 flex-col px-3 pb-6">
                <div className="flex items-center gap-2.5 rounded-[18px] bg-white/[0.06] px-2.5 py-2 ring-1 ring-white/[0.06]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10">
                    <UserRound className="h-[18px] w-[18px] text-white/85" strokeWidth={1.9} />
                  </span>
                  <p className="m-0 min-w-0 flex-1 leading-tight">
                    <span className="flex items-center gap-1.5">
                      <span className="grid min-w-0 text-[13.5px] font-bold">
                        <span className={cn("truncate transition-opacity duration-300 [grid-area:1/1]", named ? "opacity-0" : "opacity-100")}>{scenario.phone}</span>
                        <span className={cn("truncate transition-opacity duration-300 [grid-area:1/1]", named ? "opacity-100" : "opacity-0")}>{scenario.caller}</span>
                      </span>
                      <span
                        className={cn(
                          "tc-cd-urgent ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-[#ff6b5e] px-1.5 py-px text-[10px] font-bold tracking-[0.02em] text-navy uppercase",
                          !state.urgent && "opacity-0",
                        )}
                      >
                        <Siren className="h-2.5 w-2.5" strokeWidth={2.6} />
                        {ui.urgent}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 text-[11.5px] text-white/65">
                      <span
                        className={cn(
                          "h-1.5 w-1.5 shrink-0 rounded-full transition-colors duration-300",
                          ended ? "bg-[#ff9b8f]" : state.hold ? "bg-orange" : "bg-[#4ade80]",
                        )}
                      />
                      <span className="truncate">{status}</span>
                      <span ref={timer} className="ml-auto shrink-0 tabular-nums">
                        {finalLength}
                      </span>
                    </span>
                  </p>
                </div>

                {/* Both voices: the one speaking follows the recording's loudness. */}
                <div className="mt-2 space-y-1 rounded-[16px] bg-white/[0.04] px-2.5 py-1.5">
                  <Lane label={speakerName(agentLane)} tone={agentLane} lane="agent" active={live && !ended && (state.speaking === "agent" || state.speaking === "owner")} />
                  <Lane
                    label={state.hold ? ui.onHold : ui.speakerCaller}
                    tone="caller"
                    lane="caller"
                    active={live && !ended && state.speaking === "caller"}
                  />
                </div>

                {/* The transcript, newest line at the bottom. */}
                <div className="relative mt-1.5 min-h-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,#000_26px)]">
                  <ol ref={list} className="tc-rc-list absolute inset-x-0 bottom-0 m-0 flex list-none flex-col gap-1.5 px-0.5 pt-3 pb-1.5">
                    {scenario.lines.map((text, index) => (
                      <Line
                        key={index}
                        index={index}
                        who={tl.speakers[index]!}
                        label={speakerName(tl.speakers[index]!)}
                        text={text}
                        on={index <= state.line}
                        current={live && index === state.line && state.stage === "talk"}
                      />
                    ))}
                  </ol>
                </div>

                {/* What the receptionist is doing with it. Cards share one place. */}
                <div className="relative mt-1.5 h-[118px] shrink-0">
                  <Beat on={state.card === "details"} className="tc-wf-fade absolute inset-0">
                    <DetailsCard ui={ui} scenario={scenario} count={state.fields} />
                  </Beat>
                  <Beat on={state.card === "action"} className="tc-wf-fade absolute inset-0">
                    <ActionCard scenario={scenario} spec={spec} state={state} spin={running} />
                  </Beat>
                </div>
              </div>

              {/* 3. The summary on the contractor's dashboard. */}
              <Beat on={summary} className="tc-wf-fade absolute inset-0 z-30 flex flex-col bg-paper px-3 pt-[50px] pb-6 text-heading">
                <div className="flex items-center gap-2 px-1">
                  <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-navy text-orange">
                    <LayoutDashboard className="h-3.5 w-3.5" strokeWidth={2.3} />
                  </span>
                  <span className="text-[15px] font-extrabold tracking-[-0.01em]">{ui.appTitle}</span>
                  <span className="ml-auto text-[11.5px] font-medium text-muted">{ui.appToday}</span>
                </div>

                {/* Room for the notification, which lands above the card. */}
                <div className="mt-[104px] rounded-[18px] border border-[rgb(var(--ink-rgb)/0.1)] bg-surface p-3 shadow-[0_14px_28px_-20px_rgb(var(--ink-rgb)/0.45)]">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy text-orange">
                      <PhoneIncoming className="h-4 w-4" strokeWidth={2.2} />
                    </span>
                    <p className="m-0 min-w-0 flex-1 leading-tight">
                      <span className="block text-[13.5px] font-extrabold">{ui.summaryTitle}</span>
                      <span className="block truncate text-[11px] text-muted">{ui.summaryBy}</span>
                    </p>
                    <span className="shrink-0 rounded-full bg-paper-deep px-2 py-0.5 text-[11px] font-semibold tabular-nums text-secondary">
                      {finalLength}
                    </span>
                  </div>
                  <dl className="m-0 mt-2.5 space-y-1.5 border-t border-[rgb(var(--ink-rgb)/0.08)] pt-2.5">
                    {(
                      [
                        [ui.rowCustomer, scenario.caller, false],
                        [ui.rowNeed, scenario.service, false],
                        [ui.rowAddress, scenario.address, false],
                        [ui.rowOutcome, scenario.outcome, true],
                        [ui.rowNext, scenario.next, false],
                      ] as const
                    ).map(([label, value, outcome]) => (
                      <div key={label} className="grid grid-cols-[74px_minmax(0,1fr)] items-baseline gap-2">
                        <dt className="text-[11px] text-muted">{label}</dt>
                        <dd className={cn("m-0 text-[12px] leading-snug font-semibold", outcome ? "text-signal-text" : "text-heading")}>{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <ul className="m-0 mt-2.5 flex list-none flex-wrap gap-1.5 p-0">
                    <li className="inline-flex items-center gap-1 rounded-full border border-[rgb(var(--ink-rgb)/0.12)] bg-paper px-2 py-0.5 text-[10.5px] font-medium text-secondary">
                      <FileText className="h-3 w-3 text-ember-text" strokeWidth={2.2} />
                      {ui.chipTranscript}
                    </li>
                    {pro ? (
                      <li className="inline-flex items-center gap-1 rounded-full bg-navy px-2 py-0.5 text-[10.5px] font-semibold text-white">
                        <Sparkles className="h-3 w-3 text-orange" strokeWidth={2.2} />
                        {ui.professional}
                      </li>
                    ) : null}
                  </ul>
                </div>
              </Beat>

              {/* The contractor's alert, dropped in from the top. */}
              <Beat on={summary} className="tc-wf-drop absolute inset-x-2.5 top-[86px] z-40">
                <div className="flex items-start gap-2.5 rounded-[18px] border border-[rgb(var(--ink-rgb)/0.08)] bg-surface/95 p-2.5 text-heading shadow-[0_18px_32px_-18px_rgb(var(--ink-rgb)/0.55)] backdrop-blur-sm">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-navy text-orange">
                    <Check className="h-5 w-5" strokeWidth={3} />
                  </span>
                  <p className="m-0 min-w-0 flex-1 leading-tight">
                    <span className="flex items-center justify-between gap-2 text-[11px] text-muted">
                      <span className="font-semibold tracking-[0.02em] uppercase">{ui.notifyApp}</span>
                      <span>{ui.notifyNow}</span>
                    </span>
                    <span className="mt-0.5 block text-[13px] font-bold">{scenario.notifyTitle}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-secondary">{scenario.notifyBody}</span>
                  </p>
                </div>
              </Beat>

              {/* Glass sheen and home indicator. */}
              <span className="pointer-events-none absolute inset-0 z-50 rounded-[39px] bg-[linear-gradient(115deg,rgb(255_255_255/0.14)_0%,rgb(255_255_255/0)_32%)]" />
              <span
                className={cn(
                  "absolute bottom-2 left-1/2 z-50 h-[5px] w-28 -translate-x-1/2 rounded-full transition-colors duration-500",
                  summary ? "bg-navy/80" : "bg-white/70",
                )}
              />
            </div>
          </div>
        </div>

        {/* Floating notices. They repeat the screen, so they are decoration,
            and they sit over its status bar and home bar, never its text. */}
        {notices ? (
          <>
            <Beat aria-hidden on={state.stage !== "ring"} className={cn(NOTICE, "tc-wf-rise top-[20px] left-[max(0px,calc(50%-var(--wf-phone)/2-40px))]")}>
              <PhoneCall className="h-4 w-4 text-ember-text" strokeWidth={2.2} />
              <span className="max-w-[112px] text-[12.5px] leading-tight font-bold text-heading">{ui.noticeLeft}</span>
            </Beat>
            <Beat aria-hidden on={summary} className={cn(NOTICE, "tc-wf-rise right-[max(0px,calc(50%-var(--wf-phone)/2-40px))] bottom-0")}>
              <LayoutDashboard className="h-4 w-4 text-signal-text" strokeWidth={2.1} />
              <span className="max-w-[112px] text-[12.5px] leading-tight font-bold text-heading">{ui.noticeRight}</span>
            </Beat>
          </>
        ) : null}
      </div>
      {children}
    </div>
  );
}

/** One speaker's waveform; the bars are moved by the frame loop above. */
function Lane({
  label,
  tone,
  lane,
  active,
}: {
  label: string;
  tone: Speaker;
  lane: "agent" | "caller";
  active: boolean;
}) {
  return (
    <div className="flex h-[22px] items-center gap-2">
      <span
        className={cn(
          "w-[86px] shrink-0 truncate text-[10.5px] font-semibold transition-colors duration-300",
          active ? "text-white" : "text-white/50",
        )}
      >
        <span className={cn("mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle transition-colors duration-300", TONE[tone])} />
        {label}
      </span>
      <span data-lane={lane} data-active={active ? "" : undefined} className="tc-cd-lane flex h-full min-w-0 flex-1 items-center justify-between">
        {BARS.map((height, index) => (
          <span
            key={index}
            data-bar
            className={cn("tc-cd-bar block h-full w-[2.5px] origin-center rounded-full transition-colors duration-300", TONE[tone])}
            style={{ "--h": height } as CSSProperties}
          />
        ))}
      </span>
    </div>
  );
}

/**
 * A transcript line. While it is being said its words appear as they are
 * spoken (--rc-shown, set every frame); screen readers get the whole story
 * from the summary instead.
 */
function Line({
  index,
  who,
  label,
  text,
  on,
  current,
}: {
  index: number;
  who: Speaker;
  label: string;
  text: string;
  on: boolean;
  current: boolean;
}) {
  const words = text.split(/\s+/);
  const caller = who === "caller";
  return (
    <li
      data-rc-line={index}
      data-rc-current={current ? "" : undefined}
      data-wf-beat
      data-on={on ? "true" : "false"}
      className={cn("tc-wf-rise tc-rc-line flex flex-col", caller ? "items-end" : "items-start")}
    >
      <span className={cn("mb-0.5 inline-flex items-center gap-1 px-1 text-[10px] font-semibold", TONE_TEXT[who])}>{label}</span>
      <p
        className={cn(
          "m-0 max-w-[90%] rounded-[15px] px-2.5 py-1.5 text-[12px] leading-[1.38] text-white",
          who === "agent" && "rounded-tl-[5px] bg-white/[0.1]",
          who === "owner" && "rounded-tl-[5px] bg-[#4ade80]/15",
          caller && "rounded-tr-[5px] bg-[#9cc7ff]/15",
        )}
      >
        {words.map((word, i) => (
          <span key={i} className="tc-rc-word" style={{ "--rc-i": i } as CSSProperties}>
            {word}
            {i < words.length - 1 ? " " : ""}
          </span>
        ))}
      </p>
    </li>
  );
}

const CARD =
  "flex h-full flex-col rounded-[16px] bg-surface px-3 py-2.5 text-heading shadow-[0_12px_24px_-16px_rgb(0_0_0/0.6)]";

function Tick({ on }: { on: boolean }) {
  return (
    <span
      className={cn(
        "flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full transition-colors duration-300",
        on ? "bg-signal-text text-white" : "border border-[rgb(var(--ink-rgb)/0.2)]",
      )}
    >
      {on ? <Check className="h-2.5 w-2.5" strokeWidth={3.2} /> : null}
    </span>
  );
}

/** The details the receptionist asks for, ticked off as the caller gives them. */
function DetailsCard({ ui, scenario, count }: { ui: CallUi; scenario: ScenarioCopy; count: number }) {
  const fields: [string, string][] = [
    [ui.fieldPhone, scenario.phone],
    [ui.fieldNeed, scenario.service],
    [ui.fieldUrgency, scenario.urgency],
    [ui.fieldName, scenario.caller],
    [ui.fieldAddress, scenario.address],
  ];
  return (
    <div className={CARD}>
      <p className="m-0 flex items-center gap-1.5 text-[11.5px] font-bold">
        <ClipboardList className="h-3.5 w-3.5 text-ember-text" strokeWidth={2.2} />
        {ui.detailsTitle}
        <span className="ml-auto text-[10.5px] font-semibold tabular-nums text-muted">
          {Math.min(count, fields.length)}/{fields.length}
        </span>
      </p>
      <ul className="m-0 mt-1.5 list-none space-y-[3px] p-0">
        {fields.map(([label, value], index) => {
          const ok = index < count;
          return (
            <li key={label} className="flex items-center gap-2 text-[10.5px] leading-[14px]">
              <Tick on={ok} />
              <span className="w-[62px] shrink-0 truncate text-muted">{label}</span>
              <span className={cn("min-w-0 flex-1 truncate font-semibold transition-opacity duration-300", ok ? "opacity-100" : "opacity-0")}>
                {value}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * What the receptionist does after the details: the calendar (slots), a
 * request or callback made up for the team (checks), or a live transfer
 * (ringing, briefing, connected).
 */
function ActionCard({
  scenario,
  spec,
  state,
  spin,
}: {
  scenario: ScenarioCopy;
  spec: VariantSpec;
  state: CallState;
  spin: boolean;
}) {
  const step = state.action;
  const last = scenario.actionTitles.length - 1;
  const done = step >= last;
  const Icon = spec.action === "slots" ? CalendarCheck : spec.action === "transfer" ? PhoneForwarded : ClipboardList;
  const working = !done && (spec.action === "transfer" ? step >= 1 : spec.action === "slots" && step === 0);
  return (
    <div className={CARD}>
      <p className="m-0 flex items-center gap-1.5 text-[11.5px] font-bold">
        {done ? (
          <Check className="h-3.5 w-3.5 text-signal-text" strokeWidth={2.8} />
        ) : working ? (
          <LoaderCircle className={cn("h-3.5 w-3.5 text-ember-text", spin && "tc-wf-spin")} strokeWidth={2.2} />
        ) : (
          <Icon className="h-3.5 w-3.5 text-ember-text" strokeWidth={2.2} />
        )}
        <span className={cn("truncate", done && "text-signal-text")}>{scenario.actionTitles[Math.min(step, last)]}</span>
      </p>
      {spec.action === "slots" ? (
        <ul className="m-0 mt-2 grid list-none grid-cols-3 gap-1.5 p-0">
          {scenario.actionItems.map((slot, index) => {
            const busy = index === spec.busySlot;
            const shown = step >= 1;
            const picked = index === spec.pickedSlot && step >= 2;
            return (
              <li
                key={slot}
                className={cn(
                  "rounded-[10px] border px-1 py-1.5 text-center text-[10px] leading-tight font-semibold transition-[background-color,border-color,color,opacity] duration-500",
                  !shown && "border-[rgb(var(--ink-rgb)/0.1)] text-transparent",
                  shown && busy && "border-[rgb(var(--ink-rgb)/0.1)] bg-paper-deep/60 text-muted line-through",
                  shown && !busy && !picked && "border-[rgb(var(--ink-rgb)/0.18)] text-heading",
                  picked && "border-signal-text bg-signal-text text-white",
                )}
              >
                {slot}
                <span className="block text-[9px] font-medium no-underline">
                  {busy && shown ? scenario.busy : picked ? <Check className="mx-auto h-2.5 w-2.5" strokeWidth={3.2} /> : " "}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="m-0 mt-1.5 list-none space-y-[3px] p-0">
          {scenario.actionItems.map((item, index) => {
            // Transfer: one row per stage (ringing 1, briefing 2, connected 3),
            // each ticked once the next begins. Checks: ticked as they happen.
            const ok = spec.action === "transfer" ? step >= 3 || step > index + 1 : step >= index;
            const active = spec.action === "transfer" && step === index + 1 && !ok;
            return (
              <li key={item} className="flex items-center gap-2 text-[10.5px] leading-[14px]">
                <Tick on={ok} />
                <span className={cn("min-w-0 flex-1 truncate transition-colors duration-300", ok || active ? "font-semibold" : "font-medium text-muted")}>
                  {item}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Something that enters at its moment. Hidden beats keep their space, so
 * nothing on the screen reflows while the call plays.
 */
function Beat({
  on,
  className,
  children,
  "aria-hidden": ariaHidden,
}: {
  on: boolean;
  className?: string;
  children: ReactNode;
  "aria-hidden"?: boolean;
}) {
  return (
    <div data-wf-beat data-on={on ? "true" : "false"} aria-hidden={ariaHidden} className={className}>
      {children}
    </div>
  );
}

function StatusBar({ dark }: { dark: boolean }) {
  return (
    <div
      className={cn(
        "relative z-50 flex h-[46px] shrink-0 items-center justify-between px-7 pt-1 text-[13px] font-semibold transition-colors duration-500",
        dark ? "text-white" : "text-heading",
      )}
    >
      <span>9:41</span>
      <span className="absolute top-[11px] left-1/2 h-[25px] w-[92px] -translate-x-1/2 rounded-full bg-[#05090e]" />
      <span className="flex items-center gap-1">
        <Signal className="h-3.5 w-3.5" strokeWidth={2.4} />
        <Wifi className="h-3.5 w-3.5" strokeWidth={2.4} />
        <BatteryFull className="h-4 w-4" strokeWidth={2} />
      </span>
    </div>
  );
}
