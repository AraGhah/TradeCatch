import type { Pool } from "pg";
import {
  emptyPhoneSetup,
  phoneSetupRequestSchema,
  type PhoneSetupRecord,
  type PhoneSetupRequest,
  type ProvisionState,
} from "./model";

export type SaveResult =
  | { ok: true; record: PhoneSetupRecord }
  | { ok: false; reason: "conflict"; record: PhoneSetupRecord };

export type PhoneSetupStore = {
  /** A business that never opened the form gets an empty record at version 0. */
  get(organizationId: string): Promise<PhoneSetupRecord>;
  /** Refused when someone else saved since `expectedVersion` was read. */
  saveRequest(input: {
    organizationId: string;
    expectedVersion: number;
    request: PhoneSetupRequest;
    submit: boolean;
    actor: string;
    at: string;
  }): Promise<SaveResult>;
  /** Records what was put on the live line. A newer edit stays pending. */
  markApplied(input: {
    organizationId: string;
    version: number;
    applied: PhoneSetupRequest;
    previousPhone: unknown;
    actor: string;
    at: string;
  }): Promise<PhoneSetupRecord>;
  /** The previous live settings are back: the request is pending again. */
  markRestored(organizationId: string, actor: string, at: string): Promise<PhoneSetupRecord>;
  confirmForwarding(organizationId: string, actor: string, at: string): Promise<PhoneSetupRecord>;
  /** One atomic step from idle to purchasing. False: someone else holds it. */
  claimPurchase(organizationId: string, actor: string, at: string): Promise<boolean>;
  settlePurchase(
    organizationId: string,
    state: Exclude<ProvisionState, "purchasing">,
    actor: string,
    at: string,
  ): Promise<void>;
};

export function createMemoryPhoneSetupStore(): PhoneSetupStore {
  const rows = new Map<string, PhoneSetupRecord>();
  const read = (id: string) => rows.get(id) ?? emptyPhoneSetup(id);
  const write = (id: string, patch: Partial<PhoneSetupRecord>, actor: string, at: string) => {
    const current = read(id);
    const next = {
      ...current,
      ...patch,
      version: current.version + 1,
      updatedAt: at,
      updatedBy: actor,
    };
    rows.set(id, next);
    return structuredClone(next);
  };
  return {
    async get(id) {
      return structuredClone(read(id));
    },
    async saveRequest(input) {
      const current = read(input.organizationId);
      if (current.version !== input.expectedVersion) {
        return { ok: false, reason: "conflict", record: structuredClone(current) };
      }
      return {
        ok: true,
        record: write(
          input.organizationId,
          {
            request: input.request,
            requestStatus: input.submit ? "submitted" : "draft",
            submittedAt: input.submit ? input.at : current.submittedAt,
          },
          input.actor,
          input.at,
        ),
      };
    },
    async markApplied(input) {
      const current = read(input.organizationId);
      return write(
        input.organizationId,
        {
          applied: input.applied,
          appliedAt: input.at,
          previousPhone: input.previousPhone,
          requestStatus: current.version === input.version ? "applied" : current.requestStatus,
        },
        input.actor,
        input.at,
      );
    },
    async markRestored(id, actor, at) {
      return write(id, { requestStatus: "submitted", previousPhone: null }, actor, at);
    },
    async confirmForwarding(id, actor, at) {
      return write(id, { forwardingConfirmedAt: at }, actor, at);
    },
    async claimPurchase(id, actor, at) {
      if (read(id).provisionState !== "idle") return false;
      write(id, { provisionState: "purchasing", provisionAt: at, provisionBy: actor }, actor, at);
      return true;
    },
    async settlePurchase(id, state, actor, at) {
      write(id, { provisionState: state, provisionAt: at }, actor, at);
    },
  };
}

const iso = (value: unknown): string | null =>
  value ? new Date(value as string | Date).toISOString() : null;

const json = (value: unknown): unknown =>
  typeof value === "string" ? JSON.parse(value) : value;

function requestOf(value: unknown): PhoneSetupRequest {
  const parsed = phoneSetupRequestSchema.safeParse(json(value) ?? {});
  return parsed.success ? parsed.data : {};
}

function fromRow(row: Record<string, unknown>): PhoneSetupRecord {
  return {
    organizationId: String(row.organization_id),
    request: requestOf(row.request),
    requestStatus: row.request_status as PhoneSetupRecord["requestStatus"],
    submittedAt: iso(row.submitted_at),
    applied: row.applied ? requestOf(row.applied) : null,
    appliedAt: iso(row.applied_at),
    previousPhone: json(row.previous_phone) ?? null,
    forwardingConfirmedAt: iso(row.forwarding_confirmed_at),
    provisionState: row.provision_state as ProvisionState,
    provisionAt: iso(row.provision_at),
    provisionBy: (row.provision_by as string) ?? null,
    version: Number(row.version),
    updatedAt: iso(row.updated_at),
    updatedBy: (row.updated_by as string) ?? null,
  };
}

export function createPostgresPhoneSetupStore(pool: Pick<Pool, "query">): PhoneSetupStore {
  async function get(organizationId: string) {
    const res = await pool.query(`SELECT * FROM tc_phone_setups WHERE organization_id = $1`, [
      organizationId,
    ]);
    return res.rows[0] ? fromRow(res.rows[0]) : emptyPhoneSetup(organizationId);
  }
  return {
    get,
    async saveRequest(input) {
      const values = [
        input.organizationId,
        JSON.stringify(input.request),
        input.submit ? "submitted" : "draft",
        input.submit ? input.at : null,
        input.at,
        input.actor,
      ];
      const res =
        input.expectedVersion === 0
          ? await pool.query(
              `INSERT INTO tc_phone_setups
                 (organization_id, request, request_status, submitted_at, updated_at, updated_by)
               VALUES ($1, $2::jsonb, $3, $4, $5, $6)
               ON CONFLICT (organization_id) DO NOTHING
               RETURNING *`,
              values,
            )
          : await pool.query(
              `UPDATE tc_phone_setups
                  SET request = $2::jsonb, request_status = $3,
                      submitted_at = COALESCE($4::timestamptz, submitted_at),
                      updated_at = $5, updated_by = $6, version = version + 1
                WHERE organization_id = $1 AND version = $7
                RETURNING *`,
              [...values, input.expectedVersion],
            );
      if (res.rows[0]) return { ok: true, record: fromRow(res.rows[0]) };
      return { ok: false, reason: "conflict", record: await get(input.organizationId) };
    },
    async markApplied(input) {
      const res = await pool.query(
        `UPDATE tc_phone_setups
            SET applied = $2::jsonb, applied_at = $3, previous_phone = $4::jsonb,
                request_status = CASE WHEN version = $5 THEN 'applied' ELSE request_status END,
                updated_at = $3, updated_by = $6, version = version + 1
          WHERE organization_id = $1
          RETURNING *`,
        [
          input.organizationId,
          JSON.stringify(input.applied),
          input.at,
          JSON.stringify(input.previousPhone ?? null),
          input.version,
          input.actor,
        ],
      );
      return fromRow(res.rows[0]);
    },
    async markRestored(organizationId, actor, at) {
      const res = await pool.query(
        `UPDATE tc_phone_setups
            SET request_status = 'submitted', previous_phone = NULL,
                updated_at = $2, updated_by = $3, version = version + 1
          WHERE organization_id = $1
          RETURNING *`,
        [organizationId, at, actor],
      );
      return fromRow(res.rows[0]);
    },
    async confirmForwarding(organizationId, actor, at) {
      const res = await pool.query(
        `INSERT INTO tc_phone_setups (organization_id, forwarding_confirmed_at, updated_at, updated_by)
         VALUES ($1, $2, $2, $3)
         ON CONFLICT (organization_id) DO UPDATE
           SET forwarding_confirmed_at = $2, updated_at = $2, updated_by = $3,
               version = tc_phone_setups.version + 1
         RETURNING *`,
        [organizationId, at, actor],
      );
      return fromRow(res.rows[0]);
    },
    async claimPurchase(organizationId, actor, at) {
      const res = await pool.query(
        `INSERT INTO tc_phone_setups
           (organization_id, provision_state, provision_at, provision_by, updated_at, updated_by)
         VALUES ($1, 'purchasing', $2, $3, $2, $3)
         ON CONFLICT (organization_id) DO UPDATE
           SET provision_state = 'purchasing', provision_at = $2, provision_by = $3,
               updated_at = $2, updated_by = $3, version = tc_phone_setups.version + 1
           WHERE tc_phone_setups.provision_state = 'idle'
         RETURNING organization_id`,
        [organizationId, at, actor],
      );
      return res.rows.length === 1;
    },
    async settlePurchase(organizationId, state, actor, at) {
      await pool.query(
        `UPDATE tc_phone_setups
            SET provision_state = $2, provision_at = $3,
                updated_at = $3, updated_by = $4, version = version + 1
          WHERE organization_id = $1`,
        [organizationId, state, at, actor],
      );
    },
  };
}
