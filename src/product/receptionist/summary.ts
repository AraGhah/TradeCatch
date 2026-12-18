import { formatPhone, isWithheldCaller } from "@/lib/phone";
import type { LlmClient } from "./llm";
import type {
  CallIntent,
  CallOutcome,
  CallSession,
  CallSummary,
  ReceptionistConfig,
  ReceptionistLanguage,
} from "./types";

const INTENT_LABEL: Record<CallIntent, Record<ReceptionistLanguage, string>> = {
  service_request: { fr: "Demande de service", en: "Service request" },
  appointment: { fr: "Demande de rendez-vous", en: "Appointment request" },
  faq: { fr: "Question", en: "Question" },
  transfer: { fr: "Transfert", en: "Transfer" },
  message: { fr: "Message", en: "Message" },
  emergency: { fr: "URGENCE", en: "EMERGENCY" },
  other: { fr: "Appel", en: "Call" },
};

export const OUTCOME_LABEL: Record<
  CallOutcome,
  Record<ReceptionistLanguage, string>
> = {
  message_taken: { fr: "Message pris", en: "Message taken" },
  appointment_requested: {
    fr: "Rendez-vous demandé",
    en: "Appointment requested",
  },
  appointment_booked: {
    fr: "Rendez-vous réservé",
    en: "Appointment booked",
  },
  transferred: { fr: "Transféré", en: "Transferred" },
  emergency_transferred: {
    fr: "Urgence transférée",
    en: "Emergency transferred",
  },
  faq_answered: { fr: "Question répondue", en: "Question answered" },
  voicemail: { fr: "Message vocal", en: "Voicemail" },
  caller_hung_up: { fr: "L'appelant a raccroché", en: "Caller hung up" },
  failed: { fr: "Échec technique", en: "Technical failure" },
};

/** A person was heard accepting the transferred call (not merely a line picking up). */
function answeredByTeam(session: CallSession): boolean {
  return session.transfers.some(
    (t) => t.status === "completed" && t.answerConfirmed === true,
  );
}

/**
 * A number the way the owner reads it: "(514) 555-1234". A withheld caller has
 * no number to show, and is never printed as the word "anonymous".
 */
export function ownerNumberText(
  raw: string | undefined,
  lang: ReceptionistLanguage,
): string {
  const shown = !raw || isWithheldCaller(raw) ? "" : formatPhone(raw);
  if (shown) return shown;
  return lang === "fr" ? "numéro inconnu" : "unknown number";
}

function nextStepText(
  session: CallSession,
  outcome: CallOutcome,
  lang: ReceptionistLanguage,
): string {
  const fr = lang === "fr";
  const callbackRaw = session.slots.callbackE164 ?? session.fromE164;
  const callbackKnown = Boolean(callbackRaw) && !isWithheldCaller(callbackRaw);
  // Whom to call back, as the object of a full sentence ("Call back the caller
  // at (514) 555-1234."), or, with no number to call, what the owner can do.
  const callback = callbackKnown
    ? fr
      ? `le client au ${formatPhone(callbackRaw)}`
      : `the caller at ${formatPhone(callbackRaw)}`
    : fr
      ? "le client (numéro masqué)"
      : "the caller (number withheld)";
  // Someone on the team spoke with the caller: asking for a callback would be wrong.
  if (
    answeredByTeam(session) &&
    (outcome === "transferred" || outcome === "emergency_transferred")
  ) {
    return fr
      ? "Un membre de votre équipe a parlé au client pendant l'appel. Aucun rappel n'est nécessaire."
      : "Someone on your team spoke with the caller during the call. No callback is needed.";
  }
  const when = session.callbackRequest?.preferredTime;
  const wished = when
    ? fr
      ? ` Moment souhaité par le client : ${when}.`
      : ` Time the customer asked for: ${when}.`
    : "";
  const urgent =
    session.urgency?.level === "priority" || session.urgency?.level === "critical";
  const lead = urgent ? (fr ? "Demande urgente : " : "Urgent request: ") : "";
  // A call the receptionist never took: nothing was said, nothing was captured.
  if (session.activity?.declinedCode) {
    return fr
      ? `La réceptionniste n'a pas pris cet appel. Rappelez ${callback}.`
      : `The receptionist did not take this call. Call back ${callback}.`;
  }
  switch (outcome) {
    case "appointment_booked":
      return fr
        ? `Le rendez-vous est confirmé pour le ${session.booking?.label ?? "créneau indiqué dans le calendrier"}. Aucun rappel n'est nécessaire.`
        : `The appointment is confirmed for ${session.booking?.label ?? "the time shown in the calendar"}. No callback is needed.`;
    case "appointment_requested": {
      const wish = session.slots.preferredTime;
      const chosen =
        session.booking?.status === "requested" ? session.booking.label : undefined;
      const detail = chosen
        ? fr
          ? ` (créneau choisi : ${chosen})`
          : ` (time chosen: ${chosen})`
        : wish
          ? fr
            ? ` (disponibilités du client : ${wish})`
            : ` (customer availability: ${wish})`
          : "";
      return fr
        ? `${lead}Rappelez ${callback} pour confirmer le rendez-vous${detail}.`
        : `${lead}Call back ${callback} to confirm the appointment${detail}.`;
    }
    // Phone transfer is switched off; an older call recorded as transferred gets
    // the follow-up an owner can act on, never transfer wording.
    case "emergency_transferred":
      return fr
        ? `URGENT : le client a signalé une urgence. Rappelez ${callback} immédiatement.`
        : `URGENT: the caller reported an emergency. Call back ${callback} immediately.`;
    case "voicemail":
      return fr
        ? `Écoutez le message vocal, puis rappelez ${callback}.`
        : `Listen to the voicemail, then call back ${callback}.`;
    case "faq_answered":
      return fr ? "Aucun suivi n'est nécessaire." : "No follow-up is needed.";
    case "caller_hung_up":
      return session.smsRecoveryTriggeredAt
        ? fr
          ? "Le client a raccroché avant de donner tous les détails. Une relance automatique par texto a été lancée."
          : "The caller hung up before giving all the details. An automatic text follow-up has started."
        : fr
          ? `Le client a raccroché avant de donner tous les détails. Rappelez ${callback}.`
          : `The caller hung up before giving all the details. Call back ${callback}.`;
    case "failed":
      return fr
        ? `L'appel a été interrompu par un problème technique. Rappelez ${callback}.`
        : `The call was cut off by a technical problem. Call back ${callback}.`;
    default:
      return session.afterHours
        ? fr
          ? `${lead}Rappelez ${callback} dès l'ouverture.${wished}`
          : `${lead}Call back ${callback} when the office opens.${wished}`
        : fr
          ? `${lead}Rappelez ${callback} dès que possible.${wished}`
          : `${lead}Call back ${callback} as soon as possible.${wished}`;
  }
}

function knownContactText(
  session: CallSession,
  lang: ReceptionistLanguage,
): string | undefined {
  const c = session.context;
  if (!c) return undefined;
  const fr = lang === "fr";
  const parts: string[] = [];
  if (c.websiteLeadId) {
    const who = c.websiteLeadName ? ` « ${c.websiteLeadName} »` : "";
    const what = c.websiteLeadService ? ` (${c.websiteLeadService})` : "";
    const when = c.websiteLeadAt
      ? ` ${fr ? "le" : "on"} ${c.websiteLeadAt.slice(0, 10)}`
      : "";
    parts.push(
      fr
        ? `Déjà un lead web${who}${what}${when}`
        : `Already a website lead${who}${what}${when}`,
    );
  }
  if (c.priorCalls > 0) {
    parts.push(
      fr
        ? `${c.priorCalls} appel(s) précédent(s)`
        : `${c.priorCalls} earlier call(s)`,
    );
  }
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

/** Deterministic, structured summary (owner language = config.defaultLanguage). */
export function buildCallSummary(
  config: ReceptionistConfig,
  session: CallSession,
): CallSummary {
  const lang = config.defaultLanguage;
  const outcome = session.outcome ?? "caller_hung_up";
  const intent: CallIntent =
    session.urgency?.level === "critical"
      ? "emergency"
      : (session.intent ?? "other");
  const urgencyPrefix =
    session.urgency?.level === "critical"
      ? "🚨 "
      : session.urgency?.level === "priority"
        ? lang === "fr"
          ? "Prioritaire · "
          : "Priority · "
        : "";
  const who = session.slots.callerName ?? ownerNumberText(session.fromE164, lang);
  const transferred = session.transfers.find((t) => t.status === "completed");

  return {
    headline: `${urgencyPrefix}${
      outcome === "appointment_booked"
        ? lang === "fr"
          ? "Rendez-vous"
          : "Appointment"
        : INTENT_LABEL[intent][lang]
    } · ${who} (${OUTCOME_LABEL[outcome][lang]})`,
    language: session.language,
    intent,
    outcome,
    urgency: session.urgency?.level ?? "unknown",
    // Only what the caller actually said; a default "routine" has no reason.
    urgencyReason: session.urgency?.reason,
    callerE164: session.fromE164,
    callerName: session.slots.callerName,
    callbackE164: session.slots.callbackE164,
    serviceAddress: session.slots.serviceAddress,
    location: session.slots.location,
    email: session.slots.email,
    issue: session.slots.issue,
    preferredTime: session.slots.preferredTime,
    appointment:
      session.booking && session.booking.status !== "offering"
        ? {
            status: session.booking.status,
            startAt: session.booking.startAt,
            label: session.booking.label,
            appointmentId: session.booking.appointmentId,
            serviceName: session.booking.serviceName,
            notBookedReason:
              session.booking.status === "requested"
                ? session.booking.fallbackReason
                : undefined,
          }
        : undefined,
    message: session.slots.message,
    transferredTo: transferred?.targetName,
    answeredByTeam: answeredByTeam(session) || undefined,
    callbackRequest: session.callbackRequest,
    afterHours: session.afterHours,
    durationSeconds: session.durationSeconds,
    nextStep: nextStepText(session, outcome, lang),
    knownContact: knownContactText(session, lang),
  };
}

/** What the calendar says about the call, in plain words for the summary model. */
function bookingFact(session: CallSession): string {
  const booking = session.booking;
  if (booking?.status === "booked") {
    return `BOOKED and confirmed in the calendar for ${booking.label ?? booking.startAt ?? "the chosen time"}`;
  }
  if (booking?.status === "requested") {
    return booking.label
      ? `NOT booked: the caller chose ${booking.label} but it could not be confirmed in the calendar; the team must confirm it`
      : "NOT booked: requested, the team must confirm a time";
  }
  return "NOT booked during the call";
}

/** Optional prose summary of a few sentences; failures are swallowed. */
export async function generateAiSummary(
  llm: LlmClient | null,
  config: ReceptionistConfig,
  session: CallSession,
): Promise<string | undefined> {
  if (!llm) return undefined;
  const transcript = session.turns
    .filter((t) => t.speaker !== "system")
    .map(
      (t) => `${t.speaker === "agent" ? "Receptionist" : "Caller"}: ${t.text}`,
    )
    .join("\n");
  if (!transcript.trim()) return undefined;
  try {
    const text = await llm.generateText({
      system: [
        `Summarize this phone call for the owner of ${config.businessName}, written in ${config.defaultLanguage === "fr" ? "Canadian French" : "English"} only, even if the caller mixed French and English.`,
        "Write 3 to 5 complete sentences, each with a subject and a verb, in a professional tone: what the caller needs and the problem in detail (what, where in the home, since when), how urgent it is and why in the caller's own terms, when they are available, whether an appointment was booked, and anything else they asked for.",
        `Facts recorded by the system, which take precedence over the conversation: appointment ${bookingFact(session)}.`,
        "Correct spelling and grammar. Leave out greetings, filler words, speech-recognition noise and anything said twice. Keep the caller's meaning exactly.",
        "Never invent a name, address, phone number, postal code, price, time, booking or urgency that was not said. Never say an appointment is booked unless the facts above say it is. Do not mention call transfers. Copy names and addresses exactly as written in the call; do not translate them. If something was not said, leave it out.",
      ].join(" "),
      user: transcript.slice(-8000),
      maxTokens: 400,
    });
    return text.slice(0, 1600) || undefined;
  } catch (err) {
    console.warn(
      "[receptionist] AI summary skipped",
      err instanceof Error ? err.message : err,
    );
    return undefined;
  }
}
