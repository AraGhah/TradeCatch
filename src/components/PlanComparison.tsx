import {
  StaggerGroup,
  StaggerItem,
  StaggerPop,
} from "@/components/motion/StaggerGroup";

export type PlanComparisonValue = "y" | "n" | "p" | "l";

export type PlanComparisonData = {
  eyebrow: string;
  title: string;
  intro: string;
  featureLabel: string;
  columns: string[];
  includedLabel: string;
  notIncludedLabel: string;
  plannedLabel: string;
  /** Shown for Growth voice essentials that are not the full Plus set. */
  limitedLabel: string;
  rows: { feature: string; values: PlanComparisonValue[] }[];
  note: string;
};

/**
 * Upgrade-path table. Laid out as a real table so it stays readable with a
 * screen reader; the value columns are narrow enough to avoid horizontal
 * scrolling on a 320px viewport.
 */
export function PlanComparison({ data }: { data: PlanComparisonData }) {
  const labels = {
    y: data.includedLabel,
    n: data.notIncludedLabel,
    p: data.plannedLabel,
    l: data.limitedLabel,
  };

  return (
    <div>
      <p className="text-[13px] font-medium text-ember-text">{data.eyebrow}</p>
      <h2 className="mt-3 max-w-[16em] font-heading text-[clamp(26px,3vw,38px)] font-extrabold leading-[1.06] tracking-[-0.038em] text-heading">
        {data.title}
      </h2>
      <p className="mt-4 max-w-[46em] text-[16px] leading-[1.6] text-muted">
        {data.intro}
      </p>

      <table className="mt-9 w-full table-fixed border-collapse text-left">
        <caption className="sr-only">{data.title}</caption>
        <thead>
          <tr className="border-b border-[rgb(var(--ink-rgb)/0.16)]">
            <th
              scope="col"
              className="w-auto py-3 pr-3 align-bottom text-[12.5px] font-medium text-muted"
            >
              {data.featureLabel}
            </th>
            {data.columns.map((column, i) => (
              <th
                key={column}
                scope="col"
                // 68px fits "Professional" on one line at 11.5px (it needs
                // ~65px with the padding); at 52px it broke as "Profession/al".
                className={`w-[68px] py-3 pl-1 text-center align-bottom font-heading text-[11.5px] leading-[1.25] font-bold tracking-[-0.01em] break-words sm:w-[110px] sm:text-[14px] ${
                  i === data.columns.length - 1 ? "text-ember-text" : "text-heading"
                }`}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <StaggerGroup as="tbody" stagger={0.05}>
          {data.rows.map((row) => (
            <StaggerItem
              as="tr"
              from="left"
              key={row.feature}
              className="border-b border-[rgb(var(--ink-rgb)/0.08)] transition-colors duration-200 hover:bg-[rgb(var(--ink-rgb)/0.03)]"
            >
              <th
                scope="row"
                className="py-3.5 pr-3 text-[13.5px] leading-[1.45] font-medium text-secondary sm:text-[15px]"
              >
                {row.feature}
              </th>
              {row.values.map((value, i) => (
                <td
                  key={`${row.feature}-${data.columns[i]}`}
                  className="py-3.5 pl-1 text-center align-middle"
                >
                  <Mark value={value} label={labels[value]} />
                </td>
              ))}
            </StaggerItem>
          ))}
        </StaggerGroup>
      </table>

      <p className="mt-6 max-w-[54em] text-[13.5px] leading-[1.6] text-muted">
        {data.note}
      </p>
    </div>
  );
}

function Mark({ value, label }: { value: PlanComparisonValue; label: string }) {
  if (value === "y") {
    return (
      <StaggerPop className="inline-flex items-center justify-center text-[15px] font-bold text-signal-text">
        <span aria-hidden>✓</span>
        <span className="sr-only">{label}</span>
      </StaggerPop>
    );
  }

  if (value === "p" || value === "l") {
    return (
      <span className="inline-flex items-center justify-center font-mono text-[9px] leading-tight tracking-[0.04em] text-muted uppercase sm:text-[10px]">
        {label}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center justify-center text-[15px] text-[rgb(var(--ink-rgb)/0.28)]">
      <span aria-hidden>-</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
