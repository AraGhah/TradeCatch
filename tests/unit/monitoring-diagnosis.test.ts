import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { healthRevision, integrationConfig } from "../../src/product/admin-console/health";
import {
  diagnoseIncident,
  legacyTwin,
  PRIORITY_LEVEL,
  schemaGapDetail,
  serviceVerification,
} from "../../src/product/reliability/diagnosis";
import { createIncidentEngine } from "../../src/product/reliability/incidents";
import { createMemoryReliabilityStore } from "../../src/product/reliability/store";
import { DEFAULT_THRESHOLDS } from "../../src/product/reliability/thresholds";
import type { Incident, ServiceHealth } from "../../src/product/reliability/types";

const AT = "2026-12-01T14:00:00.000Z";

function incident(over: Partial<Incident>): Incident {
  return {
    id: over.id ?? `inc_${Math.random().toString(16).slice(2, 10)}`,
    service: "health:twilio_voice",
    severity: "medium",
    title: "Twilio voice health check failed or remains unverified",
    status: "open",
    correlationId: "c",
    createdAt: "2026-11-22T19:30:55.000Z",
    ...over,
  };
}

/** The ten active incidents production showed on 2026-12-01, reduced to what the rules read. */
const PRODUCTION = {
  receptionist: incident({ id: "inc_8e39d983", service: "ai_receptionist", severity: "critical", title: "RECEPTIONIST_RUNTIME_UNAVAILABLE", createdAt: "2026-10-25T00:00:00.000Z" }),
  calendar: incident({ id: "inc_84958db2", service: "health:google_calendar", fingerprint: "health:google_calendar", priority: "warning", summary: "Database schema incomplete (42703): migration 062_scheduling_google_sync is not applied" }),
  stripe: incident({ id: "inc_210503e2", service: "health:stripe", fingerprint: "health:stripe", priority: "warning", summary: "Provider check failed (TypeError)" }),
  legacyStripe: incident({ id: "inc_85af56a1", service: "stripe", title: "stripe health check failed or remains unverified", createdAt: "2026-11-01T00:00:00.000Z" }),
};

describe("P0-P3 levels", () => {
  it("maps critical/high/warning/low onto P0/P1/P2/P3", () => {
    assert.deepEqual(PRIORITY_LEVEL, { critical: "P0", high: "P1", warning: "P2", low: "P3" });
    assert.equal(diagnoseIncident(PRODUCTION.receptionist).level, "P0");
    assert.equal(diagnoseIncident(incident({ severity: "low" })).level, "P3");
  });
});

describe("rule-based diagnosis of the 2026-12-01 production incidents", () => {
  const all = Object.values(PRODUCTION);

  it("a TypeError from a provider check is a monitoring defect, not an outage", () => {
    const d = diagnoseIncident(PRODUCTION.stripe, all);
    assert.equal(d.rule, "check_runtime_error");
    assert.equal(d.verification, "monitoring_defect");
    assert.equal(d.scope, "platform");
    assert.equal(d.params.kind, "TypeError");
  });

  it("42703 on the calendar check is schema drift and names the migration", () => {
    const d = diagnoseIncident(PRODUCTION.calendar, all);
    assert.equal(d.rule, "schema_missing");
    assert.equal(d.verification, "configuration");
    assert.equal(d.params.migration, "062_scheduling_google_sync");
    assert.equal(d.selfHealing, false);
  });

  it("a legacy health incident is recognised as a duplicate of its fingerprinted twin", () => {
    const d = diagnoseIncident(PRODUCTION.legacyStripe, all);
    assert.equal(d.rule, "legacy_duplicate");
    assert.equal(d.params.twin, "inc_210503e2");
    assert.equal(d.params.twinStatus, "active");
  });

  it("the legacy receptionist critical is never treated as a duplicate", () => {
    const withTwin = [...all, incident({ id: "inc_tw", service: "health:ai_receptionist", fingerprint: "health:ai_receptionist", status: "resolved", resolvedBy: "auto", resolvedAt: AT })];
    assert.equal(legacyTwin(PRODUCTION.receptionist, withTwin), undefined);
    assert.equal(diagnoseIncident(PRODUCTION.receptionist, withTwin).rule, "receptionist_runtime");
  });

  it("classifies credentials, provider errors, timeouts and the Worker CPU limit", () => {
    const rule = (summary: string) => diagnoseIncident(incident({ fingerprint: "health:stripe", summary })).rule;
    assert.equal(rule("Provider check returned HTTP 401"), "credentials_rejected");
    assert.equal(rule("Provider check returned HTTP 503"), "provider_server_error");
    assert.equal(rule("Provider check timed out after 4 s"), "provider_timeout");
    assert.equal(diagnoseIncident(incident({ fingerprint: "website:unavailable", service: "website", summary: "3 failed checks (cf_1102)" })).rule, "worker_cpu_limit");
    assert.equal(diagnoseIncident(incident({ fingerprint: "ai_receptionist:livekit_handoff:livekit_handoff_failed", service: "ai_receptionist", summary: "livekit_handoff failed with LIVEKIT_HANDOFF_FAILED." })).rule, "livekit_agent_unavailable");
    assert.equal(diagnoseIncident(incident({ fingerprint: "ai_receptionist:livekit_handoff:livekit_agent_dropped", service: "ai_receptionist", summary: "livekit_handoff failed with LIVEKIT_AGENT_DROPPED." })).rule, "livekit_agent_unavailable");
  });

  it("a business's incident is business-scoped; everything else is platform-wide", () => {
    assert.equal(diagnoseIncident(incident({ fingerprint: "sms:org", organizationId: "org_1" })).scope, "business");
    assert.equal(diagnoseIncident(PRODUCTION.stripe).scope, "platform");
  });

  it("an unknown shape stays unclassified instead of getting an invented cause", () => {
    assert.equal(diagnoseIncident(incident({ fingerprint: "x:y", service: "x", title: "Something odd", summary: "z" })).rule, "unclassified");
  });
});

describe("service verification states", () => {
  const svc = (over: Partial<ServiceHealth>): ServiceHealth => ({ service: "stripe", status: "unknown", checkedAt: AT, required: false, ...over });
  it("separates verified, failing, a broken check, misconfiguration, unverified and unconfigured", () => {
    assert.equal(serviceVerification(svc({ status: "healthy", state: "operational" })), "verified");
    assert.equal(serviceVerification(svc({ status: "unavailable", state: "configured", detail: "Provider check failed (TypeError)" })), "check_failed");
    assert.equal(serviceVerification(svc({ status: "unavailable", state: "configured", detail: "Provider check returned HTTP 401" })), "misconfigured");
    assert.equal(serviceVerification(svc({ service: "google_calendar", status: "degraded", state: "unconfigured", detail: schemaGapDetail("google_calendar", "42703")! })), "misconfigured");
    assert.equal(serviceVerification(svc({ status: "unavailable", state: "configured", detail: "Provider check returned HTTP 503" })), "failing");
    assert.equal(serviceVerification(svc({ status: "unknown", state: "connected" })), "unverified");
    assert.equal(serviceVerification(svc({ status: "unknown", state: "unconfigured" })), "unconfigured");
  });
  it("only names a migration for a schema it knows", () => {
    assert.equal(schemaGapDetail("google_calendar", "42703"), "Database schema incomplete (42703): migration 062_scheduling_google_sync is not applied");
    assert.equal(schemaGapDetail("other", "42P01"), "Database schema incomplete (42P01)");
    assert.equal(schemaGapDetail("google_calendar", "08006"), null);
  });
});

describe("legacy incidents are superseded only after their twin's verified recovery", () => {
  async function setup(twin: Partial<Incident>) {
    const store = createMemoryReliabilityStore();
    const legacy = incident({ id: "inc_legacy", service: "twilio_voice", title: "twilio_voice health check failed or remains unverified", createdAt: "2026-11-01T00:00:00.000Z" });
    await store.saveIncident(legacy);
    await store.saveIncident(incident({ id: "inc_twin", fingerprint: "health:twilio_voice", priority: "warning", createdAt: "2026-11-22T19:30:55.000Z", ...twin }));
    const engine = createIncidentEngine({ store, thresholds: DEFAULT_THRESHOLDS, now: () => new Date(AT) });
    return { store, engine };
  }

  it("stays open while the twin is still active", async () => {
    const { store, engine } = await setup({ status: "open", lastSeenAt: AT, quietMs: 3_600_000 });
    await engine.sweepRecovered({ legacy: true });
    assert.equal((await store.getIncident("inc_legacy"))?.status, "open");
  });

  it("stays open when an administrator closed the twin by hand (no recovery evidence)", async () => {
    const { store, engine } = await setup({ status: "resolved", resolvedBy: "usr_admin", resolvedAt: AT });
    await engine.sweepRecovered({ legacy: true });
    assert.equal((await store.getIncident("inc_legacy"))?.status, "open");
  });

  it("closes, with an audit event and no email, once the twin recovered on its own", async () => {
    const { store, engine } = await setup({ status: "resolved", resolvedBy: "auto", resolvedAt: "2026-12-01T13:00:00.000Z" });
    const closed = await engine.sweepRecovered({ legacy: true });
    assert.deepEqual(closed.map((i) => i.id), ["inc_legacy"]);
    const after = await store.getIncident("inc_legacy");
    assert.equal(after?.status, "resolved");
    assert.equal(after?.resolvedBy, "auto");
    const events = await store.listIncidentEvents("inc_legacy");
    assert.match(events.at(-1)?.detail ?? "", /Superseded by inc_twin/);
    assert.equal((await store.listAlertDeliveries({ incidentId: "inc_legacy" })).length, 0);
  });

  it("the per-minute sweep (no legacy option) leaves legacy rows alone", async () => {
    const { store, engine } = await setup({ status: "resolved", resolvedBy: "auto", resolvedAt: "2026-12-01T13:00:00.000Z" });
    await engine.sweepRecovered();
    assert.equal((await store.getIncident("inc_legacy"))?.status, "open");
  });
});

describe("health revision (cheap change detection)", () => {
  const rows = [incident({ id: "a", lastSeenAt: AT }), incident({ id: "b" })];
  it("is stable for the same state regardless of order, and moves on any change", () => {
    assert.equal(healthRevision(rows, "running"), healthRevision([...rows].reverse(), "running"));
    assert.notEqual(healthRevision(rows, "running"), healthRevision(rows, "stale"));
    assert.notEqual(healthRevision(rows, "running"), healthRevision([{ ...rows[0], status: "resolved", resolvedAt: AT }, rows[1]], "running"));
    assert.notEqual(healthRevision(rows, "running"), healthRevision([{ ...rows[0], occurrenceCount: 2 }, rows[1]], "running"));
  });
});

describe("Bland AI is removed", () => {
  it("is not listed as an integration unless old secrets remain, then only as deprecated", () => {
    assert.equal(integrationConfig({}).some((i) => i.key === "bland"), false);
    const leftover = integrationConfig({ BLAND_ROUTES_JSON: "{}" }).find((i) => i.key === "bland");
    assert.equal(leftover?.deprecated, true);
    assert.equal(leftover?.configured, false);
  });
});
