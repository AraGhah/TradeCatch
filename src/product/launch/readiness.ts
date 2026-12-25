import {
  isRealProductionRuntime,
  resolveTradeCatchEnv,
  type TradeCatchEnvironment,
} from "@/lib/environment";
import { getProductionSafetyIssues } from "@/lib/production-safety";
import { getSecurityWarnings } from "@/lib/security-warnings";
import { authSecretStrength } from "@/product/saas/auth/secret";
import { describeStripeKey } from "@/product/saas/stripe-key";

/** What gates decide on. Derived from `stage`, never set on its own. */
export type CheckStatus = "ready" | "needs_attention" | "failed";

/** How far a component has actually been proven, weakest claim first. */
export type CheckStage =
  | "not_configured"
  | "pending_verification"
  | "configured"
  | "connected"
  | "operational"
  | "production_verified"
  | "needs_attention"
  | "failed";

export type LaunchCheck = {
  component: string;
  status: CheckStatus;
  stage: CheckStage;
  /** Why the component has this stage. Never contains a configured value. */
  detail: string;
  /** Postponed on purpose by the operator. Never counts as ready, never as a failure. */
  deferred: boolean;
  /** When something real last proved this component works. */
  lastVerifiedAt: string | null;
  /** What a person has to do next. */
  actions: string[];
};

export type ServiceReading = {
  service: string;
  status: string;
  detail?: string;
  checkedAt: string;
};

/** Everything the evaluation may rely on besides configuration. Collected in evidence.ts. */
export type LaunchEvidence = {
  now: Date;
  database: {
    ok: boolean;
    /** Safe failure code (SQLSTATE or network name), never a driver message. */
    code?: string;
    /** The label stored in the database (src/lib/database-environment.ts). */
    label?: TradeCatchEnvironment | null;
    /** Required migrations that are not recorded; undefined when it could not be read. */
    missingMigrations?: string[];
    /** Last time the monitor wrote a row and read it back. */
    lastWriteAt?: string | null;
  };
  /** Latest reading of each service from the monitor. */
  services: ServiceReading[];
  /** Last successful check of the public website by the monitor. */
  websiteOkAt?: string | null;
  /** Last run of the monitor itself. */
  monitorRanAt?: string | null;
  /** End of the last real call the LiveKit agent completed. */
  liveCallAt?: string | null;
  /** A token signed with the configured secret verified, and a tampered one did not. */
  sessionSigning?: boolean;
};

export type LaunchReadiness = {
  /** Complete platform: ready only when every component is, with nothing deferred. */
  overall: CheckStatus;
  /** Only the components a pilot depends on. */
  pilot: CheckStatus;
  environment: {
    name: TradeCatchEnvironment;
    /** This server is the live customer deployment. */
    production: boolean;
    detail: string;
  };
  checkedAt: string;
  checks: LaunchCheck[];
};

type Env = Record<string, string | undefined>;

const CRITICAL = new Set([
  "authentication",
  "database",
  "phone",
  "ai",
  "security",
]);
const MINUTE = 60_000;
/** The monitor runs every minute and provider checks every 15; allow a few misses. */
const MONITOR_FRESH_MS = 10 * MINUTE;
const PROVIDER_FRESH_MS = 60 * MINUTE;
/** A real call older than this no longer proves the line works today. */
const LIVE_CALL_FRESH_MS = 14 * 24 * 60 * MINUTE;
const PRODUCTION_PAGE = "https://tradecatch.ca/admin/launch";

function statusOf(stage: CheckStage, deferred: boolean): CheckStatus {
  if (deferred) return "needs_attention";
  if (stage === "production_verified") return "ready";
  return stage === "failed" ? "failed" : "needs_attention";
}

function result(
  component: string,
  stage: CheckStage,
  detail: string,
  extra: {
    lastVerifiedAt?: string | null;
    actions?: string[];
    deferred?: boolean;
  } = {},
): LaunchCheck {
  const deferred = extra.deferred ?? false;
  return {
    component,
    stage,
    status: statusOf(stage, deferred),
    detail,
    deferred,
    lastVerifiedAt: extra.lastVerifiedAt ?? null,
    actions: extra.actions ?? [],
  };
}

function fresh(
  at: string | null | undefined,
  now: Date,
  maxAgeMs: number,
): boolean {
  if (!at) return false;
  const age = now.getTime() - Date.parse(at);
  // A small negative age is clock difference between this server and the database.
  return Number.isFinite(age) && age <= maxAgeMs && age >= -5 * MINUTE;
}

/**
 * Components postponed on purpose. This can only withhold readiness, never
 * grant it. LAUNCH_DEFERRED_COMPONENTS="" ends every deferral.
 */
export function deferredComponents(env: Env): Set<string> {
  const raw = env.LAUNCH_DEFERRED_COMPONENTS ?? "stripe,ai";
  return new Set(
    raw
      .split(",")
      .map((name) => name.trim().toLowerCase())
      .filter((name) => name === "stripe" || name === "ai"),
  );
}

function describeEnvironment(env: Env): LaunchReadiness["environment"] {
  const name = resolveTradeCatchEnv(env);
  const production = isRealProductionRuntime(env);
  if (production)
    return {
      name,
      production,
      detail: "This is the live production deployment.",
    };
  if (name === "production")
    return {
      name,
      production,
      detail: `This server uses production settings but is not a production build (NODE_ENV=${env.NODE_ENV || "unset"}), so nothing seen here can verify production. Open ${PRODUCTION_PAGE} instead, and give local development its own database.`,
    };
  return {
    name,
    production,
    detail: `This is a ${name} server. It cannot verify production. Open ${PRODUCTION_PAGE} instead.`,
  };
}

type Context = {
  env: Env;
  evidence: LaunchEvidence;
  environment: LaunchReadiness["environment"];
};

const OPEN_PRODUCTION = `Open ${PRODUCTION_PAGE} to verify production.`;

function websiteCheck({ env, evidence, environment }: Context): LaunchCheck {
  const site = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!site)
    return result("website", "not_configured", "Public site URL is not set.", {
      actions: ["Set NEXT_PUBLIC_SITE_URL."],
    });
  if (!site.startsWith("https://"))
    return result(
      "website",
      "needs_attention",
      "Public site URL does not use HTTPS.",
    );
  if (!fresh(evidence.websiteOkAt, evidence.now, MONITOR_FRESH_MS))
    return result(
      "website",
      "configured",
      "Public site URL is set, but the monitor has no recent successful check of it.",
      {
        lastVerifiedAt: evidence.websiteOkAt,
      },
    );
  return result(
    "website",
    environment.production ? "production_verified" : "operational",
    "The monitor reached the public website.",
    { lastVerifiedAt: evidence.websiteOkAt },
  );
}

function authenticationCheck({
  env,
  evidence,
  environment,
}: Context): LaunchCheck {
  const strength = authSecretStrength(env);
  if (strength === "missing")
    return result(
      "authentication",
      "failed",
      "AUTH_SECRET is missing, so nobody can sign in.",
      {
        actions: ["Set AUTH_SECRET as an encrypted Worker secret."],
      },
    );
  if (evidence.sessionSigning === false)
    return result(
      "authentication",
      "failed",
      "A session signed with the configured secret could not be verified.",
    );
  if (strength !== "ok")
    return result(
      "authentication",
      "needs_attention",
      strength === "short"
        ? "AUTH_SECRET is shorter than 32 characters."
        : "AUTH_SECRET is not set. Sessions reuse the operations secret, so leaking one exposes both.",
      {
        actions: [
          "Set a dedicated AUTH_SECRET of at least 32 characters. Changing it signs everyone out and disconnects Gmail and calendars.",
        ],
      },
    );
  if (!evidence.sessionSigning)
    return result(
      "authentication",
      "configured",
      "AUTH_SECRET is set, but session signing was not tested.",
    );
  const at = evidence.now.toISOString();
  if (!environment.production)
    return result(
      "authentication",
      "operational",
      `Session signing works on this server. ${environment.detail}`,
      {
        lastVerifiedAt: at,
        actions: [OPEN_PRODUCTION],
      },
    );
  return result(
    "authentication",
    "production_verified",
    "A dedicated secret signs sessions, and a tampered session was refused.",
    {
      lastVerifiedAt: at,
    },
  );
}

function databaseCheck({ env, evidence, environment }: Context): LaunchCheck {
  const { database, now } = evidence;
  if (!env.DATABASE_URL?.trim())
    return result(
      "database",
      environment.production ? "failed" : "not_configured",
      "DATABASE_URL is not set.",
      { actions: ["Set DATABASE_URL as an encrypted Worker secret."] },
    );
  if (!database.ok)
    return result(
      "database",
      "failed",
      `The database did not answer (${database.code ?? "UNKNOWN"}).`,
      {
        lastVerifiedAt: database.lastWriteAt,
      },
    );

  const at = now.toISOString();
  // Checked before anything softer: two deployments on one database is the
  // one mistake that can destroy customer data.
  if (database.label && database.label !== environment.name)
    return result(
      "database",
      "failed",
      `This ${environment.name} server is connected to the ${database.label} database.`,
      {
        actions: ["Point this server at its own database."],
      },
    );
  if (!environment.production)
    return result(
      "database",
      "connected",
      `The database answered. ${environment.detail}`,
      {
        lastVerifiedAt: at,
        actions: [OPEN_PRODUCTION],
      },
    );
  if (env.MISSED_CALL_DURABLE_STORE?.trim() !== "1")
    return result(
      "database",
      "failed",
      "Durable storage is off, so calls and leads are kept only in memory.",
      {
        lastVerifiedAt: at,
        actions: ["Set MISSED_CALL_DURABLE_STORE=1 on the production Worker."],
      },
    );
  if (!database.missingMigrations)
    return result(
      "database",
      "connected",
      "The database answered, but its schema could not be read.",
      {
        lastVerifiedAt: at,
      },
    );
  if (database.missingMigrations.length > 0)
    return result(
      "database",
      "failed",
      `Required migrations are missing: ${database.missingMigrations.join(", ")}.`,
      {
        lastVerifiedAt: at,
        actions: [
          "Run node scripts/schema-targeted.js --check, then apply only what is missing.",
        ],
      },
    );
  if (!fresh(database.lastWriteAt, now, MONITOR_FRESH_MS))
    return result(
      "database",
      "connected",
      "The database answers reads and its schema is complete, but no recent write test was recorded.",
      {
        lastVerifiedAt: database.lastWriteAt,
        actions: ["Check that the monitoring job is running."],
      },
    );
  if (!database.label)
    return result(
      "database",
      "operational",
      "Reads, writes and schema are verified. The database is not labelled, so it cannot be told apart from a staging one.",
      {
        lastVerifiedAt: database.lastWriteAt,
        actions: [
          "Confirm DATABASE_URL is production, then run: node scripts/mark-database-environment.js production --yes",
        ],
      },
    );
  return result(
    "database",
    "production_verified",
    "Labelled as the production database. Reads, writes and required migrations are verified.",
    {
      lastVerifiedAt: database.lastWriteAt,
    },
  );
}

function reading(
  evidence: LaunchEvidence,
  service: string,
): ServiceReading | undefined {
  const row = evidence.services.find((item) => item.service === service);
  return row && fresh(row.checkedAt, evidence.now, PROVIDER_FRESH_MS)
    ? row
    : undefined;
}

const isDown = (row: ServiceReading | undefined) =>
  row?.status === "unavailable" || row?.status === "degraded";
/** probes.ts reports a successful provider read as "unknown": connected, not proven. */
const isConnected = (row: ServiceReading | undefined) =>
  row?.status === "healthy" ||
  (row?.status === "unknown" &&
    /^Authenticated read succeeded/.test(row.detail ?? ""));

function phoneCheck({ env, evidence, environment }: Context): LaunchCheck {
  if (!env.TWILIO_ACCOUNT_SID?.trim() || !env.TWILIO_AUTH_TOKEN?.trim())
    return result("phone", "not_configured", "Twilio is not configured.", {
      actions: ["Set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN."],
    });
  const twilio = reading(evidence, "twilio_voice");
  const last = { lastVerifiedAt: evidence.liveCallAt };
  if (isDown(twilio))
    return result(
      "phone",
      "failed",
      `The last Twilio check did not pass: ${twilio?.detail ?? "no reason recorded"}.`,
      last,
    );
  if (!isConnected(twilio))
    return result(
      "phone",
      "configured",
      "Twilio credentials are set, but there is no recent successful connection check.",
      last,
    );
  if (!fresh(evidence.liveCallAt, evidence.now, LIVE_CALL_FRESH_MS))
    return result(
      "phone",
      "connected",
      "Twilio is connected, but the LiveKit receptionist has not completed a real call in the last 14 days.",
      {
        ...last,
        actions: [
          "Call the production number, speak with the receptionist, and hang up.",
        ],
      },
    );
  if (!environment.production)
    return result(
      "phone",
      "operational",
      `Twilio is connected and a real call was completed. ${environment.detail}`,
      {
        ...last,
        actions: [OPEN_PRODUCTION],
      },
    );
  return result(
    "phone",
    "production_verified",
    "Twilio is connected and the LiveKit receptionist completed a real call.",
    last,
  );
}

/** Shared by the two components that still need an operator's word on top of the evidence. */
function attestedCheck(
  { env, evidence, environment }: Context,
  input: {
    component: "ai" | "stripe";
    label: string;
    configured: boolean;
    service: string;
    attestation: string;
    fault?: string;
  },
): LaunchCheck {
  const { component, label } = input;
  const row = reading(evidence, input.service);
  if (deferredComponents(env).has(component))
    return result(
      component,
      input.configured ? "pending_verification" : "not_configured",
      input.configured
        ? `${label} is deferred on purpose. Credentials are present, but real use has not been verified.`
        : `${label} is deferred on purpose and is not configured.`,
      { deferred: true },
    );
  if (!input.configured)
    return result(component, "not_configured", `${label} is not configured.`);
  if (input.fault)
    return result(
      component,
      environment.production ? "failed" : "needs_attention",
      input.fault,
    );
  if (isDown(row))
    return result(
      component,
      "failed",
      `The last ${label} check did not pass: ${row?.detail ?? "no reason recorded"}.`,
    );
  if (!isConnected(row))
    return result(
      component,
      "configured",
      `${label} credentials are set, but there is no recent successful connection check.`,
    );
  if (!environment.production || env[input.attestation]?.trim() !== "1")
    return result(
      component,
      "connected",
      `${label} is connected. Real use in production has not been confirmed.`,
      {
        lastVerifiedAt: row?.checkedAt,
        actions: [`Test it in production, then set ${input.attestation}=1.`],
      },
    );
  return result(
    component,
    "production_verified",
    `${label} is connected and an operator confirmed real use in production.`,
    {
      lastVerifiedAt: row?.checkedAt,
    },
  );
}

function securityCheck({ env, evidence, environment }: Context): LaunchCheck {
  if (!environment.production)
    return result(
      "security",
      "needs_attention",
      `Production protections are not active on this server. ${environment.detail}`,
      {
        actions: [OPEN_PRODUCTION],
      },
    );
  const lastVerifiedAt = evidence.now.toISOString();
  const issues = getProductionSafetyIssues(env);
  if (env.NEXT_PUBLIC_DEMO_MODE?.trim() === "1")
    issues.push({
      key: "NEXT_PUBLIC_DEMO_MODE",
      message: "would show demo mode to customers",
    });
  if (issues.length > 0)
    return result(
      "security",
      "failed",
      `Settings that are not allowed in production are on: ${issues.map((issue) => `${issue.key} ${issue.message}`).join("; ")}.`,
      {
        actions: issues.map(
          (issue) => `Turn off ${issue.key} on the production Worker.`,
        ),
      },
    );
  const warnings = getSecurityWarnings(env);
  if (warnings.length > 0)
    return result(
      "security",
      "needs_attention",
      `${warnings.map((warning) => `${warning.key} ${warning.message}`).join("; ")}.`,
      {
        actions: warnings.map((warning) => `Review ${warning.key}.`),
      },
    );
  return result(
    "security",
    "production_verified",
    "No unsafe setting is on, the signing secret is strong, and rate limits are shared.",
    {
      lastVerifiedAt,
    },
  );
}

function monitoringCheck({ env, evidence, environment }: Context): LaunchCheck {
  const last = { lastVerifiedAt: evidence.monitorRanAt };
  if (!env.ADMIN_ALERT_EMAIL?.trim())
    return result(
      "monitoring",
      "not_configured",
      "No administrator alert email is configured.",
      {
        ...last,
        actions: ["Set ADMIN_ALERT_EMAIL."],
      },
    );
  if (!fresh(evidence.monitorRanAt, evidence.now, MONITOR_FRESH_MS))
    return result(
      "monitoring",
      "needs_attention",
      "An alert email is set, but the monitor has not run in the last 10 minutes.",
      last,
    );
  return result(
    "monitoring",
    environment.production ? "production_verified" : "operational",
    "The monitor is running and an alert email is set.",
    last,
  );
}

const worst = (checks: LaunchCheck[]): CheckStatus =>
  checks.some((check) => check.status === "failed")
    ? "failed"
    : checks.every((check) => check.status === "ready")
      ? "ready"
      : "needs_attention";

/** Pure: the same configuration and evidence always give the same answer. */
export function evaluateLaunchReadiness(
  env: Env,
  evidence: LaunchEvidence,
): LaunchReadiness {
  const environment = describeEnvironment(env);
  const context: Context = { env, evidence, environment };
  const stripeKey = describeStripeKey(env.STRIPE_SECRET_KEY);
  const checks = [
    websiteCheck(context),
    authenticationCheck(context),
    databaseCheck(context),
    attestedCheck(context, {
      component: "ai",
      label: "The receptionist's language model",
      configured: Boolean(
        env.ANTHROPIC_API_KEY?.trim() || env.OPENAI_API_KEY?.trim(),
      ),
      service: "ai_receptionist",
      attestation: "LAUNCH_AI_VERIFIED",
    }),
    phoneCheck(context),
    attestedCheck(context, {
      component: "stripe",
      label: "Stripe billing",
      configured: Boolean(env.STRIPE_SECRET_KEY?.trim()),
      service: "stripe",
      attestation: "LAUNCH_STRIPE_VERIFIED",
      fault: !env.STRIPE_SECRET_KEY?.trim()
        ? undefined
        : !stripeKey
          ? "The Stripe key is not a secret or restricted API key."
          : !stripeKey.livemode
            ? "Stripe is using a test secret."
            : undefined,
    }),
    securityCheck(context),
    monitoringCheck(context),
  ];
  return {
    overall: worst(checks),
    pilot: worst(checks.filter((check) => CRITICAL.has(check.component))),
    environment,
    checkedAt: evidence.now.toISOString(),
    checks,
  };
}
