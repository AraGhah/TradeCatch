import {
  DATABASE_ENVIRONMENT_KEY,
  readDatabaseEnvironment,
} from "@/lib/database-environment";
import { resolveTradeCatchEnv } from "@/lib/environment";
import { getPgPool } from "@/lib/postgres-pool";
import { demoClientAccount } from "@/product/missed-call/fixtures";
import { ensureMissedCallReady } from "@/product/missed-call/runtime";

/**
 * Tables wiped on a staging demo reset. Order does not matter when using
 * TRUNCATE … CASCADE; listed explicitly so we never touch schema migrations.
 */
export const DEMO_RESET_TABLES = [
  // Missed-call / Module A
  "mc_technician_alerts",
  "mc_leads",
  "mc_audit_events",
  "mc_outbound_messages",
  "mc_inbound_message_sids",
  "mc_sms_suppressions",
  "mc_workflows",
  "mc_calls",
  "mc_book_audit_leads",
  "mc_clients",
  "mc_ops_meta",
  // SaaS
  "tc_sessions",
  "tc_magic_links",
  "tc_memberships",
  "tc_users",
  "tc_org_api_keys",
  "tc_inbox_items",
  "tc_quote_messages",
  "tc_quote_threads",
  "tc_website_leads",
  "tc_appointments",
  "tc_pipeline_cards",
  "tc_revenue_events",
  "tc_review_requests",
  "tc_timeline_events",
  "tc_crm_dlq",
  "tc_org_settings",
  "tc_phone_setups",
  "tc_forwarding_checks",
  "tc_forwarding_monitors",
  "tc_organizations",
  // Receptionist
  "rc_call_sessions",
  "rc_profiles",
  "rc_call_events",
  // CRM
  "tc_crm_messages",
  "tc_lead_events",
  "tc_conversations",
  "tc_leads",
  "tc_customers",
  // Email automation
  "em_enrollments",
  "em_suppressions",
  "em_sequences",
  "em_templates",
  "em_org_settings",
  // SMS automation
  "tc_sms_webhook_events",
  "tc_sms_automation_events",
  "tc_sms_consent",
  "tc_sms_suppressions",
  "tc_sms_executions",
  "tc_sms_jobs",
  "tc_sms_templates",
  "tc_sms_automations",
  "tc_gcal_event_links",
  "tc_gcal_events",
  "tc_calendar_sync_state",
  "tc_calendar_busy",
  "tc_calendar_connections",
  "tc_appointment_events",
  "tc_schedule_appointments",
  "tc_technicians",
  "tc_service_types",
  "tc_availability_rules",
  "tc_system_alerts",
  "tc_escalation_attempts",
  "tc_escalation_rules",
  "tc_notification_events",
  "tc_notification_deliveries",
  "tc_notification_preferences",
  "tc_notification_recipients",
  "tc_notifications",
  "tc_outbox_events",
  "tc_api_observations",
  "tc_usage_costs",
  "tc_recovery_attempts",
  "tc_failed_operations",
  "tc_incident_events",
  "tc_system_incidents",
  "tc_system_errors",
  "tc_health_checks",
  "tc_webhook_receipts",
  "tc_login_attempts",
  "tc_mfa_verifications",
  "tc_mfa_secrets",
  "tc_recording_permissions",
  "tc_security_incidents",
  "tc_data_retention_policies",
  "tc_privacy_requests",
  "tc_consent_records",
  "tc_audit_logs",
  "tc_test_results",
  "tc_test_runs",
  "tc_production_activations",
  "tc_launch_checks",
  "tc_pilot_events",
  "tc_pilot_tests",
  "tc_pilot_feedback",
  "tc_pilot_accounts",
  "tc_customer_feedback",
  "tc_account_requests",
  "tc_support_events",
  "tc_support_attachments",
  "tc_support_messages",
  "tc_support_tickets",
  "tc_help_articles",
  "tc_help_categories",
] as const;

export const DEMO_RESET_CONFIRMATION = "RESET_DEMO_DATA";

export type DemoResetResult = {
  ok: true;
  truncatedTables: string[];
  seededClientId: string;
  mode: "postgres" | "memory";
};

/** The reset was refused because the data may not be disposable. Nothing was changed. */
export class DemoResetRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DemoResetRefusedError";
  }
}

/**
 * Last check before the TRUNCATE, next to it so no caller can skip it. The
 * database's own label outranks every setting. An unlabelled database is
 * wiped only when an operator has declared the environment disposable.
 */
export function assertResettable(
  label: string | null,
  env: Record<string, string | undefined> = process.env,
): void {
  if (label === "production" || resolveTradeCatchEnv(env) === "production")
    throw new DemoResetRefusedError(
      "Demo reset refused: this is a production database or environment.",
    );
  if (
    label === null &&
    resolveTradeCatchEnv(env) !== "staging" &&
    env.TRADECATCH_ALLOW_DEMO_RESET !== "1"
  )
    throw new DemoResetRefusedError(
      "Demo reset refused: this database is not labelled. Label it with scripts/mark-database-environment.js, or set TRADECATCH_ENV=staging.",
    );
}

/**
 * Wipe fictional staging data and re-seed the demo missed-call client.
 * Must only be invoked from staging-gated ops endpoints.
 */
export async function resetDemoData(
  databaseUrl = process.env.DATABASE_URL?.trim(),
): Promise<DemoResetResult> {
  if (databaseUrl && process.env.MISSED_CALL_DURABLE_STORE === "1") {
    const pool = getPgPool(databaseUrl);
    const label = await readDatabaseEnvironment(pool);
    assertResettable(label);
    const existing = await pool.query<{ tablename: string }>(
      `SELECT tablename
       FROM pg_tables
       WHERE schemaname = 'public'
         AND tablename = ANY($1::text[])`,
      [DEMO_RESET_TABLES],
    );
    const tables = existing.rows.map((row) => row.tablename);
    if (tables.length > 0) {
      // CASCADE clears dependent rows; RESTART IDENTITY resets serials.
      await pool.query(
        `TRUNCATE TABLE ${tables.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`,
      );
    }
    // The label lives in mc_ops_meta, which was just emptied.
    if (label)
      await pool.query(
        `INSERT INTO mc_ops_meta (key, value, updated_at) VALUES ($1, $2, now())
         ON CONFLICT (key) DO NOTHING`,
        [DATABASE_ENVIRONMENT_KEY, label],
      );

    const { store } = await ensureMissedCallReady();
    // Runtime may still hold a stale in-process client from before truncate —
    // always re-save the canonical demo fixture.
    const client = demoClientAccount({
      id: process.env.MISSED_CALL_CLIENT_ID?.trim() || "client_demo",
    });
    await store.saveClient(client);

    return {
      ok: true,
      truncatedTables: tables,
      seededClientId: client.id,
      mode: "postgres",
    };
  }

  // In-memory / local staging without durable store: re-seed only.
  const { store } = await ensureMissedCallReady();
  const client = demoClientAccount({
    id: process.env.MISSED_CALL_CLIENT_ID?.trim() || "client_demo",
  });
  await store.saveClient(client);

  return {
    ok: true,
    truncatedTables: [],
    seededClientId: client.id,
    mode: "memory",
  };
}
