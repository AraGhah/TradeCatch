import type { OutcomeKind } from "@/content/industries/types";

/**
 * The status of an outcome, said in words and shown with a distinct shape
 * (check, clock, person) so colour is never the only signal.
 */
const STYLES: Record<OutcomeKind, string> = {
  confirmed: "border-signal-text/30 bg-[rgb(47_158_104/0.1)] text-signal-text",
  requested: "border-ember-text/30 bg-[rgb(228_118_43/0.1)] text-ember-text",
  handled: "border-signal-text/30 bg-[rgb(47_158_104/0.1)] text-signal-text",
  humanFollowUp: "border-[rgb(var(--ink-rgb)/0.2)] bg-[rgb(var(--ink-rgb)/0.05)] text-secondary",
};

const ON_DARK: Record<OutcomeKind, string> = {
  confirmed: "border-[#7fd6a8]/40 bg-[#7fd6a8]/10 text-[#9fe3bf]",
  requested: "border-orange/40 bg-orange/10 text-orange-dark",
  handled: "border-[#7fd6a8]/40 bg-[#7fd6a8]/10 text-[#9fe3bf]",
  humanFollowUp: "border-white/25 bg-white/[0.06] text-white/80",
};

function Glyph({ kind }: { kind: OutcomeKind }) {
  const common = {
    width: 12,
    height: 12,
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
  };
  if (kind === "confirmed")
    return (
      <svg {...common}>
        <path d="m3 8.5 3.2 3L13 4.5" />
      </svg>
    );
  if (kind === "handled")
    return (
      <svg {...common}>
        <path d="M2.5 3.500h11v7.500H7l-3 2.500V11H2.500z M5.500 7.200l1.700 1.600 3.300-3.200" />
      </svg>
    );
  if (kind === "requested")
    return (
      <svg {...common}>
        <circle cx="8" cy="8" r="6" />
        <path d="M8 4.8V8l2.2 1.6" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="8" cy="5.2" r="2.6" />
      <path d="M3 14c.6-2.8 2.6-4.2 5-4.2s4.4 1.4 5 4.2" />
    </svg>
  );
}

export function OutcomeBadge({
  kind,
  label,
  dark = false,
}: {
  kind: OutcomeKind;
  label: string;
  dark?: boolean;
}) {
  return (
    <span
      data-outcome={kind}
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] font-semibold leading-tight ${
        dark ? ON_DARK[kind] : STYLES[kind]
      }`}
    >
      <Glyph kind={kind} />
      <span className="min-w-0">{label}</span>
    </span>
  );
}
