import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import en from "../../src/messages/en.json";
import fr from "../../src/messages/fr.json";
import { routing } from "../../src/i18n/routing";
import {
  CAPABILITY_CATALOGUE,
  CAPABILITY_IDS,
  maxStatusFor,
} from "../../src/content/industries/capabilities";
import { DEMO_TRADE_OPTION_INDEX, demoTradeFor } from "../../src/content/industries/demo-context";
import { buildSolutionsMenu } from "../../src/content/industries/menu";
import {
  INDUSTRIES,
  INDUSTRY_CTA_PATHNAMES,
  INDUSTRY_PAGE_PATHNAME,
  industryPreviewEnabled,
  industryStaticSlugs,
  publishedSectors,
  publishedTrades,
  resolveIndustryPage,
} from "../../src/content/industries/registry";
import { industrySitemapEntries } from "../../src/content/industries/sitemap";
import { readinessMatrix } from "../../src/content/industries/readiness";
import type { IndustryEntry } from "../../src/content/industries/types";
import { validateRegistry } from "../../src/content/industries/validate";
import { soldPlanWith } from "../../src/product/saas/entitlements";

const ROOT = path.resolve(__dirname, "../..");

function clone(entries: readonly IndustryEntry[]): IndustryEntry[] {
  return structuredClone(entries) as IndustryEntry[];
}

describe("industry registry", () => {
  it("passes validation", () => {
    assert.deepEqual(validateRegistry(INDUSTRIES), []);
  });

  it("rejects duplicate ids and slugs", () => {
    const entries = clone(INDUSTRIES);
    entries.push({ ...entries[0]!, order: 99 });
    const errors = validateRegistry(entries);
    assert.ok(errors.some((e) => e.includes("duplicate id")));
    assert.ok(errors.some((e) => e.includes("duplicate slug")));
  });

  it("rejects a blank translation", () => {
    const entries = clone(INDUSTRIES);
    entries[0]!.title.fr = " ";
    assert.ok(validateRegistry(entries).some((e) => e.includes("title.fr is empty")));
  });

  it("rejects mismatched list lengths between locales", () => {
    const entries = clone(INDUSTRIES);
    entries[0]!.page!.tabs![0]!.points.fr.pop();
    assert.ok(validateRegistry(entries).some((e) => e.includes("points")));
  });

  it("rejects unknown capability ids", () => {
    const entries = clone(INDUSTRIES);
    (entries[0]!.capabilities as Record<string, string>).teleportation = "supported";
    assert.ok(validateRegistry(entries).some((e) => e.includes('unknown capability "teleportation"')));
  });

  it("refuses to advertise address-bound capabilities as live for on-premises industries", () => {
    const entries = clone(INDUSTRIES);
    const salon = entries.find((e) => e.id === "beauty-wellness")!;
    salon.capabilities.phoneBooking = "supported";
    assert.ok(validateRegistry(entries).some((e) => e.includes("claims phoneBooking as supported")));
  });

  it("refuses a page section that relies on a capability the entry does not claim", () => {
    const entries = clone(INDUSTRIES);
    const home = entries.find((e) => e.id === "home-services")!;
    delete home.capabilities.phoneBooking;
    assert.ok(validateRegistry(entries).some((e) => e.includes("relies on phoneBooking")));
  });

  it("refuses to show an outcome as finished when it is only a request", () => {
    for (const kind of ["confirmed", "handled"] as const) {
      const entries = clone(INDUSTRIES);
      entries.find((e) => e.id === "restaurants")!.page!.workflow.outcomes[0]!.kind = kind;
      assert.ok(validateRegistry(entries).some((e) => e.includes("shows a finished outcome")), kind);
    }
  });

  it("restaurants and barbershops never claim a booking made on the call", () => {
    for (const id of ["restaurants", "barbershops"]) {
      const entry = INDUSTRIES.find((e) => e.id === id)!;
      assert.equal(entry.state, "published", id);
      assert.equal(entry.capabilities.phoneBooking, undefined, id);
      assert.equal(entry.capabilities.appointmentRequests, "request-only", id);
      const kinds = [entry.page!.demo.outcome, ...entry.page!.workflow.outcomes].map((o) => o.kind);
      assert.ok(!kinds.includes("confirmed"), id);
    }
  });

  it("refuses a published trade under an unpublished parent", () => {
    const entries = clone(INDUSTRIES);
    const home = entries.find((e) => e.id === "home-services")!;
    home.state = "review";
    home.stateReason = "test";
    assert.ok(validateRegistry(entries).some((e) => e.includes("[plumbing] is published but its parent is review")));
  });

  it("applies the public copy rules to industry content", () => {
    const entries = clone(INDUSTRIES);
    entries[0]!.summary.en = "Answers 24/7 — trusted by 500 businesses";
    const errors = validateRegistry(entries);
    assert.ok(errors.some((e) => e.includes("em or en dash")));
    assert.ok(errors.some((e) => e.includes("round-the-clock")));
    assert.ok(errors.some((e) => e.includes("customer count")));
  });

  it("refuses remote photos and photos without dimensions", () => {
    const entries = clone(INDUSTRIES);
    entries[0]!.page!.photos![0]!.src = "https://images.example.com/plumber.jpg";
    const errors = validateRegistry(entries);
    assert.ok(errors.some((e) => e.includes("never a remote URL")));
    assert.ok(errors.some((e) => e.includes("explicit width and height")));
  });

  it("only links to routes that exist", () => {
    for (const pathname of [...INDUSTRY_CTA_PATHNAMES, INDUSTRY_PAGE_PATHNAME])
      assert.ok(pathname in routing.pathnames, pathname);
  });
});

describe("capability catalogue", () => {
  it("every evidence path exists in the repository", () => {
    for (const id of CAPABILITY_IDS)
      for (const file of CAPABILITY_CATALOGUE[id].evidence)
        assert.ok(existsSync(path.join(ROOT, file)), `${id}: ${file}`);
  });

  it("supported means a sold plan can run it; unavailable means none can", () => {
    for (const id of CAPABILITY_IDS) {
      const def = CAPABILITY_CATALOGUE[id];
      if (!def.feature) continue;
      const plan = soldPlanWith(def.feature);
      if (def.status === "supported") {
        assert.ok(plan, `${id} is supported but ${def.feature} is on no sold plan`);
        assert.equal(plan, def.plan, `${id}: cheapest plan`);
      }
      if (def.status === "unavailable")
        assert.equal(plan, null, `${id} is runnable now (${def.feature}); revisit the catalogue`);
    }
  });

  it("address-first intake caps on-premises industries at request-only", () => {
    assert.equal(maxStatusFor("phoneBooking", "service-address"), "supported");
    assert.equal(maxStatusFor("phoneBooking", "on-premises"), "request-only");
    assert.equal(maxStatusFor("requestIntake", "on-premises"), "request-only");
    assert.equal(maxStatusFor("bilingualAnswering", "on-premises"), "supported");
    assert.equal(maxStatusFor("liveTransfer", "service-address"), "unavailable");
  });

  it("no industry claims a capability that is unavailable", () => {
    for (const entry of INDUSTRIES)
      for (const [id, status] of Object.entries(entry.capabilities))
        if (CAPABILITY_CATALOGUE[id as keyof typeof CAPABILITY_CATALOGUE].status === "unavailable")
          assert.notEqual(status, "supported", `${entry.id} ${id}`);
  });
});

describe("routes, sitemap and preview", () => {
  it("prerenders and lists published sectors only", () => {
    const published = publishedSectors().map((e) => e.slug);
    assert.deepEqual(industryStaticSlugs(), published);
    assert.ok(published.includes("home-services"));
    for (const entry of INDUSTRIES.filter((e) => e.state !== "published"))
      assert.ok(!published.includes(entry.slug), entry.slug);
  });

  it("resolves 404 for unknown, draft and (outside preview) review slugs", () => {
    assert.equal(resolveIndustryPage("does-not-exist"), undefined);
    assert.equal(resolveIndustryPage("plumbing"), undefined, "trades are not pages");
    const review = INDUSTRIES.find((e) => e.state === "review" && e.kind === "sector")!;
    assert.equal(resolveIndustryPage(review.slug), undefined);
    assert.equal(resolveIndustryPage(review.slug, { preview: true })?.id, review.id);
    const entries = clone(INDUSTRIES);
    const draft = entries.find((e) => e.id === review.id)!;
    draft.state = "draft";
    assert.equal(resolveIndustryPage(draft.slug, { preview: true, entries }), undefined);
    assert.equal(resolveIndustryPage("home-services")?.id, "home-services");
  });

  it("preview is off unless the operator sets it", () => {
    assert.equal(industryPreviewEnabled({}), false);
    assert.equal(industryPreviewEnabled({ INDUSTRY_PREVIEW: "0" }), false);
    assert.equal(industryPreviewEnabled({ INDUSTRY_PREVIEW: "1" }), true);
  });

  it("the sitemap has every published page in both locales with hreflang pairs", () => {
    const urls = industrySitemapEntries("https://example.test");
    const published = publishedSectors();
    assert.equal(urls.length, published.length * 2);
    for (const entry of published) {
      const enUrl = `https://example.test/industries/${entry.slug}`;
      const frUrl = `https://example.test/fr/industries/${entry.slug}`;
      const en = urls.find((u) => u.url === enUrl);
      const fr = urls.find((u) => u.url === frUrl);
      assert.ok(en && fr, entry.slug);
      assert.equal(en.alternates?.languages?.["fr-CA"], frUrl);
      assert.equal(fr.alternates?.languages?.["en-CA"], enUrl);
    }
    for (const entry of INDUSTRIES.filter((e) => e.state !== "published"))
      assert.ok(!urls.some((u) => u.url.endsWith(`/${entry.slug}`)), entry.slug);
  });
});

describe("Solutions menu", () => {
  it("lists published sectors, Home Services first, with published trades only", () => {
    for (const locale of ["en", "fr"] as const) {
      const menu = buildSolutionsMenu(locale);
      assert.equal(menu.industries[0]!.id, "home-services");
      assert.deepEqual(
        menu.industries.map((i) => i.id),
        publishedSectors().map((e) => e.id),
      );
      assert.deepEqual(
        menu.industries[0]!.children.map((c) => c.id),
        publishedTrades("home-services").map((e) => e.id),
      );
      for (const item of menu.industries) assert.ok(item.title.trim() && item.summary.trim());
    }
  });

  it("drops drafts and review entries, and trades whose state is not published", () => {
    const entries = clone(INDUSTRIES);
    entries.find((e) => e.id === "property-management")!.state = "draft";
    entries.find((e) => e.id === "plumbing")!.state = "review";
    const menu = buildSolutionsMenu("en", entries);
    assert.ok(!menu.industries.some((i) => i.id === "property-management"));
    assert.ok(!menu.industries[0]!.children.some((c) => c.id === "plumbing"));
    assert.ok(!menu.industries.some((i) => i.id === "real-estate"));
  });
});

describe("demo context", () => {
  it("points at the same trade option in both languages", () => {
    const enOptions = en.bookAudit.options.trade;
    const frOptions = fr.bookAudit.options.trade;
    assert.equal(enOptions.length, frOptions.length);
    assert.equal(demoTradeFor("plumbing", enOptions), "Plumbing");
    assert.equal(demoTradeFor("real-estate", enOptions), "Other");
    assert.equal(demoTradeFor("real-estate", frOptions), frOptions[frOptions.length - 1]);
    assert.equal(demoTradeFor("home-services", enOptions), undefined);
    assert.equal(demoTradeFor("__proto__", enOptions), undefined);
    for (const id of Object.keys(DEMO_TRADE_OPTION_INDEX))
      assert.ok(INDUSTRIES.some((e) => e.id === id), id);
  });
});

describe("readiness matrix", () => {
  it("covers every industry and capability, with evidence", () => {
    const matrix = readinessMatrix();
    const sectors = INDUSTRIES.filter((e) => e.kind === "sector");
    assert.equal(matrix.length, sectors.length);
    for (const row of matrix) {
      assert.equal(Object.keys(row.capabilities).length, CAPABILITY_IDS.length);
      if (row.state === "published")
        for (const [id, cell] of Object.entries(row.capabilities))
          if (cell.claimed) assert.notEqual(cell.status, "unavailable", `${row.id} ${id}`);
    }
  });
});
