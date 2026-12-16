import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import en from "../../src/messages/en.json";
import fr from "../../src/messages/fr.json";
import { PLAN_PRICES } from "../../src/lib/plans";
import { listPlans, PLAN_ORDER } from "../../src/product/saas/plan-catalog";
import { roiCalculatorPlans } from "../../src/lib/roi-calculator-plans";
import {
  ROI_EXAMPLE_INPUT,
  ROI_LIMITS,
  breakEvenJobs,
  calculateRoi,
  checkRoiField,
  formatRoiMoney,
  formatRoiNumber,
  parseRoiNumber,
  planMonthlyCost,
  sanitizeRoiInput,
  type RoiInput,
  type RoiPlanPrice,
  type RoiResult,
} from "../../src/lib/roi-calculator";

/** Spaces Intl uses in fr-CA (NBSP, narrow NBSP) written as plain spaces for readable assertions. */
const plain = (s: string) => s.replace(/[  ]/g, " ");

const essential = roiCalculatorPlans().find((p) => p.id === "essential")!;
const professional = roiCalculatorPlans().find((p) => p.id === "professional")!;

const BASE: RoiInput = {
  missedCallsPerMonth: 20,
  eligibleLeadRatePct: 50,
  conversionRatePct: 50,
  averageJobValue: 1000,
  contributionMarginPct: 50,
  includeSetupFee: false,
  setupAmortizationMonths: 12,
};

function allNumbers(result: RoiResult): number[] {
  return [
    result.eligibleLeadsPerMonth,
    result.contributionPerJob,
    result.planCost.monthlyFee,
    result.planCost.amortizedSetup,
    result.planCost.totalMonthly,
    ...Object.values(result.monthly),
    ...Object.values(result.annual),
    ...(result.breakEvenJobsPerMonth === null
      ? []
      : [result.breakEvenJobsPerMonth]),
  ];
}

function assertFinite(result: RoiResult) {
  for (const n of allNumbers(result)) {
    assert.ok(Number.isFinite(n), `not finite: ${n}`);
    assert.ok(!Object.is(n, -0), "negative zero");
  }
}

describe("roi calculator: plan prices come from the catalog", () => {
  it("offers exactly the publicly sold plans, in catalog order, at catalog prices", () => {
    const plans = roiCalculatorPlans();
    assert.deepEqual(
      plans.map((p) => p.id),
      [...PLAN_ORDER],
    );
    for (const catalogPlan of listPlans()) {
      const offered = plans.find((p) => p.id === catalogPlan.id)!;
      assert.equal(offered.monthly, catalogPlan.price.monthly);
      assert.equal(offered.setup, catalogPlan.price.setup);
      assert.equal(offered.monthly, PLAN_PRICES[catalogPlan.id].monthly);
      assert.equal(offered.setup, PLAN_PRICES[catalogPlan.id].setup);
    }
  });

  it("charges the catalog monthly price, and adds the catalog setup fee only when asked", () => {
    const without = calculateRoi(BASE, essential);
    assert.equal(without.planCost.monthlyFee, PLAN_PRICES.essential.monthly);
    assert.equal(without.planCost.amortizedSetup, 0);
    assert.equal(without.monthly.planCost, PLAN_PRICES.essential.monthly);

    const withSetup = calculateRoi(
      { ...BASE, includeSetupFee: true },
      professional,
    );
    assert.equal(
      withSetup.planCost.totalMonthly,
      PLAN_PRICES.professional.monthly + PLAN_PRICES.professional.setup / 12,
    );
  });

  it("no plan price or setup fee is typed into the calculator code", () => {
    const sources = [
      "../../src/lib/roi-calculator.ts",
      "../../src/components/roi-calculator/RoiCalculator.tsx",
      "../../src/components/roi-calculator/RoiCalculatorBlock.tsx",
    ].map((path) => readFileSync(new URL(path, import.meta.url), "utf8"));
    for (const plan of listPlans()) {
      for (const amount of [plan.price.monthly, plan.price.setup]) {
        const pattern = new RegExp(String(amount).replace(".", "[.,]"));
        for (const source of sources) assert.doesNotMatch(source, pattern);
      }
    }
  });
});

describe("roi calculator: arithmetic", () => {
  it("computes jobs, gross revenue, contribution and net, monthly and annually", () => {
    const r = calculateRoi(BASE, essential);
    assert.equal(r.eligibleLeadsPerMonth, 10);
    assert.equal(r.monthly.jobs, 5);
    assert.equal(r.monthly.revenue, 5000);
    assert.equal(r.monthly.contribution, 2500);
    assert.equal(r.contributionPerJob, 500);
    assert.equal(r.monthly.net, 2500 - PLAN_PRICES.essential.monthly);
    assert.equal(r.annual.jobs, 60);
    assert.equal(r.annual.revenue, 60_000);
    assert.equal(r.annual.contribution, 30_000);
    assert.equal(r.annual.planCost, PLAN_PRICES.essential.monthly * 12);
    assert.equal(r.annual.net, r.monthly.net * 12);
    assert.equal(r.outcome, "gain");
    assertFinite(r);
  });

  it("never treats gross revenue as profit: contribution is revenue x margin", () => {
    const r = calculateRoi({ ...BASE, contributionMarginPct: 20 }, essential);
    assert.equal(r.monthly.revenue, 5000);
    assert.equal(r.monthly.contribution, 1000);
    assert.equal(r.monthly.net, r.monthly.contribution - r.monthly.planCost);
  });

  it("zero missed calls: nothing recovered, net is minus the plan cost, still finite", () => {
    const r = calculateRoi({ ...BASE, missedCallsPerMonth: 0 }, essential);
    assert.equal(r.monthly.jobs, 0);
    assert.equal(r.monthly.revenue, 0);
    assert.equal(r.monthly.contribution, 0);
    assert.equal(r.monthly.net, -PLAN_PRICES.essential.monthly);
    assert.equal(r.outcome, "loss");
    // A job would still contribute, so break-even is reachable in principle.
    assert.equal(r.breakEvenJobsPerMonth, 1);
    assertFinite(r);
  });

  it("0% conversion: no jobs, no division by zero", () => {
    const r = calculateRoi({ ...BASE, conversionRatePct: 0 }, essential);
    assert.equal(r.monthly.jobs, 0);
    assert.equal(r.outcome, "loss");
    assertFinite(r);
  });

  it("zero margin: break-even is not reachable (null), never Infinity or NaN", () => {
    const r = calculateRoi({ ...BASE, contributionMarginPct: 0 }, essential);
    assert.equal(r.contributionPerJob, 0);
    assert.equal(r.breakEvenJobsPerMonth, null);
    assert.equal(r.monthly.contribution, 0);
    assertFinite(r);
    const zeroValue = calculateRoi({ ...BASE, averageJobValue: 0 }, essential);
    assert.equal(zeroValue.breakEvenJobsPerMonth, null);
    assertFinite(zeroValue);
  });

  it("cost exceeding contribution: negative net and a loss outcome", () => {
    const r = calculateRoi(
      {
        ...BASE,
        missedCallsPerMonth: 2,
        averageJobValue: 100,
        contributionMarginPct: 10,
        includeSetupFee: true,
      },
      professional,
    );
    assert.ok(r.monthly.contribution < r.monthly.planCost);
    assert.ok(r.monthly.net < 0);
    assert.equal(r.outcome, "loss");
    // 10 dollars a job: ceil(cost / 10).
    assert.equal(
      r.breakEvenJobsPerMonth,
      Math.ceil(Math.round(r.planCost.totalMonthly * 100) / 1000),
    );
  });

  it("break-even is computed on whole cents, so an exact multiple is not rounded up", () => {
    assert.equal(breakEvenJobs(416.66, 208.33), 2);
    assert.equal(breakEvenJobs(416.67, 208.33), 3);
    assert.equal(breakEvenJobs(100, 0), null);
    assert.equal(breakEvenJobs(100, -5), null);
    assert.equal(breakEvenJobs(100, Number.NaN), null);
    assert.equal(breakEvenJobs(0, 50), 0);
  });

  it("an even result is reported as even, not as a tiny gain or loss", () => {
    // contribution per month = jobs x value x margin; pick inputs that equal the monthly fee exactly.
    const monthly = PLAN_PRICES.essential.monthly;
    const r = calculateRoi(
      {
        ...BASE,
        missedCallsPerMonth: 1,
        eligibleLeadRatePct: 100,
        conversionRatePct: 100,
        averageJobValue: monthly,
        contributionMarginPct: 100,
      },
      essential,
    );
    assert.equal(r.outcome, "even");
    assert.equal(r.breakEvenJobsPerMonth, 1);
  });
});

describe("roi calculator: setup fee amortization", () => {
  it("spreads the setup fee over the chosen months", () => {
    for (const months of [1, 6, 12, 24, 60]) {
      const cost = planMonthlyCost(essential, true, months);
      assert.equal(cost.amortizedSetup, PLAN_PRICES.essential.setup / months);
      assert.equal(
        cost.totalMonthly,
        PLAN_PRICES.essential.monthly + PLAN_PRICES.essential.setup / months,
      );
    }
  });

  it("ignores the months when the setup fee is not included", () => {
    assert.equal(
      planMonthlyCost(essential, false, 1).totalMonthly,
      PLAN_PRICES.essential.monthly,
    );
  });

  it("clamps impossible amortization periods instead of dividing by zero", () => {
    const zero = planMonthlyCost(essential, true, 0);
    assert.equal(
      zero.amortizedSetup,
      PLAN_PRICES.essential.setup / ROI_LIMITS.setupAmortizationMonths.min,
    );
    const negative = planMonthlyCost(essential, true, -12);
    assert.ok(Number.isFinite(negative.totalMonthly));
    const huge = planMonthlyCost(essential, true, 10_000);
    assert.equal(
      huge.amortizedSetup,
      PLAN_PRICES.essential.setup / ROI_LIMITS.setupAmortizationMonths.max,
    );
    const nan = planMonthlyCost(essential, true, Number.NaN);
    assert.ok(Number.isFinite(nan.totalMonthly));
  });
});

describe("roi calculator: invalid and extreme input", () => {
  it("clamps negative, non-numeric and absurdly large values into range", () => {
    const clean = sanitizeRoiInput({
      missedCallsPerMonth: -50,
      eligibleLeadRatePct: 250,
      conversionRatePct: Number.NaN,
      averageJobValue: Number.POSITIVE_INFINITY,
      contributionMarginPct: "40" as unknown as number,
      includeSetupFee: "yes" as unknown as boolean,
      setupAmortizationMonths: 2.6,
    });
    assert.equal(clean.missedCallsPerMonth, 0);
    assert.equal(clean.eligibleLeadRatePct, 100);
    assert.equal(clean.conversionRatePct, 0);
    assert.equal(clean.averageJobValue, ROI_LIMITS.averageJobValue.min);
    assert.equal(clean.contributionMarginPct, 0);
    assert.equal(clean.includeSetupFee, false);
    assert.equal(clean.setupAmortizationMonths, 3);
  });

  it("very large inputs stay finite and are capped at the field maximums", () => {
    const r = calculateRoi(
      {
        missedCallsPerMonth: 1e12,
        eligibleLeadRatePct: 1e9,
        conversionRatePct: 1e9,
        averageJobValue: Number.MAX_VALUE,
        contributionMarginPct: 1e9,
        includeSetupFee: true,
        setupAmortizationMonths: 1,
      },
      essential,
    );
    assert.equal(
      r.input.missedCallsPerMonth,
      ROI_LIMITS.missedCallsPerMonth.max,
    );
    assert.equal(r.input.averageJobValue, ROI_LIMITS.averageJobValue.max);
    assert.equal(
      r.monthly.revenue,
      ROI_LIMITS.missedCallsPerMonth.max * ROI_LIMITS.averageJobValue.max,
    );
    assertFinite(r);
    assert.ok(formatRoiMoney(r.annual.revenue, "en").startsWith("$"));
  });

  it("an empty input object computes the all-zero case without throwing", () => {
    const r = calculateRoi({}, essential);
    assert.equal(r.monthly.jobs, 0);
    assertFinite(r);
  });

  it("a broken plan price never produces NaN", () => {
    const broken: RoiPlanPrice = { id: "x", monthly: Number.NaN, setup: -10 };
    const r = calculateRoi({ ...BASE, includeSetupFee: true }, broken);
    assert.equal(r.planCost.totalMonthly, 0);
    assertFinite(r);
  });

  it("reads numbers typed in English and Québec French", () => {
    assert.equal(parseRoiNumber("1500"), 1500);
    assert.equal(parseRoiNumber("1,500"), 1500);
    assert.equal(parseRoiNumber("1 500"), 1500);
    assert.equal(parseRoiNumber("1 500"), 1500);
    assert.equal(parseRoiNumber("1 500,50"), 1500.5);
    assert.equal(parseRoiNumber("$1,500.50"), 1500.5);
    assert.equal(parseRoiNumber("400 $"), 400);
    assert.equal(parseRoiNumber("12,5"), 12.5);
    assert.equal(parseRoiNumber("12.5 %"), 12.5);
    assert.equal(parseRoiNumber("0"), 0);
    assert.equal(parseRoiNumber(".5"), 0.5);
    for (const bad of [
      "",
      "abc",
      "-5",
      "12e3",
      "1,5,0",
      "1500.555",
      "Infinity",
      "NaN",
    ]) {
      assert.equal(parseRoiNumber(bad), null, JSON.stringify(bad));
    }
  });

  it("reports why a typed field is unusable, without rewriting it", () => {
    assert.deepEqual(checkRoiField("missedCallsPerMonth", "  "), {
      ok: false,
      reason: "empty",
    });
    assert.deepEqual(checkRoiField("missedCallsPerMonth", "lots"), {
      ok: false,
      reason: "invalid",
    });
    assert.deepEqual(checkRoiField("missedCallsPerMonth", "-3"), {
      ok: false,
      reason: "invalid",
    });
    assert.deepEqual(checkRoiField("missedCallsPerMonth", "501"), {
      ok: false,
      reason: "range",
    });
    assert.deepEqual(checkRoiField("missedCallsPerMonth", "2,5"), {
      ok: false,
      reason: "integer",
    });
    assert.deepEqual(checkRoiField("eligibleLeadRatePct", "101"), {
      ok: false,
      reason: "range",
    });
    assert.deepEqual(checkRoiField("eligibleLeadRatePct", "12,5"), {
      ok: true,
      value: 12.5,
    });
    assert.deepEqual(checkRoiField("averageJobValue", "1 250"), {
      ok: true,
      value: 1250,
    });
    assert.deepEqual(checkRoiField("setupAmortizationMonths", "0"), {
      ok: false,
      reason: "range",
    });
  });

  it("the example values are inside every field's range", () => {
    for (const [field, limits] of Object.entries(ROI_LIMITS)) {
      const value = ROI_EXAMPLE_INPUT[field as keyof typeof ROI_LIMITS];
      assert.ok(value >= limits.min && value <= limits.max, field);
    }
  });
});

describe("roi calculator: locale formatting", () => {
  it("formats CAD in English Canada", () => {
    assert.equal(formatRoiMoney(1440, "en"), "$1,440");
    assert.equal(formatRoiMoney(1234567.4, "en"), "$1,234,567");
    assert.equal(formatRoiMoney(416.6575, "en", 2), "$416.66");
    assert.equal(formatRoiMoney(-159.4, "en"), "-$159");
  });

  it("formats CAD in Québec French", () => {
    assert.equal(plain(formatRoiMoney(1440, "fr")), "1 440 $");
    assert.equal(plain(formatRoiMoney(416.6575, "fr", 2)), "416,66 $");
    assert.equal(plain(formatRoiMoney(1234567, "fr")), "1 234 567 $");
  });

  it("never prints a negative zero or NaN", () => {
    assert.equal(formatRoiMoney(-0.3, "en"), "$0");
    assert.equal(formatRoiMoney(-0, "en"), "$0");
    assert.equal(formatRoiMoney(Number.NaN, "en"), "$0");
    assert.equal(plain(formatRoiMoney(-0.2, "fr")), "0 $");
  });

  it("writes plain numbers for the typed fields per locale", () => {
    assert.equal(formatRoiNumber(12.5, "en"), "12.5");
    assert.equal(formatRoiNumber(12.5, "fr"), "12,5");
    assert.equal(formatRoiNumber(1500, "fr"), "1500");
    assert.equal(
      plain(formatRoiNumber(1500, "fr", { grouping: true })),
      "1 500",
    );
    assert.equal(formatRoiNumber(3.6, "en", { maxFractionDigits: 1 }), "3.6");
    // What is written back into a field must read back as the same number.
    for (const locale of ["en", "fr"]) {
      for (const n of [0, 12.5, 400, 1500, 49_999.75]) {
        assert.equal(
          parseRoiNumber(formatRoiNumber(n, locale)),
          n,
          `${locale} ${n}`,
        );
      }
    }
  });
});

describe("roi calculator: copy", () => {
  const leaves = (value: unknown): string[] =>
    typeof value === "string"
      ? [value]
      : value && typeof value === "object"
        ? Object.values(value).flatMap(leaves)
        : [];

  for (const [code, messages] of [
    ["en", en],
    ["fr", fr],
  ] as const) {
    it(`${code}: labels default values as examples and every figure as an estimate`, () => {
      const copy = messages.roiCalculator;
      assert.match(copy.examplesNote, /example|exemple/i);
      assert.match(copy.disclaimer, /estimate|estimation/i);
      assert.match(copy.disclaimer, /not a promise|ni une promesse/i);
      assert.match(copy.privacyNote, /browser|navigateur/i);
      assert.equal(
        copy.assumptions.length,
        en.roiCalculator.assumptions.length,
      );
    });

    it(`${code}: states no plan price in the copy (prices are read from the catalog)`, () => {
      const all = leaves(messages.roiCalculator).join("\n");
      assert.doesNotMatch(all, /\d+[.,]\d{2}/);
    });

    it(`${code}: calls gross revenue what it is`, () => {
      const copy = messages.roiCalculator;
      assert.match(copy.results.rows.revenue, /before costs|avant les coûts/);
      assert.match(copy.assumptions.join(" "), /not profit|pas un profit/);
    });
  }

  it("keys line up between English and French", () => {
    const keys = (value: unknown, prefix = ""): string[] =>
      value && typeof value === "object" && !Array.isArray(value)
        ? Object.entries(value).flatMap(([k, v]) =>
            keys(v, prefix ? `${prefix}.${k}` : k),
          )
        : [prefix];
    assert.deepEqual(keys(fr.roiCalculator), keys(en.roiCalculator));
  });
});
