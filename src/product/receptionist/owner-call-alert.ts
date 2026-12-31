/**
 * What the business owner receives after each finished call: a short SMS and a
 * detailed email. Pure formatting — no I/O — so the wording is easy to test.
 *
 * Only facts the call actually produced appear. A field nobody collected is left
 * out (never "Unknown", never guessed), and the SMS carries no transcript and no
 * street address: those stay behind the signed-in dashboard link.
 */

import type { BusinessNotifyInput } from "@/lib/business-notifications";
import { formatPhone as formatDisplayPhone, isWithheldCaller } from "@/lib/phone";
import { OUTCOME_LABEL } from "./summary";
import type {
  CallSession,
  CallSummary,
  ReceptionistConfig,
  ReceptionistLanguage,
} from "./types";

type Lang = ReceptionistLanguage;

const URGENCY_LABEL: Record<CallSummary["urgency"], Record<Lang, string>> = {
  routine: { en: "Routine", fr: "Normale" },
  priority: { en: "High", fr: "Élevée" },
  critical: { en: "Emergency", fr: "Urgence" },
  unknown: { en: "Not assessed", fr: "Non évaluée" },
};

/** 126 -> "2m 06s", 45 -> "45s". */
export function formatDuration(seconds?: number): string | undefined {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0)
    return undefined;
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m === 0 ? `${s}s` : `${m}m ${String(s).padStart(2, "0")}s`;
}

/**
 * "+15145550123" -> "(514) 555-0123"; other countries in international form
 * ("+44 20 7183 8750"). A withheld caller has no number to show, so nothing is
 * printed rather than the word "anonymous". Anything unreadable is shown as
 * received, never altered.
 */
export function formatPhone(e164?: string): string | undefined {
  if (!e164 || isWithheldCaller(e164)) return undefined;
  return formatDisplayPhone(e164) || undefined;
}

/**
 * How a call the receptionist never handled ended, for the owner. Undefined for
 * every call it did handle, which reads from its outcome as always.
 */
export function unhandledCallLabel(
  session: CallSession,
  lang: Lang,
): string | undefined {
  const fr = lang === "fr";
  const origin = session.activity?.origin;
  if (session.activity?.declinedCode) {
    return fr
      ? "Non pris par la réceptionniste — rappeler"
      : "Not taken by the receptionist — call back";
  }
  if (origin !== "status_callback") return undefined;
  const provider = (session.activity?.providerStatus ?? "").toLowerCase();
  if (provider === "failed")
    return fr ? "Appel échoué — rappeler" : "Call failed — call back";
  return fr ? "Appel manqué — rappeler" : "Missed call — call back";
}

/**
 * The banner at the top of the owner email: what happened, in one glance.
 * An emergency always wins, then a booking, then anything left to do. Phone
 * transfer is switched off, so the banner never speaks of one.
 */
export function callStatusBanner(input: {
  summary: CallSummary;
  booked: boolean;
  emergency: boolean;
  needsFollowUp: boolean;
  lang: Lang;
}): NonNullable<BusinessNotifyInput["status"]> {
  const { summary, lang } = input;
  const fr = lang === "fr";
  if (input.emergency) {
    return {
      tone: "urgent",
      label: fr ? "Urgence" : "Emergency",
      detail: summary.answeredByTeam ? nextActionLabel(summary, lang) : fr
        ? "Rappelez le client immédiatement."
        : "Call the customer back immediately.",
    };
  }
  if (input.booked) {
    return {
      tone: "success",
      label: fr ? "Rendez-vous réservé" : "Appointment booked",
      detail: summary.appointment?.label || undefined,
    };
  }
  if (input.needsFollowUp && summary.urgency === "priority") {
    return {
      tone: "urgent",
      label: fr ? "Suivi urgent requis" : "Urgent follow-up required",
      detail: nextActionLabel(summary, lang),
    };
  }
  if (input.needsFollowUp) {
    return {
      tone: "action",
      label: fr ? "Suivi requis" : "Follow-up required",
      detail: nextActionLabel(summary, lang),
    };
  }
  return {
    tone: "info",
    label: fr ? "Aucune action requise" : "No action needed",
    detail: nextActionLabel(summary, lang),
  };
}

/** What the owner has to do (or that nothing is needed), from the recorded outcome. */
export function nextActionLabel(summary: CallSummary, lang: Lang): string {
  const fr = lang === "fr";
  if (summary.answeredByTeam && summary.outcome !== "appointment_booked")
    return fr ? "Votre équipe a pris l'appel" : "Your team took the call";
  switch (summary.outcome) {
    case "appointment_booked":
      return fr ? "Rendez-vous réservé" : "Appointment booked";
    case "appointment_requested":
      return fr ? "Rendez-vous à confirmer" : "Appointment to confirm";
    // Phone transfer is switched off: an older call recorded as transferred is
    // shown by what the owner has to do, never as a transfer.
    case "emergency_transferred":
      return fr ? "Urgence — rappeler immédiatement" : "Emergency — call back immediately";
    case "faq_answered":
      return fr ? "Question répondue" : "Question answered";
    case "failed":
      return fr ? "Échec technique — rappeler" : "Technical failure — call back";
    case "caller_hung_up":
      return fr ? "Appel interrompu — rappeler" : "Call dropped — call back";
    case "voicemail":
    case "message_taken":
    default:
      return fr ? "Rappel à faire" : "Callback needed";
  }
}

/** Absolute dashboard URL for one call, or undefined when no site origin is configured. */
export function dashboardCallUrl(
  lang: Lang,
  sessionId: string,
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const origin = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!origin) return undefined;
  try {
    const base = new URL(origin);
    if (base.protocol !== "https:" && base.hostname !== "localhost")
      return undefined;
    // localePrefix is "as-needed": English has no prefix.
    const path = `${lang === "fr" ? "/fr" : ""}/app/receptionist`;
    return `${base.origin}${path}?call=${encodeURIComponent(sessionId)}`;
  } catch {
    return undefined;
  }
}

function service(session: CallSession): string | undefined {
  return session.slots.service?.trim() || session.slots.project?.trim() || undefined;
}

function line(label: string, value?: string): string {
  return value ? `${label}: ${value}` : "";
}

/**
 * Where the work is. The street address, plus the city when the caller gave it
 * separately; the city alone when that is all there is, so the owner never sees
 * an empty address for a call that named a place.
 */
export function jobAddress(summary: {
  serviceAddress?: string;
  location?: string;
}): string | undefined {
  const street = summary.serviceAddress?.trim();
  const place = summary.location?.trim();
  if (street && place && !street.toLowerCase().includes(place.toLowerCase())) {
    return `${street}, ${place}`;
  }
  return street || place || undefined;
}

/** The owner SMS. The owner's language is the profile's default language. */
export function ownerCallSms(
  config: ReceptionistConfig,
  session: CallSession,
  summary: CallSummary,
): string {
  const lang = config.defaultLanguage;
  const fr = lang === "fr";
  const url = dashboardCallUrl(lang, session.id);
  const issue = summary.issue?.slice(0, 140);
  const lines = [
    fr ? "TradeCatch | Nouvel appel" : "TradeCatch | New Call",
    line(fr ? "Client" : "Customer", summary.callerName),
    line(
      fr ? "Téléphone" : "Phone",
      formatPhone(summary.callbackE164 ?? summary.callerE164),
    ),
    line(fr ? "Service" : "Service", service(session)),
    line(fr ? "Problème" : "Issue", issue),
    // Only a level the call actually established; "not assessed" is not news.
    line(
      fr ? "Urgence" : "Urgency",
      summary.urgency === "unknown"
        ? undefined
        : URGENCY_LABEL[summary.urgency][lang],
    ),
    line(fr ? "Durée" : "Duration", formatDuration(summary.durationSeconds)),
    line(
      fr ? "Statut" : "Status",
      unhandledCallLabel(session, lang) ?? nextActionLabel(summary, lang),
    ),
    url
      ? `${fr ? "Détails" : "Details"}: ${url}`
      : fr
        ? "Détails complets dans TradeCatch."
        : "View full details in TradeCatch.",
  ].filter(Boolean);
  return lines.join("\n").slice(0, 600);
}

export function ownerCallEmailSubject(
  config: ReceptionistConfig,
): string {
  const fr = config.defaultLanguage === "fr";
  return `TradeCatch | ${fr ? "Résumé d'un nouvel appel client" : "New Customer Call Summary"} · ${config.businessName}`;
}

function yesNo(value: boolean, lang: Lang): string {
  return value ? (lang === "fr" ? "Oui" : "Yes") : lang === "fr" ? "Non" : "No";
}

/** The call status in the email, without any transfer wording (transfer is off). */
function emailOutcomeLabel(outcome: CallSummary["outcome"], lang: Lang): string {
  if (outcome === "transferred") return OUTCOME_LABEL.message_taken[lang];
  if (outcome === "emergency_transferred") return lang === "fr" ? "Urgence" : "Emergency";
  return OUTCOME_LABEL[outcome][lang];
}

const NOT_BOOKED_REASON: Record<string, Record<Lang, string>> = {
  reserve_failed: {
    fr: "le calendrier n'a pas pu enregistrer la réservation",
    en: "the calendar could not save the booking",
  },
  unavailable: {
    fr: "le calendrier n'a pas répondu",
    en: "the calendar did not respond",
  },
  calendar_error: {
    fr: "le calendrier n'a pas répondu",
    en: "the calendar did not respond",
  },
  booking_disabled: {
    fr: "la réservation par téléphone est désactivée",
    en: "phone booking is turned off",
  },
  not_bookable: {
    fr: "ce service ne peut pas être réservé par téléphone",
    en: "this service cannot be booked by phone",
  },
  invalid_time: {
    fr: "l'heure choisie n'a pas pu être lue",
    en: "the chosen time could not be read",
  },
};

/**
 * The appointment line: what the calendar actually says. "Booked" only with a
 * confirmed reservation; otherwise the time the caller chose and why it is not
 * booked, so the owner knows exactly what to confirm.
 */
function appointmentLine(summary: CallSummary, lang: Lang): string {
  const fr = lang === "fr";
  const appointment = summary.appointment;
  if (appointment?.status === "booked") {
    return fr
      ? `Réservé et confirmé dans le calendrier${appointment.label ? ` : ${appointment.label}` : ""}.`
      : `Booked and confirmed in the calendar${appointment.label ? `: ${appointment.label}` : ""}.`;
  }
  if (appointment?.status === "requested") {
    const why = appointment.notBookedReason
      ? (NOT_BOOKED_REASON[appointment.notBookedReason]?.[lang] ??
        (fr ? "il n'a pas pu être confirmé dans le calendrier" : "it could not be confirmed in the calendar"))
      : undefined;
    const chosen = appointment.label
      ? fr
        ? `Le client a choisi le ${appointment.label}, mais ce rendez-vous n'est pas réservé`
        : `The customer chose ${appointment.label}, but this appointment is not booked`
      : fr
        ? "Rendez-vous demandé, mais pas encore réservé"
        : "Appointment requested, but not booked yet";
    return `${chosen}${why ? ` (${why})` : ""}. ${fr ? "À confirmer avec le client." : "Confirm it with the customer."}`;
  }
  return fr ? "Aucun rendez-vous réservé pendant l'appel." : "No appointment was booked during the call.";
}

/** "Urgent — the caller said: “c'est quand même urgent”", only when the call established it. */
function urgencyLine(summary: CallSummary, lang: Lang): string | undefined {
  if (summary.urgency === "unknown") return undefined;
  const fr = lang === "fr";
  const level =
    summary.urgency === "critical"
      ? fr ? "Urgence (danger signalé)" : "Emergency (danger reported)"
      : summary.urgency === "priority"
        ? fr ? "Urgent" : "Urgent"
        : fr ? "Non urgent" : "Not urgent";
  // A routine level nobody justified is the default, not something the caller said.
  if (summary.urgency === "routine" && !summary.urgencyReason) return undefined;
  if (!summary.urgencyReason) return level;
  return fr
    ? `${level} — le client a dit : « ${summary.urgencyReason} »`
    : `${level} — the customer said: "${summary.urgencyReason}"`;
}

/** "Yes: tomorrow morning (estimate)", only when the caller asked to be called back. */
function callbackLine(summary: CallSummary, lang: Lang): string | undefined {
  const asked = summary.callbackRequest;
  if (!asked) return undefined;
  const detail = [asked.preferredTime, asked.reason && `(${asked.reason})`]
    .filter(Boolean)
    .join(" ");
  return detail ? `${yesNo(true, lang)}${lang === "fr" ? " : " : ": "}${detail}` : yesNo(true, lang);
}

/** The detailed owner email. `to` must already be a configured, validated recipient. */
export function ownerCallEmail(
  config: ReceptionistConfig,
  session: CallSession,
  summary: CallSummary,
  to: string,
): BusinessNotifyInput {
  const lang = config.defaultLanguage;
  const fr = lang === "fr";
  const url = dashboardCallUrl(lang, session.id);
  const booked = summary.appointment?.status === "booked";
  const emergency =
    summary.urgency === "critical" || summary.outcome === "emergency_transferred";
  const needsFollowUp =
    !booked && !summary.answeredByTeam && summary.outcome !== "faq_answered";
  const spoken = session.language;
  const when = new Date(session.startedAt).toLocaleString(
    fr ? "fr-CA" : "en-CA",
    { timeZone: config.timezone, dateStyle: "medium", timeStyle: "short" },
  );

  return {
    toEmail: to,
    subject: ownerCallEmailSubject(config),
    title: fr ? "Résumé d'un nouvel appel client" : "New Customer Call Summary",
    // One email per finished call and recipient, even if the report is retried.
    // A voicemail can follow a "missed call" email about the same call: with the
    // same key the provider would drop it.
    idempotencyKey: `rcs-${session.id}-${
      session.voicemailAlertedAt ? "voicemail-" : ""
    }email-${to.toLowerCase()}`.slice(0, 256),
    status: callStatusBanner({ summary, booked, emergency, needsFollowUp, lang }),
    lines: [],
    sections: [
      {
        heading: fr ? "Informations sur l'appel" : "Call information",
        lines: [
          { label: fr ? "Date et heure" : "Date and time", value: when },
          {
            label: fr ? "Numéro de l'appelant" : "Caller number",
            value: formatPhone(summary.callerE164),
          },
          { label: fr ? "Durée" : "Duration", value: formatDuration(summary.durationSeconds) },
          { label: fr ? "Langue" : "Language", value: spoken === "fr" ? "Français" : "English" },
          {
            label: fr ? "Statut de l'appel" : "Call status",
            value:
              unhandledCallLabel(session, lang) ??
              emailOutcomeLabel(summary.outcome, lang),
          },
        ],
      },
      {
        heading: fr ? "Informations sur le client" : "Customer information",
        lines: [
          { label: fr ? "Nom" : "Name", value: summary.callerName },
          {
            label: fr ? "Numéro de rappel" : "Callback number",
            value: formatPhone(summary.callbackE164),
          },
          { label: fr ? "Courriel" : "Email", value: summary.email },
          { label: fr ? "Service demandé" : "Requested service", value: service(session) },
          { label: fr ? "Description du problème" : "Problem description", value: summary.issue },
          {
            label: fr ? "Détails du projet" : "Project details",
            // The service line already shows the project when there is no service name.
            value: session.slots.service ? session.slots.project : undefined,
          },
          { label: fr ? "Adresse" : "Address", value: jobAddress(summary) },
          {
            label: fr ? "Disponibilités du client" : "Customer availability",
            value: summary.preferredTime,
          },
          {
            label: fr ? "Demandes supplémentaires" : "Additional requests",
            value: summary.message,
          },
          {
            label: fr ? "Rappel demandé" : "Callback requested",
            value: callbackLine(summary, lang),
          },
        ],
      },
      {
        heading: fr ? "Résultat de l'appel" : "Call outcome",
        lines: [
          { label: fr ? "Urgence" : "Urgency", value: urgencyLine(summary, lang) },
          {
            label: fr ? "Statut du rendez-vous" : "Booking status",
            value: appointmentLine(summary, lang),
          },
          { label: fr ? "Suivi requis" : "Follow-up required", value: yesNo(needsFollowUp, lang) },
          { label: fr ? "Prochaine étape" : "Next step", value: summary.nextStep },
        ],
      },
      {
        heading: fr ? "Résumé de la conversation" : "Conversation summary",
        lines: [],
        // The structured fields above are authoritative; the prose is only added
        // when the summary step produced one from the real conversation.
        body: summary.aiSummary,
      },
    ],
    ...(url
      ? {
          ctaUrl: url,
          ctaLabel: fr ? "Voir l'appel dans TradeCatch" : "View call in TradeCatch",
        }
      : {}),
  };
}
