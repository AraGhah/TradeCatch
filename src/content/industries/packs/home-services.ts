import type { IndustryEntry } from "../types";
import { TRADE_PAGES } from "./trade-pages";

/**
 * Home Services: the parent of every trade TradeCatch was built for. The trade
 * sections carry the contractor copy that used to live in
 * messages.industriesPage.sections, with two corrections: "Snow-removal
 * renewals" (renewal campaigns are withheld by the bulkCampaigns launch
 * switch) and "Service-area checks" (the voice agent does not check service
 * areas; only the missed-call text flow has that helper) were removed.
 */
export const HOME_SERVICES: IndustryEntry = {
  id: "home-services",
  slug: "home-services",
  kind: "sector",
  state: "published",
  intakeModel: "service-address",
  order: 10,
  title: { en: "Home services", fr: "Services résidentiels" },
  summary: {
    en: "Plumbing, heating, electrical, roofing, exterior work and snow removal.",
    fr: "Plomberie, chauffage, électricité, toiture, travaux extérieurs et déneigement.",
  },
  seo: {
    title: {
      en: "Home services: every call answered while you work",
      fr: "Services résidentiels : chaque appel répondu pendant que vous travaillez",
    },
    description: {
      en: "TradeCatch answers calls for plumbers, HVAC, electricians, roofers and exterior trades in French or English, takes the address and the problem, flags urgent requests and follows up on quotes.",
      fr: "TradeCatch répond aux appels des plombiers, frigoristes, électriciens, couvreurs et entreprises de travaux extérieurs en français ou en anglais, prend l’adresse et le problème, signale l’urgent et relance vos soumissions.",
    },
  },
  capabilities: {
    bilingualAnswering: "supported",
    requestIntake: "supported",
    urgencyFlag: "supported",
    missedCallTextBack: "supported",
    ownerAlerts: "supported",
    callHistory: "supported",
    appointmentRequests: "supported",
    phoneBooking: "supported",
    appointmentReminders: "supported",
    quoteFollowUp: "supported",
  },
  page: {
    hero: {
      eyebrow: { en: "Home services", fr: "Services résidentiels" },
      headline: {
        en: ["You're on the job.", "Your calls still get answered."],
        fr: ["Vous êtes sur le chantier.", "Vos appels sont quand même pris."],
      },
      subheading: {
        en: "When you can't pick up, TradeCatch answers in French or English, takes the address and the problem, flags what's urgent and sends you the details. On Professional, it books the visit too.",
        fr: "Quand vous ne pouvez pas répondre, TradeCatch répond en français ou en anglais, prend l’adresse et le problème, signale ce qui est urgent et vous envoie les détails. Avec Professional, il fixe aussi la visite.",
      },
    },
    photos: [
      {
        id: "home-under-sink",
        motif: "pipe",
        alt: {
          en: "A plumber working under a kitchen sink, phone face down on the counter",
          fr: "Un plombier travaille sous un évier de cuisine, son téléphone posé sur le comptoir",
        },
        caption: { en: "Under the sink", fr: "Sous l’évier" },
      },
      {
        id: "home-rooftop",
        motif: "roof",
        alt: {
          en: "A roofer on a residential roof on a clear day",
          fr: "Un couvreur sur le toit d’une maison par temps clair",
        },
        caption: { en: "On the roof", fr: "Sur le toit" },
      },
      {
        id: "home-snow",
        motif: "snow",
        alt: {
          en: "A snow-removal truck clearing a driveway at dawn",
          fr: "Une déneigeuse dégage une entrée au lever du jour",
        },
        caption: { en: "Out on the route", fr: "Sur la route" },
      },
    ],
    problems: [
      {
        title: {
          en: "The phone rings with your hands full",
          fr: "Le téléphone sonne quand vous avez les mains pleines",
        },
        body: {
          en: "Under a sink, up a ladder, driving between jobs. The homeowner with a leak doesn't wait; they call the next name on the list.",
          fr: "Sous un évier, dans une échelle, sur la route entre deux clients. Le client avec un dégât d’eau n’attend pas : il appelle le suivant sur la liste.",
        },
      },
      {
        title: {
          en: "Voicemail loses the details",
          fr: "La boîte vocale perd les détails",
        },
        body: {
          en: "Half an address, no callback number, a problem described in four words. You play phone tag before you can even plan the visit.",
          fr: "Une demi-adresse, pas de numéro de retour, un problème décrit en quatre mots. Il faut rappeler trois fois avant même de planifier la visite.",
        },
      },
      {
        title: {
          en: "Quotes go quiet",
          fr: "Les soumissions restent sans réponse",
        },
        body: {
          en: "You sent the estimate, then the next job started. Without a nudge, a good contract goes to whoever followed up first.",
          fr: "Vous avez envoyé la soumission, puis le chantier suivant a commencé. Sans relance, un beau contrat part chez celui qui a rappelé en premier.",
        },
      },
    ],
    benefits: [
      {
        icon: "languages",
        title: {
          en: "Answered in the caller's language",
          fr: "Répondu dans la langue du client",
        },
        body: {
          en: "French or English from the first word, and it follows the caller if they switch. Nobody hangs up because they were greeted in the wrong language.",
          fr: "En français ou en anglais dès le premier mot, et il suit le client s’il change de langue. Personne ne raccroche parce qu’on l’a accueilli dans la mauvaise langue.",
        },
      },
      {
        icon: "address",
        title: {
          en: "The address, read back",
          fr: "L’adresse, relue au client",
        },
        body: {
          en: "Civic number, street, unit and city are saved part by part and read back to the caller before anything is booked. Nothing is guessed or filled in.",
          fr: "Numéro civique, rue, appartement et ville sont notés un à un et relus au client avant toute réservation. Rien n’est deviné ni complété.",
        },
      },
      {
        icon: "urgent",
        title: { en: "Urgent comes first", fr: "L’urgent passe en premier" },
        body: {
          en: "A flooded basement or no heat in January is marked urgent in your alert, with the reason, instead of sitting in a list with everything else.",
          fr: "Un sous-sol inondé ou une panne de chauffage en janvier est marqué urgent dans votre alerte, avec la raison, au lieu d’attendre dans une liste.",
        },
      },
      {
        icon: "followUp",
        title: { en: "Quotes followed up", fr: "Soumissions relancées" },
        body: {
          en: "An unanswered estimate gets a text after one day and another after five, and the follow-up stops once the quote is accepted or declined.",
          fr: "Une soumission sans réponse reçoit un texto après un jour et un autre après cinq, et la relance s’arrête dès que la soumission est acceptée ou refusée.",
        },
      },
    ],
    demo: {
      setup: {
        en: "Fictional call. Tuesday, 7:40 a.m., and you're already on another job.",
        fr: "Appel fictif. Mardi, 7 h 40, et vous êtes déjà sur un autre chantier.",
      },
      lines: [
        {
          speaker: "caller",
          text: {
            en: "Hi, my water heater is leaking in the basement. Can someone come today?",
            fr: "Bonjour, mon chauffe-eau coule dans le sous-sol. Quelqu’un peut venir aujourd’hui?",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "I'm sorry to hear that. Is water still coming out, or were you able to shut it off?",
            fr: "Désolée d’entendre ça. Est-ce que l’eau coule encore, ou avez-vous pu la fermer?",
          },
        },
        {
          speaker: "caller",
          text: {
            en: "I closed the valve. I'm at 1230 rue des Érables, in Laval.",
            fr: "J’ai fermé la valve. Je suis au 1230, rue des Érables, à Laval.",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "Thank you. That's 1230 rue des Érables, Laval, is that right? And can the team reach you at this number?",
            fr: "Merci. C’est bien le 1230, rue des Érables, à Laval? Et l’équipe peut vous joindre à ce numéro?",
          },
        },
        {
          speaker: "caller",
          text: { en: "Yes to both.", fr: "Oui, les deux." },
        },
        {
          speaker: "receptionist",
          text: {
            en: "Perfect. I've marked it urgent, and the team has your details right now.",
            fr: "Parfait. Je l’ai marqué urgent, et l’équipe a vos détails dès maintenant.",
          },
        },
      ],
      fields: [
        {
          label: { en: "Request", fr: "Demande" },
          value: {
            en: "Water heater leaking in the basement, valve closed",
            fr: "Chauffe-eau qui coule au sous-sol, valve fermée",
          },
        },
        {
          label: { en: "Address", fr: "Adresse" },
          value: {
            en: "1230 rue des Érables, Laval (confirmed)",
            fr: "1230, rue des Érables, Laval (confirmée)",
          },
        },
        {
          label: { en: "Urgency", fr: "Urgence" },
          value: { en: "Urgent", fr: "Urgent" },
        },
        {
          label: { en: "Callback", fr: "Rappel" },
          value: {
            en: "Number on the call (confirmed)",
            fr: "Numéro de l’appel (confirmé)",
          },
        },
      ],
      outcome: {
        kind: "humanFollowUp",
        capability: "ownerAlerts",
        title: { en: "Owner alerted: urgent", fr: "Propriétaire alerté : urgent" },
        body: {
          en: "The summary, the confirmed address and the callback number arrive in your alert. You call back between jobs.",
          fr: "Le résumé, l’adresse confirmée et le numéro de rappel arrivent dans votre alerte. Vous rappelez entre deux chantiers.",
        },
      },
    },
    workflow: {
      inbound: { en: "A homeowner calls", fr: "Un client appelle" },
      middle: {
        en: "TradeCatch answers and takes the details",
        fr: "TradeCatch répond et prend les détails",
      },
      outcomes: [
        {
          kind: "confirmed",
          capability: "phoneBooking",
          exchange: {
            caller: {
              en: "My water heater is leaking. Can someone come Thursday?",
              fr: "Mon chauffe-eau coule. Quelqu’un peut venir jeudi?",
            },
            receptionist: {
              en: "Thursday at 10 is open. I have 1230 Saint-Denis Street, is that right?",
              fr: "Jeudi à 10 h, c’est libre. J’ai le 1230, rue Saint-Denis, c’est bien ça?",
            },
          },
          title: { en: "Visit booked", fr: "Visite réservée" },
          body: {
            en: "Professional: with your calendar connected and tested, the caller picks an open time during the call.",
            fr: "Professional : avec votre agenda branché et testé, le client choisit une plage libre pendant l’appel.",
          },
        },
        {
          kind: "requested",
          capability: "appointmentRequests",
          exchange: {
            caller: {
              en: "I'd like a quote for a new furnace, maybe Friday morning.",
              fr: "J’aimerais une soumission pour une fournaise, vendredi matin peut-être.",
            },
            receptionist: {
              en: "I've noted Friday morning. The team will call you to confirm the time.",
              fr: "Je note vendredi matin. L’équipe vous appelle pour confirmer l’heure.",
            },
          },
          title: { en: "Preferred time noted", fr: "Moment souhaité noté" },
          body: {
            en: "Essential: the day and time the caller would like go into the request, and your team confirms.",
            fr: "Essential : le jour et l’heure souhaités sont ajoutés à la demande, et votre équipe confirme.",
          },
        },
        {
          kind: "humanFollowUp",
          capability: "urgencyFlag",
          exchange: {
            caller: {
              en: "There's water all over my basement floor!",
              fr: "Il y a de l’eau partout dans mon sous-sol!",
            },
            receptionist: {
              en: "I'm marking this as urgent. What's the address, and the best number to reach you?",
              fr: "Je note que c’est urgent. Quelle est l’adresse, et le meilleur numéro pour vous joindre?",
            },
          },
          title: { en: "Urgent call flagged", fr: "Appel urgent signalé" },
          body: {
            en: "Anything urgent reaches you with the reason, so you decide who goes and when.",
            fr: "Tout ce qui est urgent vous arrive avec la raison, et vous décidez qui y va et quand.",
          },
        },
      ],
    },
    tabs: [
      {
        id: "answering",
        capability: "bilingualAnswering",
        label: { en: "Answering", fr: "Réponse" },
        title: {
          en: "A calm voice on the line, in French or English",
          fr: "Une voix posée au bout du fil, en français ou en anglais",
        },
        body: {
          en: "The receptionist greets callers under your business name and speaks the language they use.",
          fr: "La réceptionniste accueille les clients au nom de votre entreprise et parle la langue qu’ils utilisent.",
        },
        points: {
          en: [
            "Follows the caller if they switch languages",
            "Never invents prices, services or availability",
            "Texts your address and hours when a caller asks, if texting is set up",
          ],
          fr: [
            "Suit le client s’il change de langue",
            "N’invente jamais de prix, de services ni de disponibilités",
            "Texte votre adresse et vos heures sur demande, si le texto est configuré",
          ],
        },
      },
      {
        id: "intake",
        capability: "requestIntake",
        label: { en: "Intake", fr: "Prise d’information" },
        title: {
          en: "Everything you need to act, in one request",
          fr: "Tout ce qu’il faut pour agir, dans une seule demande",
        },
        body: {
          en: "Before the call ends, the request has the problem in clear words, a name, a callback number and the address of the work.",
          fr: "Avant la fin de l’appel, la demande contient le problème en mots clairs, un nom, un numéro de rappel et l’adresse des travaux.",
        },
        points: {
          en: [
            "Asks one question at a time, never twice",
            "Reads the address back before it is used",
            "Sums up the request before saying goodbye",
          ],
          fr: [
            "Pose une question à la fois, jamais deux fois",
            "Relit l’adresse avant de l’utiliser",
            "Résume la demande avant de raccrocher",
          ],
        },
      },
      {
        id: "scheduling",
        capability: "phoneBooking",
        label: { en: "Scheduling", fr: "Rendez-vous" },
        title: {
          en: "Visits booked on Professional",
          fr: "Visites réservées avec Professional",
        },
        body: {
          en: "Once your calendar is connected and tested during setup, the receptionist offers open times and books the one the caller picks.",
          fr: "Une fois votre agenda branché et testé pendant l’installation, la réceptionniste propose des plages libres et réserve celle que le client choisit.",
        },
        points: {
          en: [
            "Says it is booked only when the booking went through",
            "Moves or cancels an appointment for the number it was booked under",
            "Sends appointment reminders by text",
          ],
          fr: [
            "Dit que c’est réservé seulement quand la réservation est faite",
            "Déplace ou annule un rendez-vous pour le numéro qui l’a pris",
            "Envoie des rappels de rendez-vous par texto",
          ],
        },
      },
      {
        id: "follow-up",
        capability: "quoteFollowUp",
        label: { en: "Follow-up", fr: "Relance" },
        title: {
          en: "Missed calls and quiet quotes, followed up",
          fr: "Appels manqués et soumissions oubliées, relancés",
        },
        body: {
          en: "A missed caller gets a text within minutes. An unanswered estimate gets two polite reminders, then the follow-up stops.",
          fr: "Un appel manqué reçoit un texto en quelques minutes. Une soumission sans réponse reçoit deux rappels polis, puis la relance s’arrête.",
        },
        points: {
          en: [
            "Stops as soon as the customer replies STOP",
            "Stops once the quote is accepted or declined",
            "Every message is listed in your dashboard",
          ],
          fr: [
            "S’arrête dès que le client répond STOP",
            "S’arrête dès que la soumission est acceptée ou refusée",
            "Chaque message est listé dans votre tableau de bord",
          ],
        },
      },
    ],
    trades: [
      {
        tradeId: "plumbing",
        headline: {
          en: "Catch the urgent call before they dial another plumber",
          fr: "Captez l’appel urgent avant qu’ils composent le numéro d’un autre plombier",
        },
        focus: {
          en: [
            "Missed urgent calls",
            "Flooding flagged first",
            "Every detail recorded",
            "Repair and replacement quotes",
          ],
          fr: [
            "Appels urgents manqués",
            "Dégâts d’eau signalés en premier",
            "Chaque détail noté",
            "Soumissions de réparation et de remplacement",
          ],
        },
      },
      {
        tradeId: "hvac",
        headline: {
          en: "Capture service calls and follow up on the big install quotes",
          fr: "Captez les appels de service et relancez les grosses soumissions d’installation",
        },
        focus: {
          en: [
            "No-heat and no-cooling calls",
            "Heat-pump inquiries",
            "Replacement quotes",
            "Seasonal demand spikes",
          ],
          fr: [
            "Appels sans chauffage ou sans climatisation",
            "Demandes de thermopompe",
            "Soumissions de remplacement",
            "Pics de demande saisonniers",
          ],
        },
      },
      {
        tradeId: "electrical",
        headline: {
          en: "Flag urgent requests and follow up on unanswered estimates",
          fr: "Signalez les demandes urgentes et relancez les estimations restées sans réponse",
        },
        focus: {
          en: [
            "Urgent requests flagged first",
            "Address read back before booking",
            "Panel and rewiring estimates",
          ],
          fr: [
            "Demandes urgentes signalées en premier",
            "Adresse relue avant la réservation",
            "Estimations de panneaux et de recâblage",
          ],
        },
      },
      {
        tradeId: "roofing",
        headline: {
          en: "Follow up on every large project estimate",
          fr: "Relancez chaque estimation de gros projet",
        },
        focus: {
          en: ["Inspection requests", "Estimates", "Scheduling", "Quote follow-up"],
          fr: [
            "Demandes d’inspection",
            "Estimations",
            "Planification",
            "Relance des soumissions",
          ],
        },
      },
      {
        tradeId: "exterior",
        headline: {
          en: "Keep customers moving while you are on the job site",
          fr: "Gardez vos clients en mouvement pendant que vous êtes sur le chantier",
        },
        focus: {
          en: ["Landscaping", "Paving", "Fencing", "Excavation"],
          fr: ["Aménagement paysager", "Pavage", "Clôtures", "Excavation"],
        },
      },
      {
        tradeId: "snow-removal",
        headline: {
          en: "Take the storm-morning calls without stopping the route",
          fr: "Prenez les appels du matin de tempête sans arrêter la tournée",
        },
        focus: {
          en: [
            "Calls answered while you clear driveways",
            "Urgent access problems flagged first",
            "Seasonal contract inquiries noted",
            "Missed callers texted back",
          ],
          fr: [
            "Appels répondus pendant que vous déneigez",
            "Problèmes d’accès urgents signalés en premier",
            "Demandes de contrat saisonnier notées",
            "Appels manqués relancés par texto",
          ],
        },
      },
      {
        tradeId: "construction",
        headline: {
          en: "Turn a project idea into a request you can price",
          fr: "Transformez une idée de projet en demande prête à chiffrer",
        },
        focus: {
          en: ["Extensions and basements", "Size and timing noted", "Site visits", "Quote follow-up"],
          fr: ["Agrandissements et sous-sols", "Grandeur et échéancier notés", "Visites", "Relance des soumissions"],
        },
      },
    ],
    faqs: [
      {
        q: { en: "Does it work for my trade?", fr: "Est-ce que ça fonctionne pour mon métier?" },
        a: {
          en: "TradeCatch is built for businesses that go to the customer: plumbing, heating and cooling, electrical, roofing, renovation, landscaping, paving, fencing, excavation and snow removal. For each of them the receptionist takes the address of the work, the problem and a callback number.",
          fr: "TradeCatch est conçu pour les entreprises qui se déplacent chez le client : plomberie, chauffage et climatisation, électricité, toiture, rénovation, aménagement paysager, pavage, clôtures, excavation et déneigement. Pour chacune, la réceptionniste prend l’adresse des travaux, le problème et un numéro de rappel.",
        },
      },
      {
        q: { en: "Can it book the visit itself?", fr: "Peut-il réserver la visite lui-même?" },
        a: {
          en: "On Professional, yes. Once your calendar is connected and tested during setup, it checks open times and books during the call, after reading the address back. On Essential, it records the preferred day and time and your team confirms.",
          fr: "Avec Professional, oui. Une fois votre agenda branché et testé pendant l’installation, il vérifie les plages libres et réserve pendant l’appel, après avoir relu l’adresse. Avec Essential, il note le jour et l’heure souhaités et votre équipe confirme.",
        },
      },
      {
        q: { en: "What happens with an emergency?", fr: "Que se passe-t-il en cas d’urgence?" },
        a: {
          en: "When a caller describes danger, such as gas, fire or flooding, the request is marked as an emergency, the receptionist asks for the address and a callback number first, and you are alerted. It does not dispatch anyone and does not transfer the call.",
          fr: "Quand un client décrit un danger, comme du gaz, un feu ou une inondation, la demande est marquée comme une urgence, la réceptionniste demande d’abord l’adresse et un numéro de rappel, et vous êtes alerté. Elle n’envoie personne et ne transfère pas l’appel.",
        },
        aWhenTransfer: {
          en: "When a caller describes danger, such as gas, fire or flooding, the request is marked as an emergency, the receptionist asks for the address and a callback number first, and you are alerted. It does not dispatch anyone. On Professional, it can also put the call through to your emergency line, and takes the caller back if nobody answers.",
          fr: "Quand un client décrit un danger, comme du gaz, un feu ou une inondation, la demande est marquée comme une urgence, la réceptionniste demande d’abord l’adresse et un numéro de rappel, et vous êtes alerté. Elle n’envoie personne. Avec Professional, elle peut aussi transférer l’appel à votre ligne d’urgence, et reprend l’appelant si personne ne répond.",
        },
      },
      {
        q: { en: "Will it quote prices?", fr: "Donne-t-il des prix?" },
        a: {
          en: "Only the prices you give it in your business information. It never invents prices, services or availability; when it doesn't know, it says the team will confirm.",
          fr: "Seulement les prix que vous lui donnez dans les informations de votre entreprise. Il n’invente jamais de prix, de services ni de disponibilités; quand il ne sait pas, il dit que l’équipe confirmera.",
        },
      },
      {
        q: { en: "Does it follow up on my quotes?", fr: "Relance-t-il mes soumissions?" },
        a: {
          en: "Yes, on both plans. A quote with no answer gets a text after one day and another after five days. The follow-up stops when the quote is accepted or declined, or when the customer replies STOP.",
          fr: "Oui, avec les deux forfaits. Une soumission sans réponse reçoit un texto après un jour et un autre après cinq jours. La relance s’arrête quand la soumission est acceptée ou refusée, ou quand le client répond STOP.",
        },
      },
      {
        q: {
          en: "Can it tell a customer when the technician will arrive?",
          fr: "Peut-il dire au client quand le technicien arrivera?",
        },
        a: {
          en: "No. There is no live technician tracking, so it never gives an arrival time. If a customer says the technician is late, it apologizes and leaves a message for your team.",
          fr: "Non. Il n’y a pas de suivi des techniciens en direct, donc il ne donne jamais d’heure d’arrivée. Si un client dit que le technicien est en retard, il s’excuse et laisse un message à votre équipe.",
        },
      },
    ],
    cta: {
      title: {
        en: "Hear it take a call for your trade",
        fr: "Écoutez-le prendre un appel pour votre métier",
      },
      body: {
        en: "Book a free demo. We'll walk through a call like the ones you get, in French or English.",
        fr: "Réservez une démo gratuite. On vous montre un appel comme ceux que vous recevez, en français ou en anglais.",
      },
    },
  },
};

const tradeCapabilities = HOME_SERVICES.capabilities;

function trade(
  id: string,
  order: number,
  title: { en: string; fr: string },
  summary: { en: string; fr: string },
): IndustryEntry {
  return {
    id,
    slug: id,
    kind: "trade",
    parentId: "home-services",
    state: "published",
    intakeModel: "service-address",
    order,
    title,
    summary,
    capabilities: tradeCapabilities,
    ...(TRADE_PAGES[id] ?? { seo: { title, description: summary } }),
  };
}

/**
 * Child trades. Each is a section of the Home Services page (#trade-<id>);
 * those in trade-pages.ts also have a page of their own.
 */
export const HOME_SERVICE_TRADES: IndustryEntry[] = [
  trade(
    "plumbing",
    11,
    { en: "Plumbing", fr: "Plomberie" },
    { en: "Leaks, water heaters, drains.", fr: "Fuites, chauffe-eau, drains." },
  ),
  trade(
    "hvac",
    12,
    { en: "Heating and cooling", fr: "Chauffage et climatisation" },
    { en: "No-heat calls, heat pumps, installs.", fr: "Pannes de chauffage, thermopompes, installations." },
  ),
  trade(
    "electrical",
    13,
    { en: "Electrical", fr: "Électricité" },
    { en: "Urgent calls, panels, rewiring.", fr: "Appels urgents, panneaux, recâblage." },
  ),
  trade(
    "roofing",
    14,
    { en: "Roofing and renovation", fr: "Toiture et rénovation" },
    { en: "Inspections, estimates, big projects.", fr: "Inspections, estimations, gros projets." },
  ),
  trade(
    "exterior",
    15,
    { en: "Landscaping and exterior", fr: "Aménagement et extérieur" },
    { en: "Landscaping, paving, fencing, excavation.", fr: "Aménagement, pavage, clôtures, excavation." },
  ),
  trade(
    "snow-removal",
    16,
    { en: "Snow removal", fr: "Déneigement" },
    { en: "Storm mornings and seasonal contracts.", fr: "Matins de tempête et contrats saisonniers." },
  ),
  trade(
    "construction",
    17,
    { en: "Construction", fr: "Construction" },
    { en: "Extensions, basements, new builds.", fr: "Agrandissements, sous-sols, constructions neuves." },
  ),
];
