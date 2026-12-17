import type { Benefit, DemoField, DemoLine, Faq, Localized, WorkflowOutcome } from "../types";

/**
 * Helpers for the pages of the home-services trades. Each page writes its own
 * problems, call and questions; what is true of every trade (how booking,
 * quotes and prices work) is said here once, so the pages cannot drift apart
 * on what the product does.
 */

/** Both languages of one string, side by side. */
export const t = <T = string>(en: T, fr: T): Localized<T> => ({ en, fr });

export const caller = (en: string, fr: string): DemoLine => ({ speaker: "caller", text: t(en, fr) });
export const receptionist = (en: string, fr: string): DemoLine => ({
  speaker: "receptionist",
  text: t(en, fr),
});
export const field = (label: Localized, en: string, fr: string): DemoField => ({ label, value: t(en, fr) });

export const LABEL = {
  request: t("Request", "Demande"),
  address: t("Address", "Adresse"),
  urgency: t("Urgency", "Urgence"),
  time: t("Preferred time", "Moment souhaité"),
  callback: t("Callback", "Rappel"),
} as const;

export const CALLBACK_CONFIRMED = field(
  LABEL.callback,
  "Number on the call (confirmed)",
  "Numéro de l’appel (confirmé)",
);

type Exchange = WorkflowOutcome["exchange"];
export const exchange = (asked: Localized, answered: Localized): Exchange => ({
  caller: asked,
  receptionist: answered,
});

/** The visit is booked during the call: Professional, with a tested calendar. */
export const booked = (title: Localized, call: Exchange): WorkflowOutcome => ({
  kind: "confirmed",
  capability: "phoneBooking",
  exchange: call,
  title,
  body: t(
    "Professional: with your calendar connected and tested, the caller picks an open time during the call.",
    "Professional : avec votre agenda branché et testé, le client choisit une plage libre pendant l’appel.",
  ),
});

/** The preferred time is written down and the team confirms: both plans. */
export const requested = (title: Localized, call: Exchange): WorkflowOutcome => ({
  kind: "requested",
  capability: "appointmentRequests",
  exchange: call,
  title,
  body: t(
    "The day and time the caller would like go into the request, and your team confirms.",
    "Le jour et l’heure souhaités sont ajoutés à la demande, et votre équipe confirme.",
  ),
});

/** The request reaches the owner marked urgent, with the reason. */
export const flagged = (title: Localized, body: Localized, call: Exchange): WorkflowOutcome => ({
  kind: "humanFollowUp",
  capability: "urgencyFlag",
  exchange: call,
  title,
  body,
});

export const QUOTES_FOLLOWED_UP: Benefit = {
  icon: "followUp",
  title: t("Quotes followed up", "Soumissions relancées"),
  body: t(
    "A quote with no answer gets a text after one day and another after five. It stops once the customer accepts, declines or replies STOP.",
    "Une soumission sans réponse reçoit un texto après un jour et un autre après cinq. La relance s’arrête quand le client accepte, refuse ou répond STOP.",
  ),
};

export const BOOKING_FAQ: Faq = {
  q: t("Can it book the visit itself?", "Peut-il réserver la visite lui-même?"),
  a: t(
    "On Professional, yes. Once your calendar is connected and tested during setup, it checks open times and books during the call, after reading the address back. On Essential, it records the preferred day and time and your team confirms.",
    "Avec Professional, oui. Une fois votre agenda branché et testé pendant l’installation, il vérifie les plages libres et réserve pendant l’appel, après avoir relu l’adresse. Avec Essential, il note le jour et l’heure souhaités et votre équipe confirme.",
  ),
};

export const PRICE_FAQ: Faq = {
  q: t("Will it quote prices?", "Donne-t-il des prix?"),
  a: t(
    "Only the prices you give it in your business information. When it doesn't have the answer, it says your team will confirm.",
    "Seulement les prix que vous lui donnez dans les informations de votre entreprise. Quand il n’a pas la réponse, il dit que votre équipe confirmera.",
  ),
};
