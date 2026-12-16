import { displayPriority, type DisplayPriority, type Incident, type ServiceHealth } from "./types";

/**
 * Why an incident exists and what to do about it, decided by fixed rules over
 * what the monitor actually recorded (fingerprint, service, the short summary
 * and its error codes). No model is asked and nothing is guessed: a rule that
 * does not match leaves the incident "unclassified" rather than inventing a
 * cause.
 *
 * The idea of a closed catalogue of failure reasons, each with a fixed
 * explanation, a corrective action and whether retrying helps, comes from
 * Taranis AI's task FAILURE_MESSAGES (src/models/models/task.py) and its
 * health endpoint's up/down/n-a states; no Taranis code is used (see
 * docs/history/taranis-and-handy-code-reuse.md).
 *
 * The console renders each `rule` in English or French; this module returns
 * codes and short parameters only, so the same diagnosis can be sent in an
 * email or shown in either language.
 */

/** P0 = critical, P1 = high, P2 = warning, P3 = low. */
export type PriorityLevel = "P0" | "P1" | "P2" | "P3";
export const PRIORITY_LEVEL: Record<DisplayPriority, PriorityLevel> = {
  critical: "P0",
  high: "P1",
  warning: "P2",
  low: "P3",
};

/** Platform: every business is exposed. Business: one tenant's data or setup. */
export type IncidentScope = "platform" | "business";

/**
 * How much the incident proves:
 * - confirmed: the condition was observed directly (a failed request, a down database).
 * - configuration: the service is reachable but set up wrongly (missing schema, rejected key).
 * - monitoring_defect: the check itself could not run; it says nothing about the service.
 * - unverified: nothing failed, but nothing proved the service works either.
 * - legacy: recorded by the monitor that predates fingerprints; it can never close on its own.
 */
export type Verification =
  | "confirmed"
  | "configuration"
  | "monitoring_defect"
  | "unverified"
  | "legacy";

export type DiagnosisRule =
  | "check_runtime_error"
  | "credentials_rejected"
  | "provider_server_error"
  | "provider_timeout"
  | "schema_missing"
  | "worker_cpu_limit"
  | "website_unavailable"
  | "database_unavailable"
  | "receptionist_runtime"
  | "livekit_agent_unavailable"
  | "job_failures"
  | "legacy_duplicate"
  | "legacy_untracked"
  | "unverified_check"
  | "unclassified";

export type Diagnosis = {
  rule: DiagnosisRule;
  level: PriorityLevel;
  scope: IncidentScope;
  verification: Verification;
  /** Whether waiting / retrying can clear it without a change by someone. */
  selfHealing: boolean;
  /** Short values the copy may quote: a SQLSTATE, a migration id, an incident id. */
  params: Record<string, string>;
};

/** Which migration owns the table or column a scheduling check reads. */
const SCHEMA_OWNERS: Record<string, string> = {
  google_calendar: "062_scheduling_google_sync",
  calendar: "062_scheduling_google_sync",
};

const baseService = (service: string) => service.replace(/^health:/, "");

function code(summary: string, pattern: RegExp): string | undefined {
  return pattern.exec(summary)?.[1];
}

/**
 * Health-check detail for a database error on a known check. 42703 (undefined
 * column) and 42P01 (undefined table) on a check whose schema is known mean a
 * migration was not applied to that database, not an outage.
 */
export function schemaGapDetail(service: string, sqlstate: string): string | null {
  if (sqlstate !== "42703" && sqlstate !== "42P01") return null;
  const migration = SCHEMA_OWNERS[service];
  return migration
    ? `Database schema incomplete (${sqlstate}): migration ${migration} is not applied`
    : `Database schema incomplete (${sqlstate})`;
}

/**
 * The fingerprinted incident that tracks the same check as a legacy one, if
 * any. Legacy health incidents are titled "<service> health check failed or
 * remains unverified" and carry the bare service name.
 */
export function legacyTwin(legacy: Incident, all: readonly Incident[]): Incident | undefined {
  if (legacy.fingerprint) return undefined;
  // Only the old health-check incidents have a twin. Anything else the old
  // engine recorded (RECEPTIONIST_RUNTIME_UNAVAILABLE) needs a person.
  if (!/health check failed or remains unverified/.test(legacy.title)) return undefined;
  const fingerprint = `health:${baseService(legacy.service)}`;
  return all
    .filter((row) => row.fingerprint === fingerprint && row.id !== legacy.id)
    .sort((a, b) => (b.lastSeenAt ?? b.createdAt).localeCompare(a.lastSeenAt ?? a.createdAt))[0];
}

export function diagnoseIncident(incident: Incident, all: readonly Incident[] = []): Diagnosis {
  const level = PRIORITY_LEVEL[displayPriority(incident)];
  const scope: IncidentScope = incident.organizationId ? "business" : "platform";
  const summary = `${incident.summary ?? ""} ${incident.title}`;
  const service = baseService(incident.service);
  const out = (
    rule: DiagnosisRule,
    verification: Verification,
    selfHealing: boolean,
    params: Record<string, string> = {},
  ): Diagnosis => ({ rule, level, scope, verification, selfHealing, params: { service, ...params } });

  if (!incident.fingerprint) {
    if (/RECEPTIONIST_RUNTIME_UNAVAILABLE/.test(summary))
      return out("receptionist_runtime", "legacy", false);
    const twin = legacyTwin(incident, all);
    if (twin)
      return out("legacy_duplicate", "legacy", true, {
        twin: twin.id,
        twinStatus: twin.status === "resolved" ? "resolved" : "active",
      });
    return out("legacy_untracked", "legacy", false);
  }

  const sqlstate = code(summary, /\b(42703|42P01)\b/);
  if (sqlstate)
    return out("schema_missing", "configuration", false, {
      sqlstate,
      ...(SCHEMA_OWNERS[service] ? { migration: SCHEMA_OWNERS[service] } : {}),
    });
  if (/cf_1102|exceededResources|\b1102\b/.test(summary))
    return out("worker_cpu_limit", "confirmed", false);
  // A runtime exception (not an HTTP answer, not a timeout) means the request
  // never reached the provider: the check is broken, not the provider.
  if (/Provider check failed \((TypeError|ReferenceError|error)\)/.test(summary))
    return out("check_runtime_error", "monitoring_defect", false, {
      kind: code(summary, /Provider check failed \((\w+)\)/) ?? "error",
    });
  const http = code(summary, /HTTP (\d{3})/);
  if (http === "401" || http === "403")
    return out("credentials_rejected", "configuration", false, { http });
  if (http && http.startsWith("5")) return out("provider_server_error", "confirmed", true, { http });
  if (/timed out/.test(summary)) return out("provider_timeout", "confirmed", true);

  if (incident.fingerprint.startsWith("website:")) return out("website_unavailable", "confirmed", true);
  if (service === "database" && displayPriority(incident) === "critical")
    return out("database_unavailable", "confirmed", true);
  // The voice agent did not pick up a handed-off call, or dropped it at once.
  // The built-in receptionist answered those callers; the agent stays broken
  // until its LiveKit plan, credits or deployment are fixed.
  if (/LIVEKIT_(HANDOFF_FAILED|AGENT_DROPPED)/.test(summary))
    return out("livekit_agent_unavailable", "confirmed", false);
  if (service === "ai_receptionist" && /runtime/i.test(summary))
    return out("receptionist_runtime", "confirmed", false);
  if (service === "jobs" || incident.fingerprint.startsWith("job")) return out("job_failures", "confirmed", true);
  if (/remains unverified|not verified/.test(summary)) return out("unverified_check", "unverified", false);
  return out("unclassified", "confirmed", false);
}

/**
 * What a service row actually proves, so a provider nobody has configured, a
 * check that could not run, and a real failure no longer share one red badge.
 */
export type ServiceVerification =
  | "verified"
  | "failing"
  | "check_failed"
  | "misconfigured"
  | "unverified"
  | "unconfigured";

export function serviceVerification(service: ServiceHealth): ServiceVerification {
  const detail = service.detail ?? "";
  if (service.state === "unconfigured" && service.status !== "degraded") return "unconfigured";
  if (service.status === "healthy" && (service.state === "operational" || service.state === "delivery_verified"))
    return "verified";
  if (/\b(42703|42P01)\b|schema incomplete|HTTP 40[13]\b/.test(detail)) return "misconfigured";
  if (/Provider check failed \((TypeError|ReferenceError|error)\)/.test(detail)) return "check_failed";
  if (service.status === "unavailable" || service.status === "degraded") return "failing";
  return "unverified";
}
