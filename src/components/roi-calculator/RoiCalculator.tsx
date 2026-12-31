"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createTranslator } from "next-intl";
import { CTAButton } from "@/components/CTAButton";
import { trackEvent } from "@/lib/analytics";
import { priceLocale } from "@/lib/plans";
import {
  ROI_EXAMPLE_INPUT,
  ROI_LIMITS,
  calculateRoi,
  checkRoiField,
  clampToLimits,
  formatRoiMoney,
  formatRoiNumber,
  type RoiFieldCheck,
  type RoiInput,
  type RoiNumericField,
  type RoiPlanPrice,
  type RoiResult,
} from "@/lib/roi-calculator";
import type en from "@/messages/en.json";

/** The `roiCalculator` message namespace, resolved on the server and passed in. */
export type RoiCalculatorMessages = (typeof en)["roiCalculator"];

export type RoiCalculatorPlanOption = RoiPlanPrice & { name: string };

export type RoiCalculatorProps = {
  locale: string;
  messages: RoiCalculatorMessages;
  /** Plans with their catalog prices, in display order. */
  plans: RoiCalculatorPlanOption[];
  /** "full" for the pricing page and the standalone page; "compact" for a section of another page. */
  variant?: "full" | "compact";
  /** Where the calculator sits, for the aggregate "calculator used" event only. */
  placement?: string;
  /** An industry page can start the job value at its own example. Still labelled as an example. */
  defaultAverageJobValue?: number;
  /** Optional industry slug, sent with the aggregate event; never with any entered value. */
  industryId?: string;
  defaultPlanId?: string;
  /** Heading level of the calculator's own panel titles (h3 under a section h2 by default). */
  headingLevel?: 2 | 3;
};

const FIELD_ORDER: readonly RoiNumericField[] = [
  "missedCallsPerMonth",
  "eligibleLeadRatePct",
  "conversionRatePct",
  "averageJobValue",
  "contributionMarginPct",
];

type FieldKind = "count" | "percent" | "money" | "months";

const FIELD_KIND: Record<RoiNumericField, FieldKind> = {
  missedCallsPerMonth: "count",
  eligibleLeadRatePct: "percent",
  conversionRatePct: "percent",
  averageJobValue: "money",
  contributionMarginPct: "percent",
  setupAmortizationMonths: "months",
};

/** Seconds of quiet before the screen-reader summary is refreshed. */
const ANNOUNCE_DELAY_MS = 900;

function initialValues(
  defaultAverageJobValue: number | undefined,
): Record<RoiNumericField, number> {
  const base = { ...ROI_EXAMPLE_INPUT };
  if (
    typeof defaultAverageJobValue === "number" &&
    Number.isFinite(defaultAverageJobValue)
  ) {
    base.averageJobValue = clampToLimits(
      "averageJobValue",
      defaultAverageJobValue,
    );
  }
  return {
    missedCallsPerMonth: base.missedCallsPerMonth,
    eligibleLeadRatePct: base.eligibleLeadRatePct,
    conversionRatePct: base.conversionRatePct,
    averageJobValue: base.averageJobValue,
    contributionMarginPct: base.contributionMarginPct,
    setupAmortizationMonths: base.setupAmortizationMonths,
  };
}

/** True when the locale writes the currency symbol before the amount ("$400" vs "400 $"). */
function currencyBefore(locale: string): boolean {
  const parts = new Intl.NumberFormat(priceLocale(locale), {
    style: "currency",
    currency: "CAD",
    currencyDisplay: "narrowSymbol",
  }).formatToParts(1);
  return (
    parts.findIndex((p) => p.type === "currency") <
    parts.findIndex((p) => p.type === "integer")
  );
}

export function RoiCalculator({
  locale,
  messages,
  plans,
  variant = "full",
  placement = "page",
  defaultAverageJobValue,
  industryId,
  defaultPlanId,
  headingLevel = 3,
}: RoiCalculatorProps) {
  const t = useMemo(
    () =>
      createTranslator({
        locale: priceLocale(locale),
        messages: { roiCalculator: messages },
        namespace: "roiCalculator",
      }),
    [locale, messages],
  );
  const uid = useId();
  const compact = variant === "compact";
  const Heading = headingLevel === 2 ? "h2" : "h3";

  const initial = useMemo(
    () => initialValues(defaultAverageJobValue),
    [defaultAverageJobValue],
  );
  const [raw, setRaw] = useState<Record<RoiNumericField, string>>(() => {
    const out = {} as Record<RoiNumericField, string>;
    for (const field of Object.keys(initial) as RoiNumericField[]) {
      out[field] = formatRoiNumber(initial[field], locale);
    }
    return out;
  });
  // The slider shows the last valid value while the typed field is being corrected.
  const [lastValid, setLastValid] = useState(initial);
  const [planId, setPlanId] = useState(
    plans.find((p) => p.id === defaultPlanId)?.id ?? plans[0]?.id ?? "",
  );
  const [includeSetupFee, setIncludeSetupFee] = useState(
    ROI_EXAMPLE_INPUT.includeSetupFee,
  );
  const plan = plans.find((p) => p.id === planId) ?? plans[0];

  const checks = useMemo(() => {
    const out = {} as Record<RoiNumericField, RoiFieldCheck>;
    for (const field of Object.keys(raw) as RoiNumericField[]) {
      out[field] = checkRoiField(field, raw[field]);
    }
    return out;
  }, [raw]);

  const invalidFields = (Object.keys(checks) as RoiNumericField[]).filter(
    (field) =>
      !checks[field].ok &&
      (field !== "setupAmortizationMonths" || includeSetupFee),
  );

  const blocked = invalidFields.length > 0;
  const result: RoiResult | null = useMemo(() => {
    if (!plan || blocked) return null;
    const value = (field: RoiNumericField) => {
      const check = checks[field];
      return check.ok ? check.value : lastValid[field];
    };
    const input: RoiInput = {
      missedCallsPerMonth: value("missedCallsPerMonth"),
      eligibleLeadRatePct: value("eligibleLeadRatePct"),
      conversionRatePct: value("conversionRatePct"),
      averageJobValue: value("averageJobValue"),
      contributionMarginPct: value("contributionMarginPct"),
      includeSetupFee,
      setupAmortizationMonths: value("setupAmortizationMonths"),
    };
    return calculateRoi(input, plan);
  }, [checks, lastValid, includeSetupFee, plan, blocked]);

  /* ---------------------------------------------------------------------- */
  /* Aggregate usage event: once, on the first change, with no entered value */
  /* ---------------------------------------------------------------------- */
  const interacted = useRef(false);
  const markInteracted = () => {
    if (interacted.current) return;
    interacted.current = true;
    trackEvent("roi_calculator_used", {
      placement,
      ...(industryId ? { industry: industryId } : {}),
    });
  };

  const setField = (field: RoiNumericField, next: string) => {
    markInteracted();
    setRaw((prev) => ({ ...prev, [field]: next }));
    const check = checkRoiField(field, next);
    if (check.ok) setLastValid((prev) => ({ ...prev, [field]: check.value }));
  };

  const setFromSlider = (field: RoiNumericField, value: number) => {
    markInteracted();
    setRaw((prev) => ({ ...prev, [field]: formatRoiNumber(value, locale) }));
    setLastValid((prev) => ({ ...prev, [field]: value }));
  };

  /* ---------------------------------------------------------------------- */
  /* Formatting                                                              */
  /* ---------------------------------------------------------------------- */
  const money = (amount: number) => formatRoiMoney(amount, locale);
  const exactMoney = (amount: number) => formatRoiMoney(amount, locale, 2);
  const symbolFirst = useMemo(() => currencyBefore(locale), [locale]);
  const fieldNumber = (n: number) =>
    formatRoiNumber(n, locale, { grouping: true });

  const netLabel = (outcome: RoiResult["outcome"]) =>
    outcome === "gain"
      ? t("results.netGain")
      : outcome === "loss"
        ? t("results.netLoss")
        : t("results.netEven");

  /* ---------------------------------------------------------------------- */
  /* Polite, debounced screen-reader summary (never on first render)         */
  /* ---------------------------------------------------------------------- */
  const summary = result
    ? t("results.announce", {
        net: netLabel(result.outcome),
        amount: money(Math.abs(result.monthly.net)),
        contribution: money(result.monthly.contribution),
        cost: money(result.monthly.planCost),
      })
    : t("results.invalidState", { count: invalidFields.length });
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    if (!interacted.current) return;
    const timer = window.setTimeout(
      () => setAnnouncement(summary),
      ANNOUNCE_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [summary]);

  const errorText = (field: RoiNumericField): string | null => {
    const check = checks[field];
    if (check.ok) return null;
    const limits = ROI_LIMITS[field];
    if (check.reason === "range") {
      return t("errors.range", {
        min: fieldNumber(limits.min),
        max: fieldNumber(limits.max),
      });
    }
    return t(`errors.${check.reason}`);
  };

  const valueText = (field: RoiNumericField, value: number) => {
    const kind = FIELD_KIND[field];
    if (kind === "money") return money(value);
    if (kind === "percent") return `${fieldNumber(value)} %`;
    return `${fieldNumber(value)} ${t(`fields.${field}.unit`)}`;
  };

  const renderField = (field: RoiNumericField, disabled = false) => {
    const kind = FIELD_KIND[field];
    const adornment =
      kind === "money"
        ? "$"
        : kind === "percent"
          ? "%"
          : t(`fields.${field}.unit`);
    return (
      <RangeField
        key={field}
        id={`${uid}-${field}`}
        label={t(`fields.${field}.label`)}
        help={t(`fields.${field}.help`)}
        unit={t(`fields.${field}.unit`)}
        prefix={kind === "money" && symbolFirst ? adornment : undefined}
        suffix={kind === "money" && symbolFirst ? undefined : adornment}
        raw={raw[field]}
        sliderValue={lastValid[field]}
        valueText={valueText(field, lastValid[field])}
        limits={ROI_LIMITS[field]}
        error={disabled ? null : errorText(field)}
        disabled={disabled}
        onRawChange={(next) => setField(field, next)}
        onSliderChange={(value) => setFromSlider(field, value)}
        compact={compact}
      />
    );
  };

  /* ---------------------------------------------------------------------- */
  /* Layout                                                                  */
  /* ---------------------------------------------------------------------- */
  const inputsPanel = (
    <div
      className={`rounded-[var(--radius-lg)] border border-[rgb(var(--ink-rgb)/0.12)] bg-surface shadow-[0_1px_0_rgb(var(--ink-rgb)/0.04)] ${
        compact ? "p-5 sm:p-6" : "p-5 sm:p-7"
      }`}
    >
      <Heading className="font-heading text-[19px] font-bold tracking-[-0.02em] text-heading">
        {t("inputsTitle")}
      </Heading>
      <p className="mt-1.5 text-[13.5px] leading-[1.5] text-muted">
        {t("examplesNote")}
      </p>

      <div className={`mt-5 flex flex-col ${compact ? "gap-5" : "gap-6"}`}>
        {FIELD_ORDER.map((field) => renderField(field))}
      </div>

      <fieldset className="mt-7 min-w-0 border-t border-[rgb(var(--ink-rgb)/0.1)] pt-6">
        <legend className="float-left w-full text-[14.5px] font-semibold text-heading">
          {t("planLegend")}
        </legend>
        <div className="clear-both grid gap-2.5 pt-3 sm:grid-cols-2">
          {plans.map((option) => {
            const checked = option.id === planId;
            return (
              <label
                key={option.id}
                className={`relative flex cursor-pointer flex-col gap-1 rounded-[var(--radius-md)] border-[1.5px] px-4 py-3.5 transition-colors duration-200 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-orange ${
                  checked
                    ? "border-navy bg-paper-hover"
                    : "border-[rgb(var(--ink-rgb)/0.16)] bg-surface hover:border-[rgb(var(--ink-rgb)/0.4)]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name={`${uid}-plan`}
                    value={option.id}
                    checked={checked}
                    onChange={() => {
                      markInteracted();
                      setPlanId(option.id);
                    }}
                    className="h-[18px] w-[18px] shrink-0 accent-navy focus-visible:outline-none"
                  />
                  <span className="font-heading text-[16px] font-bold tracking-[-0.015em] text-heading">
                    {option.name}
                  </span>
                </span>
                <span className="pl-[28px] text-[13px] leading-[1.45] text-muted">
                  {t("planOption", {
                    monthly: exactMoney(option.monthly),
                    setup: exactMoney(option.setup),
                  })}
                </span>
                <span className="pl-[28px] text-[13px] leading-[1.45] text-muted">
                  {t(`planPosition.${option.id as "essential" | "professional"}`)}
                </span>
              </label>
            );
          })}
        </div>

        <label className="mt-5 flex cursor-pointer items-start gap-3 text-[14.5px] leading-[1.45] text-heading">
          <input
            type="checkbox"
            checked={includeSetupFee}
            onChange={(event) => {
              markInteracted();
              setIncludeSetupFee(event.currentTarget.checked);
            }}
            className="mt-[2px] h-[18px] w-[18px] shrink-0 accent-navy"
          />
          <span>
            {t("setupToggle", { setup: exactMoney(plan?.setup ?? 0) })}
          </span>
        </label>
        <div
          className={`mt-4 transition-opacity duration-200 motion-reduce:transition-none ${
            includeSetupFee ? "" : "opacity-55"
          }`}
        >
          {renderField("setupAmortizationMonths", !includeSetupFee)}
        </div>
      </fieldset>
    </div>
  );

  const resultsPanel = (
    <div
      className={`rounded-[var(--radius-lg)] bg-navy text-white shadow-[var(--shadow-ink-panel)] ${
        compact ? "p-5 sm:p-6" : "p-5 sm:p-7"
      } ${compact ? "" : "lg:sticky lg:top-24"}`}
      data-testid="roi-results"
    >
      <Heading className="font-heading text-[19px] font-bold tracking-[-0.02em] text-white">
        {t("results.title")}
      </Heading>

      {result ? (
        <Results
          result={result}
          t={t}
          money={money}
          exactMoney={exactMoney}
          planName={plan?.name ?? ""}
          locale={locale}
        />
      ) : (
        <p
          className="mt-5 rounded-[var(--radius-md)] border border-white/20 bg-white/[0.04] px-4 py-3.5 text-[14.5px] leading-[1.55] text-white/85"
          data-testid="roi-invalid"
        >
          {t("results.invalidState", { count: invalidFields.length })}
        </p>
      )}

      <div className="mt-7 border-t border-white/12 pt-6">
        <p className="font-heading text-[16.5px] font-bold tracking-[-0.015em] text-white">
          {t("ctaTitle")}
        </p>
        <p className="mt-1.5 text-[14px] leading-[1.55] text-white/70">
          {t("ctaBody")}
        </p>
        <CTAButton
          href={{
            pathname: "/book-audit",
            query: plan ? { plan: plan.id } : {},
          }}
          variant="ember"
          size="md"
          className="mt-4 w-full sm:w-auto"
        >
          {t("cta")}
        </CTAButton>
      </div>
    </div>
  );

  const assumptions = t.raw("assumptions") as string[];
  const assumptionsList = (
    <ol className="m-0 grid list-none gap-x-8 gap-y-2.5 p-0 text-[13.5px] leading-[1.55] text-secondary md:grid-cols-2">
      {assumptions.map((line, i) => (
        <li key={line} className="flex gap-3">
          <span
            aria-hidden
            className="w-4 shrink-0 font-mono text-[11.5px] leading-[1.9] text-muted tabular-nums"
          >
            {i + 1}
          </span>
          <span>{line}</span>
        </li>
      ))}
    </ol>
  );

  return (
    <div data-roi-calculator={variant} data-industry={industryId}>
      <div
        className={`grid grid-cols-1 items-start gap-5 ${
          compact
            ? "md:grid-cols-2"
            : "lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-7"
        }`}
      >
        {inputsPanel}
        {resultsPanel}
      </div>

      <div
        className={`border-t border-[rgb(var(--ink-rgb)/0.12)] ${compact ? "mt-6 pt-5" : "mt-9 pt-7"}`}
      >
        {compact ? (
          <details className="group">
            <summary className="cursor-pointer text-[14.5px] font-semibold text-heading">
              {t("assumptionsTitle")}
            </summary>
            <div className="mt-4">{assumptionsList}</div>
          </details>
        ) : (
          <>
            <Heading className="mb-4 font-heading text-[17px] font-bold tracking-[-0.015em] text-heading">
              {t("assumptionsTitle")}
            </Heading>
            {assumptionsList}
          </>
        )}
        <p className="mt-5 max-w-[60em] text-[13.5px] leading-[1.6] font-medium text-heading">
          {t("disclaimer")}
        </p>
        <p className="mt-2 max-w-[60em] text-[13px] leading-[1.6] text-muted">
          {t("privacyNote")}
        </p>
      </div>

      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {announcement}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Results                                                                    */
/* -------------------------------------------------------------------------- */

type Translate = ReturnType<
  typeof createTranslator<
    { roiCalculator: RoiCalculatorMessages },
    "roiCalculator"
  >
>;

function Results({
  result,
  t,
  money,
  exactMoney,
  planName,
  locale,
}: {
  result: RoiResult;
  t: Translate;
  money: (n: number) => string;
  exactMoney: (n: number) => string;
  planName: string;
  locale: string;
}) {
  const { monthly, annual, outcome, planCost, breakEvenJobsPerMonth } = result;
  const net = monthly.net;
  const label =
    outcome === "gain"
      ? t("results.netGain")
      : outcome === "loss"
        ? t("results.netLoss")
        : t("results.netEven");
  const note =
    outcome === "gain"
      ? t("results.netGainNote")
      : outcome === "loss"
        ? t("results.netLossNote")
        : t("results.netEvenNote");
  const jobs = (n: number) =>
    formatRoiNumber(n, locale, { maxFractionDigits: 1, grouping: true });

  const scale = Math.max(monthly.contribution, monthly.planCost);
  const width = (n: number) =>
    scale > 0 ? `${Math.min(100, (n / scale) * 100).toFixed(2)}%` : "0%";
  const gap = Math.abs(monthly.contribution - monthly.planCost);
  const gapCents = Math.round((monthly.contribution - monthly.planCost) * 100);
  const compareSentence =
    gapCents > 0
      ? t("results.compareGain", { amount: money(gap) })
      : gapCents < 0
        ? t("results.compareLoss", { amount: money(gap) })
        : t("results.compareEven");

  const rows: {
    key: string;
    label: string;
    month: string;
    year: string;
    strong?: boolean;
  }[] = [
    {
      key: "jobs",
      label: t("results.rows.jobs"),
      month: jobs(monthly.jobs),
      year: jobs(annual.jobs),
    },
    {
      key: "revenue",
      label: t("results.rows.revenue"),
      month: money(monthly.revenue),
      year: money(annual.revenue),
    },
    {
      key: "contribution",
      label: t("results.rows.contribution"),
      month: money(monthly.contribution),
      year: money(annual.contribution),
    },
    {
      key: "planCost",
      label: t("results.rows.planCost"),
      month: money(monthly.planCost),
      year: money(annual.planCost),
    },
    {
      key: "net",
      label: t("results.rows.net"),
      month: money(monthly.net),
      year: money(annual.net),
      strong: true,
    },
  ];

  return (
    <>
      {monthly.jobs === 0 ? (
        <p
          className="mt-5 rounded-[var(--radius-md)] border border-white/20 bg-white/[0.04] px-4 py-3.5 text-[14.5px] leading-[1.55] text-white/85"
          data-testid="roi-zero"
        >
          {t("results.zeroState")}
        </p>
      ) : null}

      <div className="mt-5" data-testid="roi-net" data-outcome={outcome}>
        <p className="text-[14px] font-medium text-white/72">{label}</p>
        <p className="mt-1 font-heading text-[clamp(40px,5.4vw,58px)] leading-none font-extrabold tracking-[-0.045em] text-white tabular-nums">
          {outcome === "loss" ? <span aria-hidden>−</span> : null}
          {money(Math.abs(net))}
        </p>
        <p className="mt-2.5 text-[14px] text-white/72 tabular-nums">
          {t("results.perYear", { amount: money(annual.net) })}
        </p>
        <p className="mt-3 text-[13.5px] leading-[1.55] text-white/62">
          {note}
        </p>
      </div>

      <figure className="mt-6 rounded-[var(--radius-md)] border border-white/12 p-4">
        <figcaption className="text-[12.5px] font-medium text-white/62">
          {t("results.compareTitle")}
        </figcaption>
        <div className="mt-3.5 flex flex-col gap-3.5">
          <Bar
            label={t("results.compareContribution")}
            value={money(monthly.contribution)}
            width={width(monthly.contribution)}
            className="bg-orange"
          />
          <Bar
            label={t("results.comparePlanCost")}
            value={money(monthly.planCost)}
            width={width(monthly.planCost)}
            className="bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.75)_0_6px,rgb(255_255_255/0.45)_6px_10px)]"
          />
        </div>
        <p
          className="mt-3.5 text-[13.5px] leading-[1.5] font-medium text-white"
          data-testid="roi-compare"
        >
          {compareSentence}
        </p>
      </figure>

      <p
        className="mt-5 text-[14px] leading-[1.55] text-white/85"
        data-testid="roi-break-even"
      >
        {breakEvenJobsPerMonth === null ? (
          t("results.breakEvenUnreachable", { amount: money(0) })
        ) : (
          <>
            {t("results.breakEven", { jobs: breakEvenJobsPerMonth })}{" "}
            <span className="text-white/62">
              {t("results.breakEvenCompare", { jobs: jobs(monthly.jobs) })}
            </span>
          </>
        )}
      </p>

      <table className="mt-6 w-full border-collapse text-left text-[13.5px] tabular-nums">
        <caption className="sr-only">{t("results.tableCaption")}</caption>
        <thead>
          <tr className="border-b border-white/15 text-[12px] text-white/60">
            <th scope="col" className="py-2 pr-2 font-medium">
              <span className="sr-only">{t("results.measure")}</span>
            </th>
            <th
              scope="col"
              className="w-[26%] py-2 pl-2 text-right font-medium"
            >
              {t("results.perMonthColumn")}
            </th>
            <th
              scope="col"
              className="w-[26%] py-2 pl-2 text-right font-medium"
            >
              {t("results.perYearColumn")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.key}
              className={`border-b border-white/[0.08] ${row.strong ? "font-semibold text-white" : "text-white/80"}`}
            >
              <th
                scope="row"
                className="py-2.5 pr-2 font-[inherit] leading-[1.35]"
              >
                {row.label}
              </th>
              <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                {row.month}
              </td>
              <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                {row.year}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mt-4 text-[12.5px] leading-[1.55] text-white/60">
        {planCost.amortizedSetup > 0
          ? t("results.planCostWithSetup", {
              plan: planName,
              monthly: exactMoney(planCost.monthlyFee),
              setup: exactMoney(result.plan.setup),
              months: result.input.setupAmortizationMonths,
              amortized: exactMoney(planCost.amortizedSetup),
            })
          : t("results.planCostPlain", {
              plan: planName,
              monthly: exactMoney(planCost.monthlyFee),
            })}
      </p>
    </>
  );
}

function Bar({
  label,
  value,
  width,
  className,
}: {
  label: string;
  value: string;
  width: string;
  className: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="text-white/78">{label}</span>
        <span className="font-semibold text-white tabular-nums">{value}</span>
      </div>
      <div
        aria-hidden
        className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/[0.08]"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none ${className}`}
          style={{ width }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Slider + typed field                                                       */
/* -------------------------------------------------------------------------- */

function RangeField({
  id,
  label,
  help,
  unit,
  prefix,
  suffix,
  raw,
  sliderValue,
  valueText,
  limits,
  error,
  disabled,
  onRawChange,
  onSliderChange,
  compact,
}: {
  id: string;
  label: string;
  help: string;
  unit: string;
  prefix?: ReactNode;
  suffix?: ReactNode;
  raw: string;
  sliderValue: number;
  valueText: string;
  limits: { min: number; max: number; step: number };
  error: string | null;
  disabled: boolean;
  onRawChange: (raw: string) => void;
  onSliderChange: (value: number) => void;
  compact: boolean;
}) {
  const labelId = `${id}-label`;
  const helpId = `${id}-help`;
  const unitId = `${id}-unit`;
  const errorId = `${id}-error`;
  const describedBy = [unitId, helpId, error ? errorId : null]
    .filter(Boolean)
    .join(" ");
  const span = limits.max - limits.min;
  const fill = span > 0 ? ((sliderValue - limits.min) / span) * 100 : 0;

  return (
    <div>
      <label
        id={labelId}
        htmlFor={`${id}-input`}
        className="block text-[14.5px] leading-[1.35] font-semibold text-heading"
      >
        {label}
      </label>
      <span id={unitId} className="sr-only">
        {unit}
      </span>
      <div className="mt-2.5 flex items-center gap-4">
        <input
          type="range"
          min={limits.min}
          max={limits.max}
          step={limits.step}
          value={Math.min(limits.max, Math.max(limits.min, sliderValue))}
          disabled={disabled}
          aria-labelledby={labelId}
          aria-describedby={helpId}
          aria-valuetext={valueText}
          onChange={(event) =>
            onSliderChange(Number(event.currentTarget.value))
          }
          className="tc-cd-range min-w-0 flex-1 disabled:cursor-not-allowed"
          style={
            {
              "--p": `${Math.max(0, Math.min(100, fill)).toFixed(2)}%`,
            } as CSSProperties
          }
        />
        <div
          className={`flex h-11 w-[8.25rem] shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border-[1.5px] bg-surface px-3 transition-colors duration-200 focus-within:border-navy focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-orange ${
            error ? "border-red-700" : "border-[rgb(var(--ink-rgb)/0.4)]"
          } ${disabled ? "bg-paper" : ""}`}
        >
          {prefix ? (
            <span aria-hidden className="text-[14px] text-muted">
              {prefix}
            </span>
          ) : null}
          <input
            id={`${id}-input`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            value={raw}
            disabled={disabled}
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
            onChange={(event) => onRawChange(event.currentTarget.value)}
            className="w-full min-w-0 bg-transparent text-right text-[15px] font-semibold text-heading tabular-nums outline-none disabled:cursor-not-allowed"
          />
          {suffix ? (
            <span
              aria-hidden
              className="max-w-[4.5rem] truncate text-[13px] text-muted"
            >
              {suffix}
            </span>
          ) : null}
        </div>
      </div>
      <p
        id={helpId}
        className={`text-[13px] leading-[1.5] text-muted ${compact ? "mt-1.5" : "mt-2"}`}
      >
        {help}
      </p>
      {error ? (
        <p
          id={errorId}
          className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-[1.45] font-medium text-red-800"
        >
          <span aria-hidden className="font-bold">
            !
          </span>
          {error}
        </p>
      ) : null}
    </div>
  );
}
