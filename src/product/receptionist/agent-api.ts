/**
 * Shared plumbing for the voice agent's POST endpoints
 * (/api/receptionist/agent/{availability,book,draft,report}).
 *
 * Same trust model as GET /api/receptionist/agent-config: ops bearer (plus
 * X-Ops-Actor in production), the dialed number picks the business by exact
 * match, and nothing the model produced is trusted beyond being validated and
 * bounded here.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  authorizeOpsRequest,
  logOpsAccess,
  missingOpsActorResponse,
  unauthorizedOpsResponse,
} from "@/lib/ops-auth";
import { safeDatabaseErrorCode } from "@/lib/postgres-pool";
import { CALL_ID_PATTERN } from "./agent-calls";
import { getReceptionistRuntime } from "./runtime";
import type { ReceptionistConfig } from "./types";

/** Connection-level SQLSTATEs / socket errors: worth retrying, not a code defect. */
export const TRANSIENT_DB_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
  "EHOSTUNREACH",
  "57P01", // admin_shutdown
  "57P03", // cannot_connect_now
  "53300", // too_many_connections
  "08000",
  "08003",
  "08006", // connection failure
]);

/** A realistic report (200 transcript turns) is well under this. */
const MAX_BODY_BYTES = 256 * 1024;

const digits = (s: string) => s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");

const short = (max: number) => z.string().max(max).optional();

export const agentBaseSchema = z.object({
  /** The business number that was dialed (E.164). */
  number: z.string().min(10).max(20),
  /** The agent's own call id (the room name): makes every call idempotent. */
  callId: z.string().regex(CALL_ID_PATTERN),
  /** The caller's number as the carrier reported it. */
  from: short(20),
  language: z.enum(["fr", "en"]),
});

export const availabilitySchema = agentBaseSchema.extend({
  preferredTime: short(200),
  issue: short(600),
  serviceAddress: short(300),
  /** New times for this existing appointment (found earlier in the call). */
  appointmentId: short(120),
  /** The name the caller gave: required with appointmentId. */
  callerName: short(80),
});

/**
 * Existing appointments and texts. The caller is always `from` (the carrier's
 * caller ID, sent by the agent from the SIP call), never a number the model chose.
 */
export const appointmentActionSchema = z.discriminatedUnion("action", [
  agentBaseSchema.extend({ action: z.literal("find"), callerName: short(80) }),
  agentBaseSchema.extend({
    action: z.literal("move"),
    callerName: short(80),
    appointmentId: z.string().min(1).max(120),
    startAt: z.string().min(10).max(40),
  }),
  agentBaseSchema.extend({
    action: z.literal("cancel"),
    callerName: short(80),
    appointmentId: z.string().min(1).max(120),
  }),
  agentBaseSchema.extend({
    action: z.literal("text"),
    callerName: short(80),
    kind: z.enum(["business_info", "appointment"]),
    appointmentId: short(120),
  }),
]);

export const bookSchema = agentBaseSchema.extend({
  startAt: z.string().min(10).max(40),
  serviceId: short(80),
  serviceName: short(120),
  timezone: short(60),
  callerName: short(80),
  callbackE164: short(20),
  serviceAddress: short(300),
  /**
   * Re-check the address server-side and refuse an incomplete one. The LiveKit
   * agent sends it with every booking; older agents omit it (any text is kept).
   */
  strictAddress: z.boolean().optional(),
  /** What the work is, so the booked call record carries it even without a report. */
  issue: short(600),
});

const slotsSchema = z
  .object({
    callerName: short(80),
    serviceAddress: short(300),
    issue: short(600),
    callbackE164: short(20),
    preferredTime: short(200),
    message: short(600),
    service: short(120),
    project: short(300),
    location: short(120),
    email: short(120),
  })
  .partial();

export const reportSchema = agentBaseSchema.extend({
  intent: z
    .enum(["service_request", "appointment", "faq", "transfer", "message", "other"])
    .optional(),
  slots: slotsSchema.optional(),
  transcript: z
    .array(
      z.object({
        speaker: z.enum(["agent", "caller"]),
        text: z.string().max(2000),
      }),
    )
    .max(400)
    .optional(),
  transfer: z
    .object({
      targetName: short(80),
      /** The call left the agent for a person's line. */
      completed: z.boolean(),
      /**
       * A person was heard accepting (screened transfer). A SIP REFER the
       * carrier accepted is `completed` but never `answerConfirmed`.
       */
      answerConfirmed: z.boolean().optional(),
      mechanism: z.enum(["warm", "blind", "bridge"]).optional(),
      /** Every line that was rung, in order, and how each one ended. */
      attempts: z
        .array(
          z.object({
            targetName: short(80),
            mechanism: z.enum(["warm", "blind", "bridge"]).optional(),
            reason: z.enum(["caller_request", "emergency"]).optional(),
            at: z.string().datetime({ offset: true }).optional(),
            /** "connected", or the agent's failure kind ("no_answer", "voicemail"…). */
            outcome: z.string().regex(/^[a-z_]{2,40}$/),
            sipStatus: z.number().int().min(100).max(699).optional(),
            seconds: z.number().min(0).max(3600).optional(),
            /** The business's own line that was rung (E.164), never a caller's. */
            phone: z
              .string()
              .regex(/^\+[1-9]\d{7,14}$/)
              .optional(),
          }),
        )
        .max(12)
        .optional(),
      /** Sent in a second report, once the two people have hung up. */
      talkSeconds: z.number().min(0).max(24 * 3600).optional(),
    })
    .optional(),
  /** The caller asked to be called back. */
  callback: z
    .object({ preferredTime: short(200), reason: short(200) })
    .optional(),
  emergency: z.boolean().optional(),
  /** How urgent the caller said it is, and their own words for it. */
  urgency: z
    .object({
      level: z.enum(["emergency", "urgent", "not_urgent"]),
      reason: z.string().max(400).optional(),
    })
    .optional(),
  durationSeconds: z.number().min(0).max(24 * 3600).optional(),
  endReason: z.enum(["completed", "caller_hung_up", "silence", "error"]).optional(),
});

export type AgentRequestContext<S extends z.ZodType> = {
  config: ReceptionistConfig;
  body: z.infer<S>;
  runtime: ReturnType<typeof getReceptionistRuntime>;
};

export async function handleAgentRequest<S extends z.ZodType>(
  request: NextRequest,
  operation: string,
  schema: S,
  run: (ctx: AgentRequestContext<S>) => Promise<unknown>,
): Promise<Response> {
  if (!authorizeOpsRequest(request)) return unauthorizedOpsResponse();
  const audit = logOpsAccess(request, `receptionist.agent_${operation}`);
  if (audit.missingActor) return missingOpsActorResponse();

  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    // Field names only: the values may be caller speech.
    return NextResponse.json(
      {
        error: "Invalid request.",
        fields: Array.from(
          new Set(parsed.error.issues.map((i) => i.path.join("."))),
        ),
      },
      { status: 400 },
    );
  }
  const body = parsed.data as z.infer<S> & { number: string; callId: string };

  const runtime = getReceptionistRuntime();
  await runtime.refresh(false);
  // Exact number match only: an unknown number must never be answered as some
  // other business.
  const findConfig = () =>
    runtime.configs.find(
      (c) => c.enabled && digits(c.phoneNumberE164) === digits(body.number),
    );
  let config = findConfig();
  // refresh() never waits for another request's load, so a server that has just
  // started can hold no profiles at all while one is running. Telling the agent
  // "no such business" then makes it throw the call's report away. A miss is
  // checked against this request's own load before it is believed.
  if (!config) {
    await runtime.refresh(true);
    config = findConfig();
  }
  if (!config && runtime.profileLoadError) {
    return NextResponse.json(
      { error: "Temporarily unavailable." },
      { status: 503, headers: { "Retry-After": "5" } },
    );
  }
  if (!config) {
    return NextResponse.json(
      { error: "No active receptionist for that number." },
      { status: 404 },
    );
  }
  try {
    const result = await run({ config, body, runtime });
    return NextResponse.json({ ok: true, ...(result as object) });
  } catch (err) {
    // Structured and value-free: the driver message can quote row values or
    // connection details, and the report body is caller speech.
    const sqlState = safeDatabaseErrorCode(err);
    console.error(
      JSON.stringify({
        event: "tradecatch.receptionist.agent_failed",
        operation,
        callId: body.callId,
        code: err instanceof Error ? err.name : "Error",
        sqlState,
      }),
    );
    // A database that is unreachable or restarting heals itself; tell the
    // agent so it keeps retrying. Anything else is a defect and stays a 500.
    const transient = sqlState !== undefined && TRANSIENT_DB_CODES.has(sqlState);
    return NextResponse.json(
      { error: transient ? "Temporarily unavailable." : "Internal error." },
      {
        status: transient ? 503 : 500,
        headers: transient ? { "Retry-After": "5" } : {},
      },
    );
  }
}
