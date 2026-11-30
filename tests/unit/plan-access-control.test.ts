/**
 * Plan access control: an Essential business cannot use what only the
 * Professional plan includes (appointments and the calendar, booking during
 * the call, live transfer, emergency routing), whichever way it asks.
 *
 * Three layers are pinned here:
 *   1. the grant table itself (what is Professional-only),
 *   2. the settings rule that refuses switching those features on or
 *      reconfiguring them (`lockedVoiceSettingChanges`),
 *   3. the HTTP routes, called as a signed-in Essential and Professional
 *      business, plus a static scan so a new appointment / calendar /
 *      transfer route cannot ship without a plan gate.
 */
// Must load first: installs Next's AsyncLocalStorage baseline before next/server.
import "../support/next-request-context";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { NextRequest } from "next/server";
import { withRequest } from "../support/next-request-context";
import { createMemorySaasStore } from "../../src/product/saas/memory-store";
import type { SaasStore } from "../../src/product/saas/store";
import { signSessionClaims } from "../../src/product/saas/auth/session-token";
import {
  PLAN_FEATURES,
  orgHasFeature,
  type FeatureId,
  type PlanId,
} from "../../src/product/saas/entitlements";
import { lockedVoiceSettingChanges } from "../../src/product/receptionist/plan-limits";
import { defaultProfileSettings } from "../../src/product/receptionist/profile";

const PROFESSIONAL_ONLY: FeatureId[] = [
  "APPOINTMENT_BOOKING",
  "AI_PHONE_BOOKING",
  "AI_CALL_TRANSFER",
  "AI_EMERGENCY_ROUTING",
];

const SECRET = "plan-access-control-unit-secret-not-for-production";
const ENV_NAMES = ["AUTH_SECRET", "NODE_ENV", "LAUNCH_ENABLE_CALL_TRANSFER"];
const savedEnv = new Map(ENV_NAMES.map((name) => [name, process.env[name]]));
const runtime = globalThis as typeof globalThis & {
  __tradecatchSaas?: { store: SaasStore; durable: boolean };
};
let store: SaasStore;

beforeEach(() => {
  process.env.AUTH_SECRET = SECRET;
  (process.env as { NODE_ENV?: string }).NODE_ENV = "development";
  delete process.env.LAUNCH_ENABLE_CALL_TRANSFER;
  store = createMemorySaasStore();
  runtime.__tradecatchSaas = { store, durable: false };
  mock.method(console, "warn", () => {});
  mock.method(console, "error", () => {});
  mock.method(console, "info", () => {});
});

afterEach(() => {
  mock.restoreAll();
  delete runtime.__tradecatchSaas;
  for (const [name, value] of savedEnv) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe("the grant table", () => {
  it("Professional includes everything Essential has", () => {
    for (const feature of PLAN_FEATURES.essential) {
      assert.ok(PLAN_FEATURES.professional.includes(feature), feature);
    }
  });

  it("Essential includes none of the Professional-only features", () => {
    for (const feature of PROFESSIONAL_ONLY) {
      assert.equal(PLAN_FEATURES.essential.includes(feature), false, feature);
      assert.equal(orgHasFeature("essential", feature), false, feature);
      assert.ok(PLAN_FEATURES.professional.includes(feature), feature);
    }
  });

  it("the Professional-only list is exactly the difference between the plans", () => {
    const extra = PLAN_FEATURES.professional.filter(
      (feature) => !PLAN_FEATURES.essential.includes(feature),
    );
    assert.deepEqual([...extra].sort(), [...PROFESSIONAL_ONLY].sort());
  });

  it("live transfer stays off for every plan until it is launched", () => {
    assert.equal(orgHasFeature("professional", "AI_CALL_TRANSFER"), false);
    process.env.LAUNCH_ENABLE_CALL_TRANSFER = "1";
    assert.equal(orgHasFeature("professional", "AI_CALL_TRANSFER"), true);
    assert.equal(orgHasFeature("essential", "AI_CALL_TRANSFER"), false);
  });
});

describe("lockedVoiceSettingChanges", () => {
  const base = defaultProfileSettings();
  const withNumbers = {
    ...base,
    transferSettings: {
      ...base.transferSettings,
      primaryTransferE164: "+14385550101",
    },
    emergencyTransferE164: "+14385550102",
  };

  it("refuses Essential switching on booking during the call", () => {
    const after = {
      ...base,
      appointmentSettings: { ...base.appointmentSettings, phoneBooking: true },
    };
    assert.deepEqual(lockedVoiceSettingChanges("essential", base, after), [
      "AI_PHONE_BOOKING",
    ]);
  });

  it("refuses Essential setting a transfer line, a department or an emergency line", () => {
    assert.deepEqual(lockedVoiceSettingChanges("essential", base, withNumbers), [
      "AI_CALL_TRANSFER",
      "AI_EMERGENCY_ROUTING",
    ]);
    const department = {
      ...base,
      routing: [{ name: "Billing", phoneE164: "+14385550103", keywords: [] }],
    };
    assert.deepEqual(lockedVoiceSettingChanges("essential", base, department), [
      "AI_CALL_TRANSFER",
    ]);
    const phonePage = {
      ...base,
      phoneSettings: { ...base.phoneSettings, humanTransferE164: "+14385550104" },
    };
    assert.deepEqual(
      lockedVoiceSettingChanges("essential", base, phonePage as typeof base),
      ["AI_CALL_TRANSFER"],
    );
  });

  it("lets a downgraded business save with what it already had", () => {
    const before = {
      ...withNumbers,
      appointmentSettings: { ...base.appointmentSettings, phoneBooking: true },
    };
    assert.deepEqual(lockedVoiceSettingChanges("essential", before, before), []);
    // The same line moved between fields by the other settings page is not a change.
    const mirrored = {
      ...before,
      transferSettings: { ...base.transferSettings },
      fallbackTransferE164: "+14385550101",
    };
    assert.deepEqual(lockedVoiceSettingChanges("essential", before, mirrored), []);
    // Turning a feature off, or clearing a number, is always allowed.
    assert.deepEqual(lockedVoiceSettingChanges("essential", before, base), []);
    // Swapping one saved line for a new one is still a new line.
    const swapped = {
      ...before,
      transferSettings: { ...before.transferSettings, primaryTransferE164: "+14385550199" },
    };
    assert.deepEqual(lockedVoiceSettingChanges("essential", before, swapped), [
      "AI_CALL_TRANSFER",
    ]);
  });

  it("allows Professional, within what is launched", () => {
    const after = {
      ...withNumbers,
      appointmentSettings: { ...base.appointmentSettings, phoneBooking: true },
    };
    assert.deepEqual(lockedVoiceSettingChanges("professional", base, after), [
      "AI_CALL_TRANSFER",
      "AI_EMERGENCY_ROUTING",
    ]);
    process.env.LAUNCH_ENABLE_CALL_TRANSFER = "1";
    assert.deepEqual(lockedVoiceSettingChanges("professional", base, after), []);
  });
});

async function signedIn(plan: PlanId) {
  const f = await store.createOrganizationWithOwner({
    name: `${plan} fixture`,
    ownerName: "Owner",
    ownerEmail: `${crypto.randomUUID()}@example.test`,
  });
  await store.updateOrganizationPlan(f.organization.id, plan);
  const session = {
    id: crypto.randomUUID(),
    organizationId: f.organization.id,
    userId: f.user.id,
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
    createdAt: new Date().toISOString(),
  };
  await store.createSession(session);
  const token = await signSessionClaims(
    {
      sid: session.id,
      uid: f.user.id,
      oid: f.organization.id,
      plan,
      exp: Math.floor(Date.now() / 1000) + 600,
    },
    SECRET,
  );
  return { id: f.organization.id, cookie: `tc_session=${token}` };
}

type Handler = (
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) => Promise<Response>;

function call(
  handler: Handler,
  method: string,
  org: { id: string; cookie: string },
  body: unknown = {},
) {
  const request = new NextRequest(
    `https://tradecatch.test/api/businesses/${org.id}/route`,
    {
      method,
      headers: {
        cookie: org.cookie,
        "content-type": "application/json",
        origin: "https://tradecatch.test",
      },
      ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
    },
  );
  return withRequest(request, () =>
    handler(request, { params: Promise.resolve({ id: org.id }) }),
  ) as Promise<Response>;
}

describe("Professional-only routes, called as Essential and Professional", () => {
  const ROUTES: {
    name: string;
    method: "GET" | "PUT";
    feature: FeatureId;
    load: () => Promise<Record<string, unknown>>;
    body?: unknown;
  }[] = [
    {
      name: "appointment-settings GET",
      method: "GET",
      feature: "APPOINTMENT_BOOKING",
      load: () => import("../../src/app/api/businesses/[id]/appointment-settings/route"),
    },
    {
      name: "appointment-settings PUT",
      method: "PUT",
      feature: "APPOINTMENT_BOOKING",
      load: () => import("../../src/app/api/businesses/[id]/appointment-settings/route"),
      body: { probe: { startIso: new Date(Date.now() + 86_400_000).toISOString() } },
    },
    {
      name: "transfer-settings PUT",
      method: "PUT",
      feature: "AI_CALL_TRANSFER",
      load: () => import("../../src/app/api/businesses/[id]/transfer-settings/route"),
      body: { transferSettings: { primaryTransferE164: "+14385550101" } },
    },
  ];

  for (const route of ROUTES) {
    it(`${route.name}: Essential gets 402 with the plan to upgrade to`, async () => {
      const handler = (await route.load())[route.method] as Handler;
      const res = await call(handler, route.method, await signedIn("essential"), route.body);
      assert.equal(res.status, 402);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.feature, route.feature);
      assert.equal(body.code, "plan_upgrade_required");
      // No plan is sold with live transfer until it is launched.
      assert.equal(
        body.upgrade,
        route.feature === "AI_CALL_TRANSFER" ? null : "professional",
      );
    });

    it(`${route.name}: Professional gets past the plan gate`, async () => {
      process.env.LAUNCH_ENABLE_CALL_TRANSFER = "1";
      const handler = (await route.load())[route.method] as Handler;
      const res = await call(handler, route.method, await signedIn("professional"), route.body);
      assert.notEqual(res.status, 402);
      assert.notEqual(res.status, 401);
      assert.notEqual(res.status, 403);
    });
  }

  it("transfer-settings stays closed to Professional until transfer is launched", async () => {
    const { PUT } = await import("../../src/app/api/businesses/[id]/transfer-settings/route");
    const res = await call(PUT as Handler, "PUT", await signedIn("professional"), {});
    assert.equal(res.status, 402);
  });

  it("scheduling endpoints refuse Essential and serve Professional", async () => {
    const { GET } = await import("../../src/app/api/businesses/[id]/appointments/route");
    const essential = await call(GET as Handler, "GET", await signedIn("essential"));
    assert.equal(essential.status, 403);
    assert.match(
      ((await essential.json()) as { error: string }).error,
      /Professional/,
    );
    const professional = await call(GET as Handler, "GET", await signedIn("professional"));
    assert.equal(professional.status, 200);
  });
});

/**
 * Static backstop. Every API route whose path names a Professional-only area
 * must call a plan gate in each handler, or be listed in EXEMPT with the
 * reason it is safe without one.
 */
const API_DIR = join(__dirname, "..", "..", "src", "app", "api");
const PRO_AREA = /appointment|calendar|availability|book|transfer|schedul|calcom|technician/i;

const PLAN_GATES = [
  /\brequireSchedulingAccess\s*\(/,
  /\brequireTenantFeature\s*\(\s*"(APPOINTMENT_BOOKING|AI_PHONE_BOOKING|AI_CALL_TRANSFER|AI_EMERGENCY_ROUTING|MULTI_CREW_CALENDARS)"/,
  /\bauthorizeBusinessMemberOrAdmin\s*\([^)]*\{\s*feature:\s*"(APPOINTMENT_BOOKING|AI_PHONE_BOOKING|AI_CALL_TRANSFER|AI_EMERGENCY_ROUTING)"/,
];

/** Route (relative to src/app/api, "/" separated) -> why it needs no plan gate. */
const EXEMPT: Record<string, string> = {
  "bland/appointments/route.ts":
    "ops-authenticated voice webhook; acts on the live config, which applyVoicePlanLimits trims (phoneBooking off without the plan)",
  "bland/availability/route.ts":
    "ops-authenticated voice webhook; same plan-trimmed live config",
  "receptionist/agent/appointments/route.ts":
    "ops-authenticated agent API; agentAppointments refuses when the plan-trimmed config has phoneBooking off",
  "receptionist/agent/availability/route.ts":
    "ops-authenticated agent API; agentCalls.availability answers booking_disabled without the plan",
  "receptionist/agent/book/route.ts":
    "ops-authenticated agent API; agentCalls.book answers booking_disabled without the plan",
  "calendar/google/tick/route.ts":
    "ops cron; the scheduling runtime re-checks the plan for every connection it syncs",
  "scheduling/reconcile/route.ts":
    "ops cron; works only on appointments that already exist",
  "webhooks/google-calendar/route.ts":
    "Google push notification, authenticated by channel token; the sync it triggers re-checks the plan",
  "bland/book/route.ts":
    "ops-authenticated voice webhook; blandCalls.book answers booking_disabled when the plan-trimmed config has phoneBooking off",
  "book-audit/route.ts": "public \"book an audit\" sales form, not appointments",
  "book-audit/notifications/tick/route.ts": "ops cron for the sales form above",
  "app/team/technicians/route.ts":
    "gated on MULTI_CREW_CALENDARS (legacy plans only), matched by PLAN_GATES",
};

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return name === "route.ts" ? [full] : [];
  });
}

const HANDLER = /export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(/g;

function handlers(source: string) {
  const starts = [...source.matchAll(HANDLER)].map((m) => ({
    name: m[1],
    index: m.index,
  }));
  return starts.map((start, i) => ({
    name: start.name,
    body: source.slice(start.index, starts[i + 1]?.index ?? source.length),
  }));
}

/** Module-level helpers (before the first handler) that call a plan gate. */
function gatedWrappers(source: string): string[] {
  const first = source.search(HANDLER);
  const preamble = first === -1 ? source : source.slice(0, first);
  const out: string[] = [];
  const fns = [...preamble.matchAll(/^(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\(/gm)];
  fns.forEach((fn, i) => {
    const body = preamble.slice(fn.index, fns[i + 1]?.index ?? preamble.length);
    if (PLAN_GATES.some((gate) => gate.test(body))) out.push(fn[1]);
  });
  return out;
}

describe("every Professional-area API route has a plan gate", () => {
  const files = routeFiles(API_DIR)
    .map((full) => ({ full, rel: relative(API_DIR, full).split(sep).join("/") }))
    .filter(({ rel }) => PRO_AREA.test(rel));

  it("found the Professional-area routes", () => {
    assert.ok(files.length >= 25, `found ${files.length}`);
  });

  it("every exemption still names a real route", () => {
    const known = new Set(files.map((f) => f.rel));
    for (const rel of Object.keys(EXEMPT)) assert.ok(known.has(rel), rel);
  });

  for (const { full, rel } of files) {
    if (EXEMPT[rel] && !rel.startsWith("app/team/")) continue;
    it(rel, () => {
      const source = readFileSync(full, "utf8");
      const wrappers = gatedWrappers(source);
      const list = handlers(source);
      assert.ok(list.length > 0, "no handler found");
      for (const handler of list) {
        const gated =
          PLAN_GATES.some((gate) => gate.test(handler.body)) ||
          wrappers.some((name) => new RegExp(`\\b${name}\\s*\\(`).test(handler.body));
        assert.ok(gated, `${handler.name} calls no plan gate`);
      }
    });
  }
});
