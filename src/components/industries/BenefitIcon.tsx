import type { BenefitIconId } from "@/content/industries/types";

/**
 * Line icons for the benefit cards, drawn on a 24px grid. `tc-draw-icon`
 * (globals.css) draws the strokes when the card scrolls in and again on hover.
 */
const ICONS: Record<BenefitIconId, string> = {
  languages: "M4 5h10v8H8l-4 3z M14 9h6v10l-3.5-3H11v-3",
  address: "M12 21s7-6 7-11.5A7 7 0 0 0 5 9.500C5 15 12 21 12 21z M12 7.200a2.400 2.400 0 1 0 0 4.800 2.400 2.400 0 0 0 0-4.800",
  urgent: "M12 4 3 19.500h18z M12 10v4.500 M12 17v.1",
  followUp: "M4 11a8 8 0 0 1 14-4.500L20 9 M20 4v5h-5 M20 13a8 8 0 0 1-14 4.500L4 15 M4 20v-5h5",
  alert: "M6 17V10.500a6 6 0 0 1 12 0V17l1.500 1.500h-15z M10 21h4",
  calendar: "M4 6h16v14H4z M4 10.500h16 M8 3.500V8 M16 3.500V8 M9 15l2.200 2.200L15.500 13",
  same: "M5 9h14 M5 15h14",
  shield: "M12 3.500 5 6v6c0 4.500 3 7 7 8.500 4-1.500 7-4 7-8.500V6z M9 12l2.200 2.200L15 10",
  note: "M6 3.500h9l4 4V20.500H6z M15 3.500v4h4 M9 12h7 M9 16h5",
  text: "M4 5h16v11H10l-4 4v-4H4z M8 9h8 M8 12.500h5",
};

export function BenefitIcon({ id, dark = false }: { id: BenefitIconId; dark?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`tc-draw-icon grid h-12 w-12 place-items-center rounded-[var(--radius-md)] border ${
        dark ? "border-white/15 text-orange-dark" : "border-[rgb(var(--ink-rgb)/0.12)] text-ember-text"
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        width="24"
        height="24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
      >
        <path pathLength={1} d={ICONS[id]} />
      </svg>
    </span>
  );
}
