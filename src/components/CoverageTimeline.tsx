import { CalendarClock, PhoneIncoming, PhoneMissed, UserRound } from "lucide-react";

type Kind = "ai" | "business" | "custom";

export type CoverageTimelineCopy = {
  title: string;
  intro: string;
  example: string;
  carrierNote: string;
  /** Under the bar, at 0, 9, 17 and 24 hours. */
  ticks: { start: string; open: string; close: string; end: string };
  legendLabel: string;
  legend: { ai: string; business: string; missed: string; custom: string };
  plans: {
    id: string;
    name: string;
    tagline: string;
    before: { kind: Kind; label: string };
    during: { kind: Kind; label: string; note: string };
    after: { kind: Kind; label: string };
    weekend: { kind: Kind; title: string; label: string };
  }[];
};

const TONE: Record<Kind, string> = {
  ai: "bg-navy text-white",
  business: "bg-orange text-navy",
  custom: "bg-paper text-heading border border-dashed border-[rgb(var(--ink-rgb)/0.45)]",
};
const ICON = { ai: PhoneIncoming, business: UserRound, custom: CalendarClock };

/** Share of the day: midnight to 9, 9 to 17, 17 to midnight. */
const COLUMNS = "sm:grid-cols-[9fr_8fr_7fr]";

function Block({ kind, time, label, note }: { kind: Kind; time: string; label: string; note?: string }) {
  const Icon = ICON[kind];
  return (
    <li className={`flex min-h-[72px] flex-col justify-center rounded-[var(--radius-md)] px-4 py-3 ${TONE[kind]}`}>
      <span className="text-[13px] leading-tight sm:sr-only">{time}</span>
      <span className="flex items-start gap-2 text-[15px] leading-[1.35] font-semibold">
        <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.1} />
        {label}
      </span>
      {note ? (
        <span className="mt-1 flex items-start gap-2 text-[14px] leading-[1.35]">
          <PhoneMissed aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.1} />
          {note}
        </span>
      ) : null}
    </li>
  );
}

/**
 * Who answers through one example day, plan by plan. A row of the day on wide
 * screens, a stacked list with written times on a phone; the same list either
 * way, so a screen reader hears it in order.
 */
export function CoverageTimeline({ copy }: { copy: CoverageTimelineCopy }) {
  const { ticks, legend } = copy;
  return (
    <section id="coverage" aria-labelledby="coverage-title" className="scroll-mt-28">
      <h2
        id="coverage-title"
        className="m-0 font-heading text-[clamp(26px,3vw,38px)] leading-[1.06] font-extrabold tracking-[-0.038em] text-heading"
      >
        {copy.title}
      </h2>
      <p className="mt-4 max-w-[46em] text-[16px] leading-[1.6] text-secondary">{copy.intro}</p>
      <p className="mt-2 text-[14px] font-semibold text-heading">{copy.example}</p>

      <div className="mt-7 flex flex-col gap-5">
        {copy.plans.map((plan) => {
          const Weekend = ICON[plan.weekend.kind];
          return (
            <div key={plan.id} className="tc-card p-5 sm:p-7">
              <h3 className="m-0 font-heading text-[20px] leading-[1.2] font-bold tracking-[-0.02em] text-heading">
                {plan.name}
              </h3>
              <p className="mt-1 text-[15px] text-secondary">{plan.tagline}</p>
              <ol className={`m-0 mt-5 grid list-none gap-1.5 p-0 ${COLUMNS}`}>
                <Block {...plan.before} time={`${ticks.start} - ${ticks.open}`} />
                <Block {...plan.during} time={`${ticks.open} - ${ticks.close}`} />
                <Block {...plan.after} time={`${ticks.close} - ${ticks.end}`} />
              </ol>
              <div
                aria-hidden
                className={`mt-1.5 hidden gap-1.5 text-[13px] text-muted sm:grid ${COLUMNS}`}
              >
                <span>{ticks.start}</span>
                <span>{ticks.open}</span>
                <span className="flex justify-between">
                  <span>{ticks.close}</span>
                  <span>{ticks.end}</span>
                </span>
              </div>
              <p className="mt-4 mb-0 flex items-start gap-2 border-t border-[rgb(var(--ink-rgb)/0.1)] pt-4 text-[15px] leading-[1.45] text-secondary">
                <Weekend aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-heading" strokeWidth={2.1} />
                <span>
                  <strong className="font-semibold text-heading">{plan.weekend.title}</strong>{" "}
                  {plan.weekend.label}
                </span>
              </p>
            </div>
          );
        })}
      </div>

      <ul
        aria-label={copy.legendLabel}
        className="m-0 mt-5 flex list-none flex-wrap gap-x-6 gap-y-2.5 p-0 text-[14px] text-secondary"
      >
        {(
          [
            ["ai", PhoneIncoming, "bg-navy text-white"],
            ["business", UserRound, "bg-orange text-navy"],
            ["missed", PhoneMissed, "bg-orange text-navy"],
            ["custom", CalendarClock, TONE.custom],
          ] as const
        ).map(([id, Icon, tone]) => (
          <li key={id} className="flex items-center gap-2">
            <span aria-hidden className={`flex h-6 w-6 items-center justify-center rounded ${tone}`}>
              <Icon className="h-3.5 w-3.5" strokeWidth={2.2} />
            </span>
            {legend[id]}
          </li>
        ))}
      </ul>
      <p className="mt-4 mb-0 text-[14px] leading-[1.5] text-muted">{copy.carrierNote}</p>
    </section>
  );
}
