"use client";

import { ArrowRight, AudioLines, Sparkles } from "lucide-react";
import { useMemo } from "react";
import { Link } from "@/i18n/navigation";
import { useTrade } from "@/components/home/trade-context";
import { CallControls } from "./CallControls";
import { CallDashboard } from "./CallDashboard";
import { CallPhone } from "./CallPhone";
import type { CallDemoData, CallUi } from "./copy";
import { PROFESSIONAL_CAPS, SCENARIOS, type ScenarioId } from "./scenarios";
import { buildTimeline } from "./timeline";
import { useCallPlayer } from "./use-call-player";

export type CallSimulatorCopy = {
  badge: string;
  title: string;
  intro: string;
  tradeLabel: string;
  scenario: Record<ScenarioId, string>;
  note: string;
  proLink: string;
};

/**
 * "Simulate a call": pick a trade and watch (or listen to) the receptionist
 * handle that call, with the contractor's dashboard filling in beside the
 * phone. Each trade shows one thing: heating books an appointment, plumbing
 * handles an emergency, electrical hands the caller to the owner (or, while
 * those Professional features are not switched on, what the product does
 * instead). Scripted, in the browser: nothing is called, sent or booked.
 */
export function CallSimulator({
  ui,
  copy,
  trades,
  demos,
}: {
  ui: CallUi;
  copy: CallSimulatorCopy;
  trades: { id: ScenarioId; label: string }[];
  demos: Record<ScenarioId, CallDemoData>;
}) {
  const { trade, setTrade } = useTrade(trades[0]!.id);
  const id = (trades.some((t) => t.id === trade) ? trade : trades[0]!.id) as ScenarioId;

  // Explicit minmax(0,1fr) tracks: an auto track would grow to its widest
  // line and push past a narrow phone.
  return (
    <div className="tc-cd-sim grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,17rem)_auto_minmax(0,1fr)] xl:gap-8">
      <div className="min-w-0">
        <p className="m-0 inline-flex items-center gap-1.5 rounded-full bg-[rgb(var(--ink-rgb)/0.06)] px-2.5 py-1 text-[12.5px] font-semibold text-secondary">
          <AudioLines aria-hidden className="h-3.5 w-3.5 text-ember-text" />
          {copy.badge}
        </p>
        <h3 className="mt-3 font-heading text-[clamp(22px,2.2vw,28px)] font-extrabold tracking-[-0.03em] text-heading">
          {copy.title}
        </h3>
        <p className="mt-2 text-[15px] leading-[1.55] text-muted">{copy.intro}</p>

        <fieldset className="m-0 mt-5 border-0 p-0">
          <legend className="text-[13px] font-semibold text-secondary">{copy.tradeLabel}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {trades.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={t.id === id}
                onClick={() => setTrade(t.id)}
                className="tc-sim-trade min-h-10 rounded-full border px-3.5 text-[14px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
              >
                {t.label}
              </button>
            ))}
          </div>
        </fieldset>
        <p className="m-0 mt-3 flex items-center gap-2 text-[14px] font-semibold text-heading">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-orange" />
          {copy.scenario[id]}
        </p>

        <p className="mt-5 mb-0 hidden text-[13px] leading-[1.5] text-muted xl:block">{copy.note}</p>
      </div>

      {/* A new call per trade: switching stops the last one and its sound. */}
      <Simulation key={id} ui={ui} copy={copy} data={demos[id]} />
    </div>
  );
}

function Simulation({ ui, copy, data }: { ui: CallUi; copy: CallSimulatorCopy; data: CallDemoData }) {
  const spec = SCENARIOS[data.scenario.id].variants[data.scenario.variant]!;
  const timeline = useMemo(() => buildTimeline(spec, data.timing, data.envMs), [spec, data.timing, data.envMs]);
  const player = useCallPlayer(timeline, data.audioSrc);
  const pro = spec.caps.some((cap) => PROFESSIONAL_CAPS.includes(cap));

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[auto_minmax(0,1fr)] xl:col-span-2 xl:grid-cols-subgrid">
      <CallPhone
        player={player}
        ui={ui}
        scenario={data.scenario}
        spec={spec}
        sizeClass="[--wf-phone:min(100%,292px)] sm:py-0 lg:[--wf-phone:300px]"
      >
        <CallControls player={player} ui={ui} className="mt-3 w-[min(100%,320px)]" />
        <p className="m-0 mt-1 max-w-[320px] text-center text-[12px] leading-[1.45] text-muted">
          {player.sound ? ui.audioNote : ui.silentNote}
        </p>
      </CallPhone>

      <div className="min-w-0 self-start">
        <CallDashboard player={player} ui={ui} scenario={data.scenario} spec={spec} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {pro ? (
            <Link
              href="/pricing"
              className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-heading underline decoration-orange decoration-2 underline-offset-4 hover:decoration-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
            >
              <Sparkles aria-hidden className="h-3.5 w-3.5 text-ember-text" />
              {copy.proLink}
              <ArrowRight aria-hidden className="h-3.5 w-3.5" />
            </Link>
          ) : null}
          <p className="m-0 text-[12.5px] leading-[1.5] text-muted xl:hidden">{copy.note}</p>
        </div>
      </div>
    </div>
  );
}
