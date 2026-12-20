import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { CallUi } from "@/components/call-demo/copy";
import { callDemoData } from "@/components/call-demo/data";
import { HeroCallChooser } from "@/components/call-demo/HeroCallChooser";
import { HeroDemoSwitch } from "@/components/call-demo/HeroDemoSwitch";
import { heroScenarios } from "@/components/call-demo/scenarios";
import {
  WorkflowPhone,
  type WorkflowPhoneCopy,
} from "@/components/ui/workflow-phone";

/**
 * What TradeCatch does, shown on a phone, two ways. First and by default, a
 * phone call: the receptionist answers, talks with the customer, checks the
 * calendar and books the job (or, before booking is verified, prepares the
 * request), and the call ends as a summary on the contractor's dashboard. Once
 * live transfer is switched on, the visitor can also pick a second call, marked
 * Professional only, where the receptionist hands the caller to the owner
 * (`HERO_SCENARIOS`). It plays silently; the visitor can turn on the recording. Second, the text
 * follow-up that complements it: a call missed while the contractor is on a
 * job, texted back, followed to a visit and a notification.
 *
 * Everything is an illustration with a fictional business; the recordings
 * are generated from the same script as the captions. Strings are resolved
 * here, on the server, so the client players need no message namespace, and
 * the launch flags decide what the call and the texts promise.
 */
export function TradeCatchProductPreview({
  className,
  showScheduling = false,
  showTransfer = false,
  showCaption = false,
}: {
  className?: string;
  /** Pass the operator's launch flag: booking is advertised only once verified. */
  showScheduling?: boolean;
  /** Pass the operator's call-transfer launch flag. Off at launch. */
  showTransfer?: boolean;
  /** The headline and line under the phone, for places that have none of their own. */
  showCaption?: boolean;
}) {
  const t = useTranslations("productPreview");
  const c = useTranslations("callDemo");
  const locale = useLocale();
  const ui = c.raw("ui") as CallUi;
  const flags = { booking: showScheduling, transfer: showTransfer };
  // One entry per call the visitor may pick (the transfer call only once the
  // operator has switched live transfer on), each labelled, with the plan it
  // needs when that is Professional.
  const calls = heroScenarios(flags).map((s) => ({
    id: s.id,
    label: ui.scenarios[s.label],
    badge: s.professional ? ui.professionalOnly : undefined,
    data: callDemoData((key) => c.raw(key), locale, s.id, flags),
  }));

  // Booking is promised only once the operator has verified scheduling.
  // Before that, the same conversation ends with a request the owner
  // confirms, which is what the product does in that mode.
  const booked = showScheduling;
  const copy: WorkflowPhoneCopy = {
    screenLabel: booked ? t("screenLabelBooked") : t("screenLabelRequest"),
    busy: t("busy"),
    incoming: t("incoming"),
    line: t("line"),
    customer: t("customer"),
    service: t("service"),
    decline: t("decline"),
    answer: t("answer"),
    missed: t("missed"),
    textingBack: t("textingBack"),
    auto: t("auto"),
    sms1: t("sms1"),
    sms2: t("sms2"),
    sms3: t("sms3"),
    sms4: t("sms4"),
    sms5: booked ? t("sms5Booked") : t("sms5Request"),
    sms6: t("sms6"),
    sms7: booked ? t("sms7Booked") : t("sms7Request"),
    cardTitle: booked ? t("calTitle") : t("reqTitle"),
    cardWorking: booked ? t("calWorking") : t("reqWorking"),
    cardFound: booked ? t("calFound") : t("reqDone"),
    cardDone: booked ? t("calDone") : t("reqDone"),
    chips: booked
      ? [t("slotWed"), t("slotThu"), t("slotFri")]
      : [t("reqService"), t("reqName"), t("reqAddress")],
    slotBusy: t("slotBusy"),
    notifyApp: t("notifyApp"),
    notifyNow: t("notifyNow"),
    notifyTitle: booked ? t("notifyBookedTitle") : t("notifyRequestTitle"),
    notifyBody: booked ? t("notifyBookedBody") : t("notifyRequestBody"),
    resultFrom: t("resultFrom"),
    resultTo: booked ? t("resultBooked") : t("resultRequest"),
    resultNote: t("resultNote"),
    composer: t("composer"),
    noticeLeft: t("noticeLeft"),
    noticeRight: booked ? t("noticeBooked") : t("noticeRequest"),
    pause: t("pause"),
    play: t("play"),
  };

  return (
    <figure
      aria-label={t("label")}
      className={cn(
        "relative isolate m-0 overflow-hidden rounded-[var(--radius-xl)] border border-[rgb(var(--ink-rgb)/0.12)] bg-paper-deep/55 px-3 pt-4 pb-3 sm:px-6",
        className,
      )}
    >
      {/* Drafting grid, faded toward the edges, and a warm glow behind the phone. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 [background-image:linear-gradient(to_right,rgb(var(--ink-rgb)/0.055)_1px,transparent_1px),linear-gradient(to_bottom,rgb(var(--ink-rgb)/0.055)_1px,transparent_1px)] [background-size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,#000,transparent_78%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 h-[70%] w-[70%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange/15 blur-3xl"
      />

      <HeroDemoSwitch
        label={ui.workflowLabel}
        tabs={[ui.tabCall, ui.tabSms]}
        notes={[ui.example, ui.exampleSms]}
        call={<HeroCallChooser label={ui.scenarioLabel} options={calls} ui={ui} />}
        sms={<WorkflowPhone copy={copy} booked={booked} />}
      />

      {showCaption ? (
        <figcaption className="mx-auto mt-4 max-w-sm pb-2 text-center">
          <span className="block font-heading text-[clamp(22px,2vw,28px)] font-extrabold tracking-[-0.03em] text-heading">
            {t("captionTitle")}
          </span>
          <span className="mt-2 block text-[15px] leading-[1.55] text-secondary">
            {t("captionBody")}
          </span>
        </figcaption>
      ) : null}
    </figure>
  );
}
