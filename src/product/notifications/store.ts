import { createId } from "@/lib/id";
import {
  applySmsStatus,
  DELIVERY_WINDOW_MS,
  dispatchCeiling,
  priorityRank,
  escalationOutcome,
} from "./delivery-policy";
import { TYPE_PRIORITY } from "./types";
import type {
  ContractorNotification,
  EscalationRule,
  NotificationDelivery,
  NotificationPayload,
  NotificationPreferences,
  NotificationRecipient,
  NotificationType,
  OutboxEvent,
  SystemAlert,
} from "./types";

/**
 * One claimed outbox event, turned into its notification. `event.updatedAt` is
 * the claim stamp claimOutbox returned: it identifies this worker's lease.
 */
export type ApplyOutboxInput = {
  event: OutboxEvent;
  /** Stored when the event matches no notification and joins no group. */
  create: ContractorNotification;
  /** Only notifications created at or after this instant are grouped into. */
  groupSinceIso: string;
  /** The group notification with this event folded in. */
  merge(group: ContractorNotification): ContractorNotification;
  nowIso: string;
};

/**
 * - created: `create` was stored; the caller fans it out, then completes the event.
 * - existing: a notification with the event's key already exists (an earlier run
 *   stored it and stopped before completing); fan it out again, then complete.
 * - grouped: folded into a recent notification; the event is already completed.
 * - stale: the lease is no longer this worker's (it expired and another run
 *   reclaimed the event, or the event was completed); nothing was changed.
 */
export type ApplyOutboxResult =
  | { outcome: "created" | "existing" | "grouped"; notification: ContractorNotification }
  | { outcome: "stale"; notification: null };

export type NotificationStore = {
  insertOutbox(row: OutboxEvent): Promise<OutboxEvent | null>;
  /**
   * Deduplicates and stores a claimed event's notification as one transaction:
   * the lease check, the lookup by idempotency key, the group lookup and
   * update, the insert, and (for a grouped event) the event's completion.
   *
   * These were separate writes. Two workers holding one event (an expired
   * lease), or two events with the same consolidate key, could each create a
   * notification or append to the group, a retry after a crash could append
   * the same event to its group twice, and two concurrent appends lost one.
   */
  applyOutboxEvent(input: ApplyOutboxInput): Promise<ApplyOutboxResult>;
  /**
   * Rewrites a notification's title and message only if nothing changed it
   * since `expectedUpdatedAt` (a group append in between wins). Never touches
   * its grouped content. False when the row moved on.
   */
  updateNotificationText(
    row: ContractorNotification,
    expectedUpdatedAt: string,
  ): Promise<boolean>;
  claimOutbox(
    limit: number,
    nowIso: string,
    type?: NotificationType,
  ): Promise<OutboxEvent[]>;
  saveOutbox(row: OutboxEvent): Promise<void>;
  findNotificationByKey(
    organizationId: string,
    key: string,
  ): Promise<ContractorNotification | null>;
  findRecentConsolidated(
    organizationId: string,
    key: string,
    sinceIso: string,
  ): Promise<ContractorNotification | null>;
  saveNotification(row: ContractorNotification): Promise<void>;
  listNotifications(organizationId: string): Promise<ContractorNotification[]>;
  getNotification(
    organizationId: string,
    id: string,
  ): Promise<ContractorNotification | null>;
  saveRecipient(row: NotificationRecipient): Promise<void>;
  listRecipients(
    organizationId: string,
    notificationId?: string,
  ): Promise<NotificationRecipient[]>;
  countUnread(organizationId: string, userId: string): Promise<number>;
  saveDelivery(
    row: NotificationDelivery,
    onlyIfNew?: boolean,
  ): Promise<NotificationDelivery | null>;
  listDeliveries(organizationId: string): Promise<NotificationDelivery[]>;
  dueDeliveries(nowIso: string): Promise<NotificationDelivery[]>;
  claimDeliveries(
    nowIso: string,
    type?: NotificationType,
    limit?: number,
  ): Promise<NotificationDelivery[]>;
  findDeliveryBySid(sid: string): Promise<NotificationDelivery | null>;
  applySmsStatus(
    sid: string,
    status: string,
    errorCode: string | undefined,
    nowIso: string,
  ): Promise<NotificationDelivery | null>;
  listUnrecoveredSms(type?: NotificationType): Promise<NotificationDelivery[]>;
  markSmsRecovered(id: string, nowIso: string): Promise<void>;
  getPreferences(
    organizationId: string,
    userId: string,
  ): Promise<NotificationPreferences | null>;
  savePreferences(row: NotificationPreferences): Promise<void>;
  getEscalation(organizationId: string): Promise<EscalationRule | null>;
  saveEscalation(row: EscalationRule): Promise<void>;
  addEscalationAttempt(input: {
    organizationId: string;
    notificationId: string;
    recipientUserId?: string;
    outcome: string;
    at: string;
  }): Promise<void>;
  listEscalationAttempts(
    organizationId: string,
    notificationId: string,
  ): Promise<{ outcome: string; at: string }[]>;
  addEvent(input: {
    organizationId: string;
    notificationId?: string;
    kind: string;
    detail?: string;
    at: string;
  }): Promise<void>;
  saveAlert(row: SystemAlert): Promise<void>;
  listAlerts(): Promise<SystemAlert[]>;
  /** Organizations with notification activity; `sinceIso` bounds the scan. */
  listOrganizations(sinceIso?: string): Promise<string[]>;
  /**
   * What reached one member between two instants, by notification type. Daily
   * summaries themselves are never counted.
   */
  countActivity(input: {
    organizationId: string;
    userId: string;
    sinceIso: string;
    untilIso: string;
  }): Promise<Partial<Record<NotificationType, number>>>;
};

export function createMemoryNotificationStore(): NotificationStore {
  const outbox = new Map<string, OutboxEvent>();
  const notes = new Map<string, ContractorNotification>();
  const recipients = new Map<string, NotificationRecipient>();
  const deliveries = new Map<string, NotificationDelivery>();
  const prefs = new Map<string, NotificationPreferences>();
  const rules = new Map<string, EscalationRule>();
  const attempts: {
    organizationId: string;
    notificationId: string;
    outcome: string;
    at: string;
  }[] = [];
  const alerts: SystemAlert[] = [];
  const reservations: { organizationId: string; at: string }[] = [];

  return {
    async insertOutbox(row) {
      const existing = [...outbox.values()].find(
        (item) =>
          item.organizationId === row.organizationId &&
          item.idempotencyKey === row.idempotencyKey,
      );
      if (existing) return null;
      outbox.set(row.id, structuredClone(row));
      return structuredClone(row);
    },
    async claimOutbox(limit, nowIso, type) {
      const rows = [...outbox.values()]
        .filter((row) => !type || row.type === type)
        .filter(
          (row) =>
            row.status === "pending" ||
            (row.status === "processing" &&
              row.updatedAt <
                new Date(Date.parse(nowIso) - 10 * 60_000).toISOString()),
        )
        .sort(
          (a, b) =>
            priorityRank(TYPE_PRIORITY[a.type]) -
              priorityRank(TYPE_PRIORITY[b.type]) ||
            a.createdAt.localeCompare(b.createdAt),
        )
        .slice(0, limit);
      for (const row of rows) {
        row.status = "processing";
        row.updatedAt = nowIso;
        outbox.set(row.id, row);
      }
      return rows.map((row) => structuredClone(row));
    },
    async saveOutbox(row) {
      outbox.set(row.id, structuredClone(row));
    },
    // No await inside: in one process this runs to completion, as the
    // PostgreSQL transaction does.
    async applyOutboxEvent({ event, create, groupSinceIso, merge, nowIso }) {
      const held = outbox.get(event.id);
      if (
        !held ||
        held.status !== "processing" ||
        held.updatedAt !== event.updatedAt
      )
        return { outcome: "stale", notification: null };
      const existing = [...notes.values()].find(
        (row) =>
          row.organizationId === event.organizationId &&
          row.idempotencyKey === event.idempotencyKey,
      );
      if (existing)
        return { outcome: "existing", notification: structuredClone(existing) };
      const key = event.payload.consolidateKey;
      const group = key
        ? [...notes.values()]
            .filter(
              (row) =>
                row.organizationId === event.organizationId &&
                row.consolidateKey === key &&
                row.createdAt >= groupSinceIso,
            )
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
        : undefined;
      if (group) {
        const merged = structuredClone(merge(structuredClone(group)));
        notes.set(group.id, merged);
        held.status = "done";
        held.updatedAt = nowIso;
        return { outcome: "grouped", notification: structuredClone(merged) };
      }
      notes.set(create.id, structuredClone(create));
      return { outcome: "created", notification: structuredClone(create) };
    },
    async updateNotificationText(row, expectedUpdatedAt) {
      const current = notes.get(row.id);
      if (
        !current ||
        current.organizationId !== row.organizationId ||
        current.updatedAt !== expectedUpdatedAt
      )
        return false;
      current.title = row.title;
      current.message = row.message;
      current.updatedAt = row.updatedAt;
      return true;
    },
    async findNotificationByKey(organizationId, key) {
      const row = [...notes.values()].find(
        (item) =>
          item.organizationId === organizationId && item.idempotencyKey === key,
      );
      return row ? structuredClone(row) : null;
    },
    async findRecentConsolidated(organizationId, key, sinceIso) {
      const row = [...notes.values()]
        .filter(
          (item) =>
            item.organizationId === organizationId &&
            item.consolidateKey === key &&
            item.createdAt >= sinceIso,
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      return row ? structuredClone(row) : null;
    },
    async saveNotification(row) {
      notes.set(row.id, structuredClone(row));
    },
    async listNotifications(organizationId) {
      return [...notes.values()]
        .filter((row) => row.organizationId === organizationId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((row) => structuredClone(row));
    },
    async getNotification(organizationId, id) {
      const row = notes.get(id);
      if (!row || row.organizationId !== organizationId) return null;
      return structuredClone(row);
    },
    async saveRecipient(row) {
      recipients.set(row.id, structuredClone(row));
    },
    async listRecipients(organizationId, notificationId) {
      return [...recipients.values()]
        .filter(
          (row) =>
            row.organizationId === organizationId &&
            (!notificationId || row.notificationId === notificationId),
        )
        .map((row) => structuredClone(row));
    },
    async countUnread(organizationId, userId) {
      let count = 0;
      for (const row of recipients.values()) {
        if (
          row.organizationId === organizationId &&
          row.userId === userId &&
          !row.readAt
        )
          count += 1;
      }
      return count;
    },
    async saveDelivery(row, onlyIfNew = false) {
      const dupe = [...deliveries.values()].find(
        (item) =>
          item.organizationId === row.organizationId &&
          item.idempotencyKey === row.idempotencyKey &&
          item.id !== row.id,
      );
      if (dupe || (onlyIfNew && deliveries.has(row.id))) return null;
      deliveries.set(row.id, structuredClone(row));
      return structuredClone(row);
    },
    async listDeliveries(organizationId) {
      return [...deliveries.values()]
        .filter((row) => row.organizationId === organizationId)
        .map((row) => structuredClone(row));
    },
    async dueDeliveries(nowIso) {
      return [...deliveries.values()]
        .filter(
          (row) =>
            row.status === "pending" &&
            (!row.nextAttemptAt || row.nextAttemptAt <= nowIso),
        )
        .map((row) => structuredClone(row));
    },
    async claimDeliveries(nowIso, type, limit = 25) {
      for (const row of deliveries.values()) {
        if (
          (row.status === "pending" ||
            (row.status === "processing" &&
              Date.parse(row.updatedAt) < Date.parse(nowIso) - 600_000)) &&
          row.attempts >= 3
        ) {
          row.status = "dead";
          row.updatedAt = nowIso;
        }
      }
      const rows = [...deliveries.values()]
        .filter(
          (row) =>
            (!type || notes.get(row.notificationId)?.type === type) &&
            ((row.status === "pending" &&
              (!row.nextAttemptAt || row.nextAttemptAt <= nowIso)) ||
              (row.status === "processing" &&
                Date.parse(row.updatedAt) < Date.parse(nowIso) - 600_000)),
        )
        .sort(
          (a, b) =>
            priorityRank(notes.get(a.notificationId)?.priority) -
              priorityRank(notes.get(b.notificationId)?.priority) ||
            a.createdAt.localeCompare(b.createdAt),
        );
      const windowStart = Date.parse(nowIso) - DELIVERY_WINDOW_MS;
      for (let i = reservations.length - 1; i >= 0; i--)
        if (Date.parse(reservations[i].at) <= windowStart)
          reservations.splice(i, 1);
      const claimed: NotificationDelivery[] = [];
      for (const row of rows) {
        if (claimed.length >= Math.max(1, Math.min(limit, 25))) break;
        if (row.channel !== "in_app") {
          const used = reservations.filter(
            (r) => r.organizationId === row.organizationId,
          ).length;
          // Rows are in priority order, so critical alerts reserve first and
          // the reserve above the base limit is theirs alone.
          if (used >= dispatchCeiling(notes.get(row.notificationId)?.priority))
            continue;
          reservations.push({ organizationId: row.organizationId, at: nowIso });
        }
        row.status = "processing";
        row.providerSid = undefined;
        row.updatedAt = nowIso;
        claimed.push(row);
      }
      return structuredClone(claimed);
    },
    async findDeliveryBySid(sid) {
      const row = [...deliveries.values()].find(
        (item) => item.providerSid === sid,
      );
      return row ? structuredClone(row) : null;
    },
    async applySmsStatus(sid, status, errorCode, nowIso) {
      const row = [...deliveries.values()].find(
        (item) => item.providerSid === sid,
      );
      if (!row) return null;
      applySmsStatus(row, status, errorCode, nowIso);
      return structuredClone(row);
    },
    async listUnrecoveredSms(type) {
      return structuredClone(
        [...deliveries.values()]
          .filter(
            (row) =>
              (!type || notes.get(row.notificationId)?.type === type) &&
              row.channel === "sms" &&
              ["failed", "dead"].includes(row.status) &&
              !row.recoveryHandledAt,
          )
          .slice(0, 25),
      );
    },
    async markSmsRecovered(id, nowIso) {
      const row = deliveries.get(id);
      if (row) row.recoveryHandledAt = nowIso;
    },
    async getPreferences(organizationId, userId) {
      return structuredClone(prefs.get(`${organizationId}:${userId}`) ?? null);
    },
    async savePreferences(row) {
      prefs.set(`${row.organizationId}:${row.userId}`, structuredClone(row));
    },
    async getEscalation(organizationId) {
      const row = rules.get(organizationId);
      return row ? structuredClone(row) : null;
    },
    async saveEscalation(row) {
      rules.set(row.organizationId, structuredClone(row));
    },
    async addEscalationAttempt(input) {
      attempts.push(input);
    },
    async listEscalationAttempts(organizationId, notificationId) {
      const history = attempts.filter(
        (row) =>
          row.organizationId === organizationId &&
          row.notificationId === notificationId &&
          !["backup_notified", "backup_queued"].includes(row.outcome),
      );
      return [
        ...history,
        ...[...deliveries.values()]
          .filter(
            (row) =>
              row.organizationId === organizationId &&
              row.notificationId === notificationId &&
              row.idempotencyKey.includes(":escalation:"),
          )
          .map((row) => ({
            outcome: escalationOutcome(row.status),
            at: row.createdAt,
          })),
      ];
    },
    async addEvent() {
      return;
    },
    async saveAlert(row) {
      if (!alerts.some((alert) => alert.id === row.id))
        alerts.push(structuredClone(row));
    },
    async listAlerts() {
      return alerts.map((row) => structuredClone(row));
    },
    async listOrganizations(sinceIso) {
      return [
        ...new Set(
          [...notes.values()]
            .filter((row) => !sinceIso || row.createdAt >= sinceIso)
            .map((row) => row.organizationId),
        ),
      ];
    },
    async countActivity({ organizationId, userId, sinceIso, untilIso }) {
      const counts: Partial<Record<NotificationType, number>> = {};
      for (const recipient of recipients.values()) {
        if (
          recipient.organizationId !== organizationId ||
          recipient.userId !== userId
        )
          continue;
        const note = notes.get(recipient.notificationId);
        if (
          !note ||
          note.type === "daily_summary" ||
          note.createdAt < sinceIso ||
          note.createdAt >= untilIso
        )
          continue;
        counts[note.type] = (counts[note.type] ?? 0) + 1;
      }
      return counts;
    },
  };
}

export function newNotificationId(prefix: string) {
  return createId(prefix);
}

export type { NotificationPayload };
