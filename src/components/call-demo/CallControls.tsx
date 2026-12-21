"use client";

import { LoaderCircle, Pause, Play, RotateCcw, VolumeX } from "lucide-react";
import { useEffect, useRef, type CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { fill, type CallUi } from "./copy";
import { clock } from "./timeline";
import type { CallPlayer } from "./use-call-player";

const BUTTON =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange";

/**
 * Play, pause, sound, restart and the call's progress. The call starts
 * silent; "Listen" turns the sound on (the recording is fetched then, not
 * before). The progress bar is a native range input, so it works with the
 * keyboard and screen readers; it is moved every frame without a re-render.
 */
export function CallControls({
  player,
  ui,
  className,
}: {
  player: CallPlayer;
  ui: CallUi;
  className?: string;
}) {
  const { timeline: tl } = player;
  const range = useRef<HTMLInputElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const dragging = useRef(false);
  const lastSecond = useRef(-1);
  const length = clock(tl.audioMs);

  useEffect(
    () =>
      player.onFrame((t) => {
        const input = range.current;
        if (input && !dragging.current) {
          input.value = String(Math.round(t));
          input.style.setProperty("--p", `${((t / tl.total) * 100).toFixed(2)}%`);
        }
        const second = Math.floor(Math.min(t, tl.audioMs) / 1000);
        if (second !== lastSecond.current) {
          lastSecond.current = second;
          const now = clock(Math.min(t, tl.audioMs));
          if (time.current) time.current.textContent = `${now} / ${length}`;
          input?.setAttribute("aria-valuetext", fill(ui.timeText, { current: now, total: length }));
        }
      }),
    [player, tl, length, ui.timeText],
  );

  const playing = player.live && player.playing;
  const status = player.audioFailed ? ui.audioError : player.loading ? ui.loading : "";

  return (
    // cn() does not merge utilities: the caller gives the width, or it is full.
    <div className={className ?? "w-full"}>
      <div className="flex items-center gap-1 rounded-full border border-[rgb(var(--ink-rgb)/0.12)] bg-surface p-1 shadow-[0_8px_20px_-16px_rgb(var(--ink-rgb)/0.4)]">
        <button
          type="button"
          onClick={playing ? player.pause : player.play}
          aria-label={playing ? ui.pauseLabel : ui.playLabel}
          className={cn(BUTTON, "w-9 bg-navy text-white hover:bg-navy-light")}
        >
          {playing ? <Pause aria-hidden className="h-4 w-4" strokeWidth={2.4} /> : <Play aria-hidden className="h-4 w-4 translate-x-px" fill="currentColor" strokeWidth={2} />}
        </button>

        <label className="flex min-w-0 flex-1 items-center gap-2 px-1.5">
          <span className="sr-only">{ui.progressLabel}</span>
          <input
            ref={range}
            type="range"
            min={0}
            max={Math.round(tl.total)}
            step={100}
            defaultValue={Math.round(tl.total)}
            onPointerDown={() => {
              dragging.current = true;
            }}
            onPointerUp={() => {
              dragging.current = false;
            }}
            onPointerCancel={() => {
              dragging.current = false;
            }}
            onInput={(event) => {
              const value = Number(event.currentTarget.value);
              event.currentTarget.style.setProperty("--p", `${((value / tl.total) * 100).toFixed(2)}%`);
              player.seek(value);
            }}
            className="tc-cd-range min-w-0 flex-1"
            style={{ "--p": "100%" } as CSSProperties}
          />
          <span ref={time} aria-hidden className="shrink-0 text-[12px] font-semibold text-muted tabular-nums">
            {length} / {length}
          </span>
        </label>

        <button
          type="button"
          onClick={player.toggleSound}
          // Off, the name is the visible "Listen" (WCAG 2.5.3); on, it is an icon.
          aria-label={player.sound ? ui.soundOffLabel : undefined}
          title={player.sound ? ui.soundOffLabel : ui.soundOnLabel}
          className={cn(
            BUTTON,
            player.sound
              ? "w-9 bg-orange/15 text-ember-text hover:bg-orange/25"
              : "bg-orange px-3 text-navy hover:bg-orange-dark",
          )}
        >
          {player.loading ? (
            <LoaderCircle aria-hidden className="tc-wf-spin h-4 w-4" strokeWidth={2.4} />
          ) : player.sound ? (
            // Sound on: three bars that move while the voices play.
            <span aria-hidden data-on={playing ? "" : undefined} className="tc-eq">
              <span />
              <span />
              <span />
            </span>
          ) : (
            <VolumeX aria-hidden className="h-4 w-4" strokeWidth={2.2} />
          )}
          {player.sound ? null : <span>{ui.listen}</span>}
        </button>

        <button
          type="button"
          onClick={player.restart}
          aria-label={ui.restartLabel}
          className={cn(BUTTON, "w-9 text-secondary hover:bg-paper-deep hover:text-heading")}
        >
          <RotateCcw aria-hidden className="h-4 w-4" strokeWidth={2.2} />
        </button>
      </div>
      <p aria-live="polite" className={cn("m-0 mt-1.5 min-h-[1lh] text-center text-[12px] text-muted", !player.audioFailed && "sr-only")}>
        {status}
      </p>
    </div>
  );
}
