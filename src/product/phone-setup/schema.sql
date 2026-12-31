-- 065_phone_setups: how each business asked to receive its calls.
--
-- One row per business, holding the REQUEST (draft or submitted). The live line
-- keeps reading rc_profiles.settings.phoneSettings, so a new request never
-- changes a working phone line until it is applied.
--
-- provision_state guards number purchases: a purchase starts only by moving the
-- row from 'idle' to 'purchasing' in one statement, so two clicks, two tabs or
-- a retry cannot buy two numbers. 'uncertain' means the provider did not give a
-- clear answer; it blocks new purchases until a person has checked.
--
-- Additive and safe to re-run. No existing table or row is touched.

CREATE TABLE IF NOT EXISTS tc_phone_setups (
  organization_id TEXT PRIMARY KEY REFERENCES tc_organizations (id) ON DELETE CASCADE,
  request JSONB NOT NULL DEFAULT '{}'::jsonb,
  request_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (request_status IN ('draft', 'submitted', 'applied')),
  submitted_at TIMESTAMPTZ,
  applied JSONB,
  applied_at TIMESTAMPTZ,
  previous_phone JSONB,
  forwarding_confirmed_at TIMESTAMPTZ,
  provision_state TEXT NOT NULL DEFAULT 'idle'
    CHECK (provision_state IN ('idle', 'purchasing', 'purchased', 'uncertain')),
  provision_at TIMESTAMPTZ,
  provision_by TEXT,
  version INT NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT
);
