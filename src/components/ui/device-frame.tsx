import { BatteryFull, Signal, Wifi } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/cn";

/**
 * The phone's width on each screen, as --wf-phone. Both hero phones (the call
 * and the texts) use it, so switching between them never moves the page.
 */
export const DEVICE_WIDTH =
  "[--wf-phone:min(100%,300px)] sm:[--wf-phone:312px] lg:[--wf-phone:316px] xl:[--wf-phone:324px]";

/**
 * A phone, drawn plainly: a thin metal band, a black bezel, the screen and
 * the home bar. No glass sheen or glow, so what is on the screen is what the
 * eye goes to. Shared by the hero's call phone and SMS phone; each draws its
 * own screen inside.
 *
 * `label` names the screen for assistive technology when the screen is the
 * content (the SMS thread); without it the screen is decoration, and the
 * phone provides its own text for screen readers (the call).
 */
export function DeviceFrame({
  children,
  label,
  screenRef,
  screenClassName,
  darkScreen,
}: {
  children: ReactNode;
  label?: string;
  screenRef?: Ref<HTMLDivElement>;
  screenClassName?: string;
  /** The screen is dark at the moment: the home bar turns light. */
  darkScreen: boolean;
}) {
  return (
    // HeroEntrance settles this element into place (data-motion="phone").
    <div data-motion="phone" className="relative w-[var(--wf-phone)] shrink-0">
      <span aria-hidden className="tc-device-key top-[112px] -left-[2px] h-8" />
      <span
        aria-hidden
        className="tc-device-key top-[160px] -left-[2px] h-14"
      />
      <span
        aria-hidden
        className="tc-device-key top-[146px] -right-[2px] h-20"
      />

      <div className="tc-device rounded-[52px] p-[2px]">
        <div className="rounded-[50px] bg-[#05080c] p-[8px]">
          <div
            ref={screenRef}
            role={label ? "group" : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : true}
            className={cn(
              "relative isolate flex aspect-[9/19] flex-col overflow-hidden rounded-[42px] sm:aspect-[9/17.6]",
              screenClassName,
            )}
          >
            {children}
            <span
              aria-hidden
              className={cn(
                "absolute bottom-2 left-1/2 z-50 h-[4px] w-[34%] -translate-x-1/2 rounded-full transition-colors duration-500",
                darkScreen ? "bg-white/70" : "bg-navy/75",
              )}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/** The phone's status bar: clock, the camera island, signal, Wi-Fi, battery. */
export function DeviceStatusBar({
  time,
  dark,
}: {
  time: string;
  dark: boolean;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative z-50 flex h-[46px] shrink-0 items-center justify-between px-7 pt-1 text-[13px] font-semibold tabular-nums transition-colors duration-500",
        dark ? "text-white" : "text-heading",
      )}
    >
      <span>{time}</span>
      <span className="absolute top-[11px] left-1/2 h-[24px] w-[88px] -translate-x-1/2 rounded-full bg-[#05080c]" />
      <span className="flex items-center gap-1">
        <Signal className="h-3.5 w-3.5" strokeWidth={2.4} />
        <Wifi className="h-3.5 w-3.5" strokeWidth={2.4} />
        <BatteryFull className="h-4 w-4" strokeWidth={2} />
      </span>
    </div>
  );
}
