"use client";

import { useMemo } from "react";
import { CallControls } from "./CallControls";
import { CallPhone } from "./CallPhone";
import type { CallDemoData, CallUi } from "./copy";
import { SCENARIOS } from "./scenarios";
import { buildTimeline } from "./timeline";
import { useCallPlayer } from "./use-call-player";

/** One call on a phone, with its controls underneath (the hero). */
export function CallDemoPlayer({
  data,
  ui,
  notices = false,
}: {
  data: CallDemoData;
  ui: CallUi;
  notices?: boolean;
}) {
  const spec = SCENARIOS[data.scenario.id].variants[data.scenario.variant]!;
  const timeline = useMemo(() => buildTimeline(spec, data.timing, data.envMs), [spec, data.timing, data.envMs]);
  const player = useCallPlayer(timeline, data.audioSrc);
  return (
    <CallPhone player={player} ui={ui} scenario={data.scenario} spec={spec} notices={notices}>
      <CallControls player={player} ui={ui} className="mt-3 w-full max-w-[360px]" />
    </CallPhone>
  );
}
