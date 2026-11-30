"use client";

import {
  BellRing,
  CalendarCheck,
  Check,
  ClipboardList,
  LoaderCircle,
  PhoneCall,
  PhoneForwarded,
  PhoneIncoming,
  PhoneOff,
  Siren,
} from "lucide-react";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { fill, type CallUi, type ScenarioCopy } from "./copy";
import { PROFESSIONAL_CAPS, type VariantSpec } from "./scenarios";
import { clock, type CallState } from "./timeline";
import type { CallPlayer } from "./use-call-player";

const show = (on: boolean) => (on ? "" : undefined);

/**
 * The contractor's dashboard while the call happens: the caller, the
 * request filling in as it is said (service, address, number, urgency), what
 * the receptionist is doing (the calendar, the transfer, the request) and the
 * result once the call ends, with the notification the owner gets. It repeats
 * what the phone shows, so it is decoration for assistive technology; the
 * phone carries the transcript and the story.
 */
export function CallDashboard({
  player,
  ui,
  scenario,
  spec,
}: {
  player: CallPlayer;
  ui: CallUi;
  scenario: ScenarioCopy;
  spec: VariantSpec;
}) {
  const { state: s, timeline: tl, live } = player;
  const timer = useRef<HTMLSpanElement>(null);

  useEffect(
    () =>
      player.onFrame((t, st) => {
        if (!timer.current) return;
        const talking = st.stage !== "ring" && st.stage !== "answer";
        timer.current.textContent = clock(talking ? Math.min(t, tl.endedAt) - tl.answerAt : 0);
      }),
    [player, tl],
  );

  const ringing = s.stage === "ring" || s.stage === "answer";
  const ended = s.stage === "ended" || s.stage === "summary";
  const summary = s.stage === "summary";
  const status = s.stage === "ring"
    ? ui.dashStatus.ring
    : ended
      ? ui.dashStatus.ended
      : s.connected
        ? fill(ui.dashStatus.connected, { name: scenario.owner ?? "" })
        : s.hold
          ? ui.dashStatus.hold
          : ui.dashStatus.talk;
  const StatusIcon = s.stage === "ring" ? PhoneIncoming : ended ? PhoneOff : s.connected || s.hold ? PhoneForwarded : PhoneCall;

  const facts: [string, string, number, boolean][] = [
    [ui.dashService, scenario.service, 2, false],
    [ui.dashAddress, scenario.address, 5, false],
    [ui.dashPhone, scenario.phone, 1, false],
    [ui.dashUrgency, scenario.urgency, 3, true],
  ];

  return (
    <div
      aria-hidden
      className="tc-cd-dash @container relative overflow-hidden rounded-[var(--radius-xl)] border border-[rgb(var(--ink-rgb)/0.14)] bg-surface shadow-card"
      data-stage={live ? s.stage : "summary"}
    >
      {/* Window bar */}
      <div className="flex items-center justify-between gap-3 border-b border-[rgb(var(--ink-rgb)/0.08)] bg-paper px-4 py-2.5">
        <span className="flex items-center gap-2 font-heading text-[14px] font-bold text-heading">
          <ClipboardList className="h-4 w-4 text-ember-text" />
          {ui.dashTitle}
          <span className="text-[12.5px] font-medium text-muted">· {ui.appToday}</span>
        </span>
        <span className="grid text-[12px] font-semibold">
          <span data-show={show(!ended)} className="tc-sim-fade inline-flex items-center gap-1.5 text-[#b4372d] [grid-area:1/1]">
            <span className="tc-cd-live h-2 w-2 rounded-full bg-[#e5483b]" />
            {ui.dashLive}
          </span>
          <span data-show={show(ended)} className="tc-sim-fade inline-flex items-center gap-1.5 justify-self-end text-signal-text [grid-area:1/1]">
            <Check className="h-3.5 w-3.5" strokeWidth={3} />
            {ui.dashDone}
          </span>
        </span>
      </div>

      {/* Side by side only when the dashboard itself is wide (not the viewport). */}
      <div className="grid @2xl:grid-cols-[minmax(0,13.5rem)_minmax(0,1fr)]">
        {/* The call, as it appears in the list. */}
        <div className="border-b border-[rgb(var(--ink-rgb)/0.08)] p-3 @2xl:border-r @2xl:border-b-0">
          <div
            className={cn(
              "rounded-[12px] border p-3 transition-colors duration-500",
              s.urgent && !summary ? "border-[#e5483b]/45 bg-[#e5483b]/[0.05]" : "border-orange/40 bg-orange/[0.06]",
              summary && "border-signal-text/40 bg-green/[0.06]",
            )}
          >
            <p className="m-0 flex items-center justify-between gap-2">
              <span className="grid min-w-0">
                <span data-show={show(s.fields < 4)} className="tc-sim-fade truncate font-heading text-[14px] font-bold text-heading tabular-nums [grid-area:1/1]">
                  {ui.dashUnknown}
                </span>
                <span data-show={show(s.fields >= 4)} className="tc-sim-fade truncate font-heading text-[14px] font-bold text-heading [grid-area:1/1]">
                  {scenario.caller}
                </span>
              </span>
              <span ref={timer} className="shrink-0 text-[11.5px] text-muted tabular-nums">
                {clock(tl.endedAt - tl.answerAt)}
              </span>
            </p>
            <p className="m-0 mt-0.5 flex items-center gap-1.5 text-[12.5px] text-secondary">
              <StatusIcon className={cn("h-3.5 w-3.5 shrink-0", s.stage === "ring" ? "tc-sim-ring text-green" : ended ? "text-muted" : "text-ember-text")} />
              <span className="truncate">{status}</span>
            </p>
            <p className="m-0 mt-2 flex flex-wrap gap-1">
              <span data-show={show(s.urgent)} className="tc-sim-fade inline-flex items-center gap-1 rounded-full bg-[#c9372b] px-2 py-0.5 text-[10.5px] font-bold tracking-[0.02em] text-white uppercase">
                <Siren className="h-3 w-3" strokeWidth={2.6} />
                {ui.urgent}
              </span>
            </p>
          </div>
          <ul className="m-0 mt-3 hidden list-none grid-cols-2 gap-x-4 gap-y-1.5 p-0 @sm:grid @2xl:grid-cols-1">
            {spec.caps.map((cap, index) => (
              <li
                key={cap}
                data-show={show(index < s.caps)}
                className="tc-cd-cap flex items-center gap-1.5 text-[11.5px] font-medium text-secondary"
              >
                <span className="tc-cd-cap-dot grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full">
                  <Check className="h-2.5 w-2.5" strokeWidth={3.2} />
                </span>
                <span className="truncate">{ui.caps[cap]}</span>
                {PROFESSIONAL_CAPS.includes(cap) ? (
                  <span className="shrink-0 rounded-full bg-navy px-1.5 text-[9.5px] leading-[15px] font-bold text-white" title={ui.professional}>
                    {ui.professionalShort}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>

        {/* The request, filling in as it is said. */}
        <div className="p-4">
          <p className="m-0 text-[11.5px] font-semibold tracking-[0.03em] text-muted uppercase">{ui.dashRequest}</p>
          <dl className="m-0 mt-2 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px]">
            {facts.map(([label, value, from, urgency], i) => {
              const known = s.fields >= from;
              return (
                <div key={label} className={cn("min-w-0", i === 0 && "col-span-2")}>
                  <dt className="text-[11.5px] font-semibold text-muted">{label}</dt>
                  <dd className="relative m-0 mt-0.5 grid font-semibold text-heading">
                    <span data-show={show(!known)} className="tc-sim-fade h-3 w-4/5 self-center rounded bg-[rgb(var(--ink-rgb)/0.07)] [grid-area:1/1]" />
                    <span
                      data-show={show(known)}
                      className={cn(
                        "tc-sim-rise truncate [grid-area:1/1]",
                        urgency && s.urgent && "text-[#b4372d]",
                      )}
                      style={{ "--k": 0 } as CSSProperties}
                    >
                      {value}
                    </span>
                  </dd>
                </div>
              );
            })}
          </dl>

          <div className="mt-4 rounded-[12px] border border-[rgb(var(--ink-rgb)/0.1)] bg-paper/60 p-3">
            <p className="m-0 flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
              {spec.action === "slots" ? <CalendarCheck className="h-3.5 w-3.5" /> : spec.action === "transfer" ? <PhoneForwarded className="h-3.5 w-3.5" /> : <ClipboardList className="h-3.5 w-3.5" />}
              {spec.action === "slots" ? ui.dashCalendar : ui.dashAction}
              <span className="ml-auto truncate font-semibold text-heading">
                {s.card === "action" || ended ? scenario.actionTitles[Math.min(s.action, scenario.actionTitles.length - 1)] : " "}
              </span>
            </p>
            {spec.action === "slots" ? (
              <Calendar ui={ui} scenario={scenario} state={s} />
            ) : (
              <Steps scenario={scenario} spec={spec} state={s} spin={player.running} />
            )}
          </div>
        </div>
      </div>

      {/* The result, in its reserved strip. */}
      <div className="flex min-h-[44px] items-center border-t border-[rgb(var(--ink-rgb)/0.08)] bg-navy px-4 py-2.5 text-white">
        <p data-show={show(summary)} className="tc-sim-rise m-0 flex min-w-0 items-center gap-2 text-[13px] font-bold">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-green">
            <Check className="h-3 w-3" strokeWidth={3.5} />
          </span>
          <span className="truncate">{scenario.result}</span>
          <span className="text-orange">→</span>
          <span className="truncate text-orange-dark">{scenario.next}</span>
        </p>
      </div>

      {/* The owner's notification, over the window like on a real screen. */}
      <div className="pointer-events-none absolute top-1.5 right-2 left-2 @md:left-auto @md:w-[18rem]">
        <div
          data-show={show(summary)}
          className="tc-sim-toast tc-sim-flash absolute inset-x-0 top-0 flex items-center gap-2.5 rounded-[14px] border border-[rgb(var(--ink-rgb)/0.1)] bg-surface px-3 py-2.5 shadow-card"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-orange text-navy">
            <BellRing className="h-4 w-4" />
          </span>
          <span className="min-w-0 text-[12.5px] leading-[1.3]">
            <span className="block font-bold text-heading">{scenario.notifyTitle}</span>
            <span className="block truncate text-muted">{scenario.notifyBody}</span>
          </span>
        </div>
        <div
          data-show={show(live && ringing)}
          className="tc-sim-toast absolute inset-x-0 top-0 flex items-center gap-2.5 rounded-[14px] bg-navy px-3 py-2.5 text-white shadow-card"
        >
          <span className="tc-sim-ring grid h-8 w-8 shrink-0 place-items-center rounded-full bg-green">
            <PhoneIncoming className="h-4 w-4" />
          </span>
          <span className="min-w-0 text-[12.5px] leading-[1.3]">
            <span className="block font-bold">{s.stage === "answer" ? ui.answered : ui.incoming}</span>
            <span className="block truncate text-white/70 tabular-nums">{scenario.phone}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Booking: three days, mornings and afternoons. Tomorrow morning is full; the
 * two times offered appear, then the one picked is booked under the
 * customer's name.
 */
function Calendar({
  ui,
  scenario,
  state,
}: {
  ui: CallUi;
  scenario: ScenarioCopy;
  state: CallState;
}) {
  const step = state.card === "action" ? state.action : state.stage === "ended" || state.stage === "summary" ? 3 : -1;
  const offered = step >= 1;
  const booked = step >= 3;
  // [day][slot]: "busy", "offer-picked" (tomorrow afternoon), "offer" (Friday morning) or empty.
  const grid = [
    ["busy", "busy"],
    ["busy", "picked"],
    ["offer", ""],
  ];
  return (
    <div className="mt-2 grid grid-cols-[auto_repeat(3,minmax(0,1fr))] gap-1.5 text-[11px]">
      <span />
      {ui.dashDays.map((day) => (
        <span key={day} className="truncate text-center font-semibold text-muted">
          {day}
        </span>
      ))}
      {[ui.dashMorning, ui.dashAfternoon].map((part, row) => (
        <Row key={part} label={part}>
          {grid.map((day, d) => {
            const kind = day[row];
            const checking = step === 0 && d === 1;
            return (
              <span key={d} className={cn("relative grid h-9 rounded-[8px] bg-paper transition-shadow duration-500", checking && "tc-cd-scan")}>
                {kind === "busy" ? (
                  <span className={cn("m-0.5 grid place-items-center truncate rounded-[6px] bg-[rgb(var(--ink-rgb)/0.09)] px-1 font-semibold text-secondary", d === 1 && offered && "line-through")}>
                    {d === 1 && offered ? scenario.busy : ui.dashOtherJob}
                  </span>
                ) : kind ? (
                  <span
                    data-show={show(offered)}
                    className={cn(
                      "tc-sim-drop m-0.5 grid place-items-center truncate rounded-[6px] px-1 font-bold",
                      kind === "picked" && booked
                        ? "bg-green text-white"
                        : kind === "offer" && step >= 2
                          ? "border border-dashed border-[rgb(var(--ink-rgb)/0.22)] text-muted"
                          : "border border-dashed border-orange bg-orange/10 text-ember-text",
                    )}
                  >
                    {kind === "picked" && booked ? scenario.caller.split(" ")[0] : ui.dashHeld}
                  </span>
                ) : null}
              </span>
            );
          })}
        </Row>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <span className="self-center pr-1 text-[10.5px] font-semibold text-muted">{label}</span>
      {children}
    </>
  );
}

/** A transfer (ringing, briefing, connected) or a request or callback, step by step. */
function Steps({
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
  const ended = state.stage === "ended" || state.stage === "summary";
  const step = state.card === "action" ? state.action : ended ? 3 : -1;
  return (
    <ol className="m-0 mt-2 list-none space-y-1.5 p-0">
      {scenario.actionItems.map((item, index) => {
        const transfer = spec.action === "transfer";
        const ok = transfer ? step >= 3 || step > index + 1 : step >= index;
        const active = transfer && step === index + 1 && !ok;
        return (
          <li key={item} className="flex items-center gap-2 text-[12.5px]">
            <span
              className={cn(
                "grid h-4 w-4 shrink-0 place-items-center rounded-full transition-colors duration-300",
                ok ? "bg-signal-text text-white" : "border border-[rgb(var(--ink-rgb)/0.2)]",
              )}
            >
              {ok ? <Check className="h-2.5 w-2.5" strokeWidth={3.2} /> : active ? <LoaderCircle className={cn("h-3 w-3 text-ember-text", spin && "tc-wf-spin")} strokeWidth={2.6} /> : null}
            </span>
            <span className={cn("min-w-0 flex-1 truncate font-semibold transition-colors duration-300", ok || active ? "text-heading" : "font-medium text-muted")}>
              {item}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
