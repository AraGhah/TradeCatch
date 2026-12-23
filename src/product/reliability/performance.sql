-- Performance monitoring (064): accurate latency and per-route diagnostics.
--
-- Additive only, safe to re-run. The application keeps working before this is
-- applied: writers fall back to the coarse columns (lat0..lat6) and skip the
-- route table, and readers treat rows without fine counts as coarse.
--
-- 1. tc_monitor_buckets gains a fine latency histogram, f0..f18, whose upper
--    edges are 50, 100, 150, 250, 350, 500, 750, 1000, 1500, 2000, 2500, 3000,
--    4000, 5000, 7500, 10000, 15000, 30000 ms and over (FINE_EDGES_MS in
--    observations.ts), plus the exact sum and maximum of the durations. Every
--    coarse edge is a fine edge, so f0..f18 always add up to lat0..lat6 on rows
--    written only by new code; a row shared with an older writer does not, and
--    is read coarsely.
ALTER TABLE tc_monitor_buckets
  ADD COLUMN IF NOT EXISTS f0 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f1 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f2 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f3 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f4 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f5 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f6 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f7 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f8 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f9 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f10 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f11 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f12 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f13 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f14 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f15 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f16 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f17 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS f18 INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dur_sum_ms BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dur_max_ms INT NOT NULL DEFAULT 0;

-- 2. Per-minute counts for each normalized API route (identifiers replaced by
--    :id before anything leaves the Worker; see normalizeRoute). Counts and
--    durations only: no path value, user, address or payload. The Worker caps
--    the routes it keeps per minute, and rows are pruned with the buckets
--    (retention.bucketHours, 72 hours).
CREATE TABLE IF NOT EXISTS tc_monitor_route_buckets (
  bucket_at TIMESTAMPTZ NOT NULL,
  route TEXT NOT NULL CHECK (char_length(route) <= 120),
  total INT NOT NULL DEFAULT 0,
  s2xx INT NOT NULL DEFAULT 0,
  s3xx INT NOT NULL DEFAULT 0,
  s4xx INT NOT NULL DEFAULT 0,
  s5xx INT NOT NULL DEFAULT 0,
  timeouts INT NOT NULL DEFAULT 0,
  f0 INT NOT NULL DEFAULT 0,
  f1 INT NOT NULL DEFAULT 0,
  f2 INT NOT NULL DEFAULT 0,
  f3 INT NOT NULL DEFAULT 0,
  f4 INT NOT NULL DEFAULT 0,
  f5 INT NOT NULL DEFAULT 0,
  f6 INT NOT NULL DEFAULT 0,
  f7 INT NOT NULL DEFAULT 0,
  f8 INT NOT NULL DEFAULT 0,
  f9 INT NOT NULL DEFAULT 0,
  f10 INT NOT NULL DEFAULT 0,
  f11 INT NOT NULL DEFAULT 0,
  f12 INT NOT NULL DEFAULT 0,
  f13 INT NOT NULL DEFAULT 0,
  f14 INT NOT NULL DEFAULT 0,
  f15 INT NOT NULL DEFAULT 0,
  f16 INT NOT NULL DEFAULT 0,
  f17 INT NOT NULL DEFAULT 0,
  f18 INT NOT NULL DEFAULT 0,
  dur_sum_ms BIGINT NOT NULL DEFAULT 0,
  dur_max_ms INT NOT NULL DEFAULT 0,
  db_ms BIGINT NOT NULL DEFAULT 0,
  db_queries INT NOT NULL DEFAULT 0,
  db_connects INT NOT NULL DEFAULT 0,
  ext_ms BIGINT NOT NULL DEFAULT 0,
  ext_calls INT NOT NULL DEFAULT 0,
  ext_timeouts INT NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_at, route)
);

-- Server-only data: not reachable through the Supabase data API.
ALTER TABLE tc_monitor_route_buckets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON tc_monitor_route_buckets FROM PUBLIC;
DO $$
DECLARE api_role TEXT;
BEGIN
  FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
    EXECUTE format('REVOKE ALL ON tc_monitor_route_buckets FROM %I', api_role);
  END LOOP;
END $$;
