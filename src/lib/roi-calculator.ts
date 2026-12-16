/**
 * Missed-call opportunity calculator: the arithmetic only, no React and no I/O.
 *
 * Everything a visitor types stays in the browser. This module never reads a
 * plan price itself: the caller passes the plan's monthly fee and setup fee as
 * they come from the plan catalog (src/product/saas/plan-catalog.ts, which
 * reads src/lib/plans.ts), so the calculator cannot quote a stale price.
 *
 * The model, per month:
 *   jobs won      = missed calls x eligible share x conversion rate
 *   revenue       = jobs won x average job value   (gross, never shown as profit)
 *   contribution  = revenue x contribution margin  (what is left after job costs)
 *   plan cost     = monthly fee + setup fee / amortization months (setup optional)
 *   net           = contribution - plan cost
 *   break-even    = ceil(plan cost / contribution per job), or null when a job contributes nothing
 * Annual figures are the monthly figures x 12.
 */
import { formatPlanMoney, priceLocale } from "@/lib/plans";

export type RoiInput = {
  /** Calls the business misses in a month. */
  missedCallsPerMonth: number;
  /** Share of those calls that are real, serviceable job requests, in percent. */
  eligibleLeadRatePct: number;
  /** Share of eligible requests that become a paid job, in percent. */
  conversionRatePct: number;
  /** Average revenue of one job, CAD. */
  averageJobValue: number;
  /** Share of a job's revenue left after materials, labour and other job costs, in percent. */
  contributionMarginPct: number;
  /** Count the one-time setup fee in the monthly cost. */
  includeSetupFee: boolean;
  /** Months the setup fee is spread over when it is included. */
  setupAmortizationMonths: number;
};

/** A plan's price as the catalog states it, CAD. */
export type RoiPlanPrice = {
  id: string;
  monthly: number;
  setup: number;
};

export type RoiNumericField = Exclude<keyof RoiInput, "includeSetupFee">;

export type RoiFieldLimits = {
  min: number;
  max: number;
  /** Slider step. Typed values may be finer when `integer` is false. */
  step: number;
  /** Whole numbers only. */
  integer: boolean;
};

/**
 * Accepted range of every input. The slider and the typed field share it, so
 * they can always agree. Values outside it are clamped by `sanitizeRoiInput`.
 */
export const ROI_LIMITS: Record<RoiNumericField, RoiFieldLimits> = {
  missedCallsPerMonth: { min: 0, max: 500, step: 1, integer: true },
  eligibleLeadRatePct: { min: 0, max: 100, step: 1, integer: false },
  conversionRatePct: { min: 0, max: 100, step: 1, integer: false },
  averageJobValue: { min: 0, max: 50_000, step: 25, integer: false },
  contributionMarginPct: { min: 0, max: 100, step: 1, integer: false },
  setupAmortizationMonths: { min: 1, max: 60, step: 1, integer: true },
};

/**
 * Example starting values. They are NOT benchmarks or statistics: the page
 * labels them as examples the visitor should replace with their own numbers.
 */
export const ROI_EXAMPLE_INPUT: RoiInput = {
  missedCallsPerMonth: 20,
  eligibleLeadRatePct: 60,
  conversionRatePct: 30,
  averageJobValue: 400,
  contributionMarginPct: 40,
  includeSetupFee: true,
  setupAmortizationMonths: 12,
};

export type RoiPeriodFigures = {
  /** Expected paid jobs (fractional: an average, not a promise). */
  jobs: number;
  /** Gross revenue of those jobs. Not profit. */
  revenue: number;
  /** Revenue x margin. */
  contribution: number;
  planCost: number;
  /** Contribution - plan cost. Negative when the plan costs more than it brings in. */
  net: number;
};

export type RoiResult = {
  /** The input after clamping, i.e. what was actually computed. */
  input: RoiInput;
  plan: RoiPlanPrice;
  eligibleLeadsPerMonth: number;
  contributionPerJob: number;
  planCost: {
    monthlyFee: number;
    /** Setup fee / amortization months, or 0 when the setup fee is not included. */
    amortizedSetup: number;
    /** Monthly fee + amortized setup. */
    totalMonthly: number;
  };
  monthly: RoiPeriodFigures;
  annual: RoiPeriodFigures;
  /**
   * Paid jobs a month needed for the contribution to cover the monthly plan
   * cost. `null` when a job contributes nothing (zero job value or margin), so
   * no number of jobs can ever cover it.
   */
  breakEvenJobsPerMonth: number | null;
  /** Sign of the monthly net, decided on whole cents so float noise never flips it. */
  outcome: "gain" | "loss" | "even";
};

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function clampToLimits(field: RoiNumericField, value: unknown): number {
  const limits = ROI_LIMITS[field];
  const n = finiteOr(value, limits.min);
  const clamped = Math.min(limits.max, Math.max(limits.min, n));
  return limits.integer ? Math.round(clamped) : clamped;
}

/** Every number finite and inside its range; anything unusable becomes the field's minimum. */
export function sanitizeRoiInput(
  input: Partial<Record<keyof RoiInput, unknown>>,
): RoiInput {
  return {
    missedCallsPerMonth: clampToLimits(
      "missedCallsPerMonth",
      input.missedCallsPerMonth,
    ),
    eligibleLeadRatePct: clampToLimits(
      "eligibleLeadRatePct",
      input.eligibleLeadRatePct,
    ),
    conversionRatePct: clampToLimits(
      "conversionRatePct",
      input.conversionRatePct,
    ),
    averageJobValue: clampToLimits("averageJobValue", input.averageJobValue),
    contributionMarginPct: clampToLimits(
      "contributionMarginPct",
      input.contributionMarginPct,
    ),
    includeSetupFee: input.includeSetupFee === true,
    setupAmortizationMonths: clampToLimits(
      "setupAmortizationMonths",
      input.setupAmortizationMonths,
    ),
  };
}

function sanitizePlan(plan: RoiPlanPrice): RoiPlanPrice {
  return {
    id: plan.id,
    monthly: Math.max(0, finiteOr(plan.monthly, 0)),
    setup: Math.max(0, finiteOr(plan.setup, 0)),
  };
}

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

/** Turns -0 into 0 so nothing is ever displayed as "-$0". */
function noNegativeZero(value: number): number {
  return value === 0 ? 0 : value;
}

/** Monthly plan cost: monthly fee plus, optionally, the setup fee spread over N months. */
export function planMonthlyCost(
  plan: RoiPlanPrice,
  includeSetupFee: boolean,
  amortizationMonths: number,
): RoiResult["planCost"] {
  const clean = sanitizePlan(plan);
  const months = clampToLimits("setupAmortizationMonths", amortizationMonths);
  const amortizedSetup = includeSetupFee ? clean.setup / months : 0;
  return {
    monthlyFee: clean.monthly,
    amortizedSetup,
    totalMonthly: clean.monthly + amortizedSetup,
  };
}

/**
 * Jobs a month whose contribution covers `monthlyCost`. Worked in whole cents
 * so 416.66 / 208.33 is exactly 2, not 2.0000000001 rounded up to 3.
 */
export function breakEvenJobs(
  monthlyCost: number,
  contributionPerJob: number,
): number | null {
  const perJobCents = toCents(finiteOr(contributionPerJob, 0));
  if (perJobCents <= 0) return null;
  const costCents = Math.max(0, toCents(finiteOr(monthlyCost, 0)));
  return Math.ceil(costCents / perJobCents);
}

export function calculateRoi(
  rawInput: Partial<Record<keyof RoiInput, unknown>>,
  rawPlan: RoiPlanPrice,
): RoiResult {
  const input = sanitizeRoiInput(rawInput);
  const plan = sanitizePlan(rawPlan);
  const eligible =
    input.missedCallsPerMonth * (input.eligibleLeadRatePct / 100);
  const jobs = eligible * (input.conversionRatePct / 100);
  const revenue = jobs * input.averageJobValue;
  const margin = input.contributionMarginPct / 100;
  const contribution = revenue * margin;
  const contributionPerJob = input.averageJobValue * margin;
  const planCost = planMonthlyCost(
    plan,
    input.includeSetupFee,
    input.setupAmortizationMonths,
  );
  const net = contribution - planCost.totalMonthly;
  const netCents = toCents(net);

  const monthly: RoiPeriodFigures = {
    jobs: noNegativeZero(jobs),
    revenue: noNegativeZero(revenue),
    contribution: noNegativeZero(contribution),
    planCost: planCost.totalMonthly,
    net: noNegativeZero(net),
  };
  const annual: RoiPeriodFigures = {
    jobs: noNegativeZero(jobs * 12),
    revenue: noNegativeZero(revenue * 12),
    contribution: noNegativeZero(contribution * 12),
    planCost: planCost.totalMonthly * 12,
    net: noNegativeZero(net * 12),
  };

  return {
    input,
    plan,
    eligibleLeadsPerMonth: noNegativeZero(eligible),
    contributionPerJob: noNegativeZero(contributionPerJob),
    planCost,
    monthly,
    annual,
    breakEvenJobsPerMonth: breakEvenJobs(
      planCost.totalMonthly,
      contributionPerJob,
    ),
    outcome: netCents > 0 ? "gain" : netCents < 0 ? "loss" : "even",
  };
}

/* -------------------------------------------------------------------------- */
/* Reading and writing numbers in en-CA and fr-CA                              */
/* -------------------------------------------------------------------------- */

/**
 * Reads a number typed in English or Québec French: "1500", "1,500", "1 500",
 * "1500.5", "1 500,5", "12,5 %", "$400", "400 $". Returns null for anything
 * else (empty, letters, exponents, several decimal marks). A separator
 * followed by exactly three digits is a thousands group; otherwise it is the
 * decimal mark. Range checks are the caller's job (see `checkRoiField`).
 * `\s` also matches the no-break spaces that fr-CA formatting writes.
 */
export function parseRoiNumber(raw: string): number | null {
  const compact = raw.replace(/[\s$%]/g, "");
  let normalized: string | null = null;
  if (/^\d+$/.test(compact)) {
    normalized = compact;
  } else if (/^\d{1,3}(?:[,.]\d{3})+$/.test(compact)) {
    normalized = compact.replace(/[,.]/g, "");
  } else if (/^\d*[,.]\d{1,2}$/.test(compact)) {
    normalized = compact.replace(",", ".");
  } else if (/^\d{1,3}(?:[,.]\d{3})+[,.]\d{1,2}$/.test(compact)) {
    const mark = Math.max(compact.lastIndexOf(","), compact.lastIndexOf("."));
    normalized = `${compact.slice(0, mark).replace(/[,.]/g, "")}.${compact.slice(mark + 1)}`;
  }
  if (normalized === null) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export type RoiFieldCheck =
  | { ok: true; value: number }
  | { ok: false; reason: "empty" | "invalid" | "range" | "integer" };

/** Parses and range-checks one typed field without changing what the visitor typed. */
export function checkRoiField(
  field: RoiNumericField,
  raw: string,
): RoiFieldCheck {
  if (raw.trim() === "") return { ok: false, reason: "empty" };
  const value = parseRoiNumber(raw);
  if (value === null) return { ok: false, reason: "invalid" };
  const limits = ROI_LIMITS[field];
  if (value < limits.min || value > limits.max)
    return { ok: false, reason: "range" };
  if (limits.integer && !Number.isInteger(value))
    return { ok: false, reason: "integer" };
  return { ok: true, value };
}

/** Whole-dollar CAD amount: "$1,440" in English, "1 440 $" in Québec French. */
export function formatRoiMoney(
  amount: number,
  locale: string,
  fractionDigits = 0,
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const factor = 10 ** fractionDigits;
  // Round first so a tiny negative never prints as "-$0".
  const rounded = noNegativeZero(Math.round(safe * factor) / factor);
  return formatPlanMoney(rounded, locale, fractionDigits);
}

/** Plain number for a field or a count: "1440", "12,5" (no grouping in fields). */
export function formatRoiNumber(
  value: number,
  locale: string,
  {
    maxFractionDigits = 2,
    grouping = false,
  }: { maxFractionDigits?: number; grouping?: boolean } = {},
): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat(priceLocale(locale), {
    maximumFractionDigits: maxFractionDigits,
    useGrouping: grouping,
  }).format(noNegativeZero(safe));
}
