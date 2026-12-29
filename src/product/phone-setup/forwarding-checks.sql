-- 066_forwarding_checks: automatic proof that a customer's carrier forwards calls.
--
-- A check is one real call from TradeCatch's own checking number to the
-- customer's business number. It passes only when that call comes back on the
-- customer's TradeCatch line. The partial unique index allows one check in
-- progress per business, so two clicks or two workers cannot place two calls.
--
-- Additive and safe to re-run. No existing table or row is touched.

CREATE TABLE IF NOT EXISTS tc_forwarding_checks (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES tc_organizations (id) ON DELETE CASCADE,
  trigger_kind TEXT NOT NULL CHECK (trigger_kind IN ('manual', 'scheduled')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'passed', 'not_forwarded', 'answered', 'busy', 'failed')),
  mode TEXT NOT NULL CHECK (mode IN ('missed_calls_only', 'ai_answers_all')),
  business_e164 TEXT NOT NULL,
  tradecatch_e164 TEXT NOT NULL,
  call_sid TEXT,
  started_at TIMESTAMPTZ NOT NULL,
  finished_at TIMESTAMPTZ,
  started_by TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS tc_forwarding_checks_one_pending
  ON tc_forwarding_checks (organization_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS tc_forwarding_checks_org_started
  ON tc_forwarding_checks (organization_id, started_at DESC);

CREATE TABLE IF NOT EXISTS tc_forwarding_monitors (
  organization_id TEXT PRIMARY KEY REFERENCES tc_organizations (id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  next_due_at TIMESTAMPTZ,
  failures INT NOT NULL DEFAULT 0 CHECK (failures >= 0),
  alerted_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT
);
CREATE INDEX IF NOT EXISTS tc_forwarding_monitors_due
  ON tc_forwarding_monitors (next_due_at) WHERE enabled;
