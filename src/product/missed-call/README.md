# Module A — Missed-call recovery

**Deployment model (Voie A):** founder-led pilot. One primary client config per
deployment (`MISSED_CALL_CLIENT_ID` + env JSON) remains the default. When multiple
Twilio numbers are stored in `mc_clients`, voice webhooks resolve by `To` number.
A linked `/app` workspace exists for founding pilots after install — this is **not**
a self-serve SaaS launch. Billing and full multi-tenant ops are still incomplete.

Workflow: **Missed call → SMS → collect → classify → job card → tech actions → customer notify → CRM outcome**

Domain: `src/product/missed-call/`. Webhooks: `src/app/api/twilio/`.
Ops link org↔client: `POST /api/missed-call/ops/link-organization` (bearer + actor).

## Production prerequisites

- `DATABASE_URL` + `MISSED_CALL_DURABLE_STORE=1`
- Apply schema: `npm run db:schema`
- Twilio voice status + SMS inbound + SMS status (`/api/twilio/sms/status`)
- Ops secret + `X-Ops-Actor` on manual PII API calls
- Cloudflare cron: escalations every minute; Starter/Growth jobs every 15 minutes;
  retention daily (`wrangler.jsonc` + root `worker.ts`)
- Readiness script: `npm run check:module-a`

## Retention

- Target: 24 months (privacy policy)
- Soft-delete tick: `GET/POST /api/missed-call/retention/tick`
- DSAR export/delete remains manual via privacy contact until a full DSAR API ships

## Service-area checking

- Compares the service address to `approvedServiceAreas` (cities, postal prefixes, tokens).
- **Inside** → proceed normally.
- **Outside** or **uncertain** → flagged (`serviceAreaFlagged`), **human review** — never auto-reject.

## Urgency handling (rules only — no AI)

- Contractor `urgencyRubric` (keyword lists).
- Conservative **hard-coded** triggers: gas, fire, flooding, exposed electrical, etc. (`HARDCODED_CRITICAL_TRIGGERS`).
- Uncertain/short descriptions → human review.
- **No diagnoses, no invented safety instructions** in automated messages.
- Critical cases → human review + logged events (`urgency_classified`, `urgency_escalated`).

## Technician alerts (system-owned)

Configure per client:

- `technicianRoster`, `mainTechnicianId`, `backupTechnicianIds`, `ownerTechnicianId`
- `onCallSchedule` (day/time → technician)
- `escalationPolicy` (primary / backup / owner timeouts)

On dispatch the system sends a **job card** SMS with:

- Customer name, phone, address, issue, photos, urgency, service-area flag
- Actions: **ACCEPTER**, **REFUSER**, **APPELER**
- No promised arrival time without technician confirmation

Escalation:

- `POST /api/missed-call/escalations/tick` (cron-friendly) advances timers → backup → owner → human if exhausted.

## CRM / dashboard API

Requires `Authorization: Bearer $MISSED_CALL_OPS_SECRET` (or `CRON_SECRET`).

- `GET /api/missed-call/leads?clientAccountId=` — list leads
- `GET /api/missed-call/leads/[id]` — lead + full conversation
- `PATCH /api/missed-call/leads/[id]` — manual corrections (dev/sandbox by default)
- `POST /api/missed-call/escalations/tick` — advance escalation timers (cron)

Each lead stores: conversation, technicians alerted, response time, accepted, booking flags, estimated/final value, correction audit trail.

## Local sandbox

Requires ops bearer auth when `MISSED_CALL_OPS_SECRET` / `CRON_SECRET` is set.
In local development with no secret configured, auth is open for DX.

```bash
curl -X POST http://localhost:3000/api/missed-call/sandbox \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MISSED_CALL_OPS_SECRET" \
  -d "{\"action\":\"call\",\"callerE164\":\"+15145551234\",\"answered\":false,\"abandoned\":false}"
```

## Tests

```bash
npm run test:unit
```

## Persistence

**Default:** in-memory store — **not** multi-instance / serverless safe.

**Durable path:** set `DATABASE_URL`, run `npm run db:schema`, then set
`MISSED_CALL_DURABLE_STORE=1`.
`runtime.ts` then uses `createPostgresStore()` (workflows, leads, suppressions, MessageSid claims, SMS outbox).

Before Module A go-live:

1. Run `npm run db:schema` against Postgres (`DATABASE_URL`) so the base schema
   and every migration through `005_crm_webhook_dlq` are applied.
2. Set `MISSED_CALL_DURABLE_STORE=1` so `/api/health` (ops auth) can report `moduleA.ready` only with Twilio + ops auth + this flag.
3. Load complete client config via `MISSED_CALL_CLIENT_CONFIG_JSON` (Zod-validated) or full `MISSED_CALL_*` env. Production rejects demo fixtures and reserved numbers.
4. Confirm cron hits `/api/missed-call/escalations/tick` (outbox flush + escalation timers).
5. Enable Twilio Advanced Opt-Out on the Messaging Service / phone number in
   Twilio Console. Local STOP/ARRET always writes `mc_sms_suppressions`; the
   Twilio SMS adapter does **not** call a separate Opt-Out REST API and stores
   `provider_status=local_only`. Without Advanced Opt-Out, carrier-level STOP
   may not apply across Twilio — treat Console enablement as a go-live blocker.
6. Verify escalation chain snapshots at first alert and contacts every backup before owner.

See `docs/product/capability-matrix.md` for what may be advertised vs what is illustrative/planned.
