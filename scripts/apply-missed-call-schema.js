#!/usr/bin/env node
/**
 * Apply Module A + SaaS + Starter + Growth + AI Receptionist + Email automation + CRM schemas to DATABASE_URL.
 * Usage: npm run db:schema
 */
const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

async function applyFile(client, relativePath, migrationId) {
  const schemaPath = path.join(__dirname, "..", ...relativePath);
  const sql = fs.readFileSync(schemaPath, "utf8");
  await client.query(sql);
  await client.query(
    `INSERT INTO mc_schema_migrations (id)
     VALUES ($1)
     ON CONFLICT (id) DO NOTHING`,
    [migrationId],
  );
  console.info(`Applied ${relativePath.join("/")}`);
}

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await applyFile(
      client,
      ["src", "product", "missed-call", "schema.sql"],
      "schema.sql",
    );
    await applyFile(
      client,
      ["src", "product", "saas", "schema.sql"],
      "002_saas_foundation",
    );
    await applyFile(
      client,
      ["src", "product", "starter", "schema.sql"],
      "003_starter_features",
    );
    await applyFile(client, ["src", "product", "sms-receptionist", "schema.sql"], "sms_receptionist_inbox");
    await applyFile(
      client,
      ["src", "product", "growth", "schema.sql"],
      "004_growth_and_settings",
    );
    await applyFile(
      client,
      ["src", "product", "growth", "schema-crm.sql"],
      "005_crm_webhook_dlq",
    );
    await applyFile(
      client,
      ["src", "product", "receptionist", "schema.sql"],
      "006_ai_receptionist",
    );
    await applyFile(
      client,
      ["src", "product", "email-automation", "schema.sql"],
      "007_email_automation",
    );
    await applyFile(
      client,
      ["src", "product", "saas", "schema-demo-businesses.sql"],
      "008_demo_businesses",
    );
    await applyFile(
      client,
      ["src", "product", "telephony", "schema.sql"],
      "009_phone_call_events",
    );
    await applyFile(
      client,
      ["src", "product", "crm", "schema.sql"],
      "010_crm_leads",
    );
    await applyFile(
      client,
      ["src", "product", "sms-automation", "schema.sql"],
      "011_sms_automation",
    );
    await applyFile(
      client,
      ["src", "product", "scheduling", "schema.sql"],
      "012_scheduling",
    );
    // Later scheduling changes, each its own step. They used to be appended to
    // scheduling/schema.sql under 012_scheduling, which a database that already
    // had 012 recorded never received. One file per id, never appended to.
    await applyFile(
      client,
      ["src", "product", "scheduling", "060-confirmation-recovery.sql"],
      "060_scheduling_confirmation_recovery",
    );
    await applyFile(
      client,
      ["src", "product", "scheduling", "061-calcom.sql"],
      "061_scheduling_calcom",
    );
    await applyFile(
      client,
      ["src", "product", "scheduling", "062-google-sync.sql"],
      "062_scheduling_google_sync",
    );
    await applyFile(
      client,
      ["src", "product", "notifications", "schema.sql"],
      "013_notifications",
    );
    await applyFile(
      client,
      ["src", "product", "reliability", "schema.sql"],
      "014_reliability",
    );
    await applyFile(
      client,
      ["src", "product", "security", "schema.sql"],
      "015_security",
    );
    await applyFile(client, ["src", "product", "qa", "schema.sql"], "016_qa");
    await applyFile(
      client,
      ["src", "product", "launch", "schema.sql"],
      "017_launch",
    );
    await applyFile(
      client,
      ["src", "product", "support", "schema.sql"],
      "018_support",
    );
    await applyFile(
      client,
      ["src", "product", "gmail", "schema.sql"],
      "019_gmail",
    );
    await applyFile(
      client,
      ["src", "lib", "book-audit-notifications.sql"],
      "020_book_audit_notifications",
    );
    await applyFile(
      client,
      ["src", "product", "saas", "stripe-billing.sql"],
      "021_stripe_billing",
    );
    await applyFile(
      client,
      ["src", "product", "sales-crm", "schema.sql"],
      "027_native_sales_crm",
    );
    await applyFile(
      client,
      ["src", "product", "notifications", "delivery-reliability.sql"],
      "023_notification_delivery_reliability",
    );
    await applyFile(
      client,
      ["src", "product", "notifications", "localized-content.sql"],
      "026_notification_localized_content",
    );
    await applyFile(
      client,
      ["src", "product", "installations", "schema.sql"],
      "028_installation_approval",
    );
    // Upgrade installations created before incremental Gmail sync support.
    await applyFile(
      client,
      ["src", "product", "saas", "notification-contacts.sql"],
      "025_verified_notification_contacts",
    );
    await applyFile(
      client,
      ["src", "product", "gmail", "schema.sql"],
      "022_gmail_sync_columns",
    );
    await applyFile(
      client,
      ["src", "product", "saas", "plan-tiers.sql"],
      "029_plan_tier_receptionist",
    );
    await applyFile(
      client,
      ["src", "product", "saas", "billing-v2.sql"],
      "030_billing_v2",
    );
    await applyFile(
      client,
      ["src", "product", "growth", "schema-contract-renewals.sql"],
      "031_contract_renewals",
    );
    await applyFile(
      client,
      ["src", "product", "growth", "schema-advanced-crm.sql"],
      "032_advanced_crm_integrations",
    );
    await applyFile(
      client,
      ["src", "product", "referrals", "schema.sql"],
      "033_referral_program",
    );
    await applyFile(
      client,
      ["src", "product", "website-services", "schema.sql"],
      "034_website_service",
    );
    await applyFile(
      client,
      ["src", "product", "receptionist", "schema-custom-voice.sql"],
      "035_custom_receptionist_voice",
    );
    // Launch plans (Essential, Professional) + referral website bonus. Must run
    // after every file above: it widens the plan CHECK constraints they create.
    await applyFile(
      client,
      ["src", "product", "saas", "launch-plans.sql"],
      "036_launch_plans",
    );
    // Passwords and activation/reset links. Additive; email sign-in links are unchanged.
    await applyFile(
      client,
      ["src", "product", "saas", "password-auth.sql"],
      "037_password_auth",
    );
    // Referral rewards by plan ($50 Essential, $75 Professional). Prospective only:
    // existing reward rows keep their amount. Must run after 036 added the columns.
    await applyFile(
      client,
      ["src", "product", "referrals", "rewards-by-plan.sql"],
      "038_referral_rewards_by_plan",
    );
    // Refresh tokens (short-lived access tokens) and support account recovery.
    // Must run after 037 (password auth) and 002 (tc_sessions, tc_users).
    await applyFile(
      client,
      ["src", "product", "saas", "auth-sessions.sql"],
      "039_auth_sessions",
    );
    // Per-business privacy settings. The backfill keeps every existing
    // business's current behavior and runs only before 040 is recorded.
    // Must run after 015 (tc_recording_permissions, tc_audit_logs) and the
    // receptionist schema (rc_profiles).
    await applyFile(
      client,
      ["src", "product", "privacy", "privacy-settings.sql"],
      "040_privacy_settings",
    );
    // Administration console: append-only audit log, billing events, website
    // request approvals/payment tracking/history. Must run after its
    // dependencies: security (audit), website_service (034) and billing (030).
    await applyFile(
      client,
      ["src", "product", "admin-console", "schema.sql"],
      "041_admin_console",
    );
    // Monitoring and administrator alerts (KAN-28): incident fingerprints and
    // lifecycle columns, the alert outbox, probe results and request buckets.
    // Additive on 014_reliability, so it must run after it.
    await applyFile(
      client,
      ["src", "product", "reliability", "monitoring.sql"],
      "063_monitoring_alerts",
    );
    // Performance monitoring: fine latency histogram and duration totals on
    // tc_monitor_buckets, and per-route request buckets. Additive on 063.
    await applyFile(
      client,
      ["src", "product", "reliability", "performance.sql"],
      "064_monitoring_performance",
    );
    // How each business asked to receive its calls, and the lock that keeps a
    // phone number from being purchased twice. New table only.
    await applyFile(
      client,
      ["src", "product", "phone-setup", "schema.sql"],
      "065_phone_setups",
    );
    // Automatic forwarding checks and their weekly schedule. New tables only.
    await applyFile(
      client,
      ["src", "product", "phone-setup", "forwarding-checks.sql"],
      "066_forwarding_checks",
    );
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
