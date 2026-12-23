/** Migrations the application cannot serve customers without. Health and launch readiness both check these. */
export const REQUIRED_SCHEMA_MIGRATIONS = [
  "schema.sql",
  "002_saas_foundation",
  "003_starter_features",
  "004_growth_and_settings",
  "005_crm_webhook_dlq",
  // Every inbound text is saved here before Twilio is answered: without it the
  // webhook returns 503 and no customer text is ever replied to.
  "sms_receptionist_inbox",
] as const;
