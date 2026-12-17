import type { IndustryEntry } from "../types";

/**
 * Published at the owner's request (2026-12-17) with request-only claims: the service desk
 * confirms every time. The voice agent still asks every caller for the address
 * of the work (src/product/receptionist/agent-config.ts), so this industry
 * needs an on-premises intake before a customer goes live.
 */
export const AUTOMOTIVE: IndustryEntry = {
  id: "automotive",
  slug: "auto-repair",
  kind: "sector",
  state: "published",
  intakeModel: "on-premises",
  order: 40,
  menu: {
    group: "appointment",
    order: 5,
    icon: "auto",
    line: { en: "Take vehicle service requests", fr: "Prenez les demandes d’entretien" },
  },
  title: { en: "Auto repair", fr: "Garages automobiles" },
  summary: {
    en: "Service requests with the vehicle, the work and a preferred time.",
    fr: "Demandes de service avec le véhicule, le travail et le moment souhaité.",
  },
  seo: {
    title: {
      en: "Auto repair: service calls answered while you're under the hood",
      fr: "Garages automobiles : les appels de service répondus pendant que vous êtes sous le capot",
    },
    description: {
      en: "TradeCatch answers garage and auto shop calls in French or English, notes the vehicle, the work and when the customer would like to come in, and passes the request to your service desk.",
      fr: "TradeCatch répond aux appels des garages et ateliers en français ou en anglais, note le véhicule, le travail et le moment où le client aimerait passer, puis transmet la demande à votre comptoir de service.",
    },
  },
  capabilities: {
    bilingualAnswering: "supported",
    requestIntake: "request-only",
    appointmentRequests: "request-only",
    missedCallTextBack: "supported",
    ownerAlerts: "supported",
    callHistory: "supported",
    textBusinessInfo: "supported",
    quoteFollowUp: "supported",
  },
  page: {
    hero: {
      eyebrow: { en: "Auto repair", fr: "Garages automobiles" },
      headline: {
        en: ["Calls answered", "while you're under the hood."],
        fr: ["Les appels répondus", "pendant que vous êtes sous le capot."],
      },
      subheading: {
        en: "Customers call about an oil change, a strange noise or tire season. TradeCatch answers in French or English, notes the vehicle, the work and when they'd like to come in, and passes the request to your service desk to confirm.",
        fr: "Les clients appellent pour un changement d’huile, un bruit bizarre ou la saison des pneus. TradeCatch répond en français ou en anglais, note le véhicule, le travail et le moment où ils aimeraient passer, puis transmet la demande à votre comptoir de service pour confirmation.",
      },
    },
    photos: [
      {
        id: "auto-bay",
        motif: "garage",
        alt: {
          en: "A car on a lift in a clean service bay, no brand visible",
          fr: "Une voiture sur un pont élévateur dans un atelier propre, sans marque visible",
        },
        caption: { en: "Bays full, phone covered", fr: "Ateliers pleins, téléphone couvert" },
      },
    ],
    problems: [
      {
        title: { en: "The phone rings mid-repair", fr: "Le téléphone sonne en pleine réparation" },
        body: {
          en: "Gloves on, car on the lift. Answering means stopping the job; not answering means the customer calls the shop down the street.",
          fr: "Les gants aux mains, l’auto sur le pont. Répondre, c’est arrêter le travail; ne pas répondre, c’est laisser le client appeler le garage d’à côté.",
        },
      },
      {
        title: { en: "Tire season floods the line", fr: "La saison des pneus engorge la ligne" },
        body: {
          en: "Every fall and spring, the same call comes in dozens of times a day and the desk can't keep up with the rest.",
          fr: "Chaque automne et chaque printemps, le même appel revient des dizaines de fois par jour et le comptoir ne suit plus pour le reste.",
        },
      },
      {
        title: { en: "Messages without the vehicle", fr: "Des messages sans le véhicule" },
        body: {
          en: "\"It's making a noise, call me back\" with no year, no model and no idea when they can drop it off.",
          fr: "« Ça fait un bruit, rappelez-moi », sans année, sans modèle et sans savoir quand le client peut laisser l’auto.",
        },
      },
    ],
    benefits: [
      {
        icon: "note",
        title: { en: "Vehicle and work, written down", fr: "Le véhicule et le travail, notés" },
        body: {
          en: "Year, model and what the customer needs are captured in their words in the request, ready for the service desk.",
          fr: "L’année, le modèle et ce dont le client a besoin sont notés dans ses mots, prêts pour le comptoir de service.",
        },
      },
      {
        icon: "calendar",
        title: { en: "When they can come in", fr: "Quand il peut passer" },
        body: {
          en: "The preferred day and time go into the request, and your desk confirms the slot.",
          fr: "Le jour et l’heure souhaités sont ajoutés à la demande, et votre comptoir confirme la plage.",
        },
      },
      {
        icon: "shield",
        title: { en: "No diagnosis over the phone", fr: "Aucun diagnostic au téléphone" },
        body: {
          en: "The receptionist describes the symptom as the customer said it and leaves the diagnosis and the price to your technicians.",
          fr: "La réceptionniste décrit le symptôme tel que le client l’a dit et laisse le diagnostic et le prix à vos techniciens.",
        },
      },
      {
        icon: "followUp",
        title: { en: "Estimates followed up", fr: "Estimations relancées" },
        body: {
          en: "A repair estimate with no answer gets a text after one day and another after five, then the follow-up stops.",
          fr: "Une estimation de réparation sans réponse reçoit un texto après un jour et un autre après cinq, puis la relance s’arrête.",
        },
      },
    ],
    demo: {
      setup: {
        en: "Fictional call. Monday, 10:20 a.m., both bays are busy.",
        fr: "Appel fictif. Lundi, 10 h 20, les deux portes de garage sont occupées.",
      },
      lines: [
        {
          speaker: "caller",
          text: {
            en: "Hi, I'd like my winter tires put on. It's a 2019 hatchback.",
            fr: "Bonjour, j’aimerais faire poser mes pneus d’hiver. C’est une compacte 2019.",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "Happy to take that down. When would you like to bring it in?",
            fr: "Avec plaisir, je prends ça en note. Quand aimeriez-vous l’apporter?",
          },
        },
        {
          speaker: "caller",
          text: {
            en: "Thursday after three, if you can. How much is it?",
            fr: "Jeudi après 15 h, si c’est possible. C’est combien?",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "The service desk will confirm the price with the time. Can they reach you at this number?",
            fr: "Le comptoir de service va vous confirmer le prix avec l’heure. Peut-il vous joindre à ce numéro?",
          },
        },
        {
          speaker: "caller",
          text: { en: "Yes, that's my cell.", fr: "Oui, c’est mon cellulaire." },
        },
        {
          speaker: "receptionist",
          text: {
            en: "Noted: winter tire installation, 2019 hatchback, Thursday after 3 p.m. They'll call you to confirm.",
            fr: "C’est noté : pose des pneus d’hiver, compacte 2019, jeudi après 15 h. On vous rappelle pour confirmer.",
          },
        },
      ],
      fields: [
        {
          label: { en: "Vehicle", fr: "Véhicule" },
          value: { en: "2019 hatchback", fr: "Compacte 2019" },
        },
        {
          label: { en: "Service", fr: "Service" },
          value: { en: "Winter tire installation", fr: "Pose des pneus d’hiver" },
        },
        {
          label: { en: "Preferred time", fr: "Moment souhaité" },
          value: { en: "Thursday after 3 p.m.", fr: "Jeudi après 15 h" },
        },
        {
          label: { en: "Callback", fr: "Rappel" },
          value: { en: "Number on the call (confirmed)", fr: "Numéro de l’appel (confirmé)" },
        },
      ],
      outcome: {
        kind: "requested",
        capability: "appointmentRequests",
        title: { en: "Request waiting at the desk", fr: "Demande en attente au comptoir" },
        body: {
          en: "Your service desk confirms the slot and the price with one call back.",
          fr: "Votre comptoir de service confirme la plage et le prix en un seul rappel.",
        },
      },
    },
    workflow: {
      inbound: { en: "A driver calls the shop", fr: "Un client appelle le garage" },
      middle: {
        en: "TradeCatch notes the vehicle, the work and the time",
        fr: "TradeCatch note le véhicule, le travail et le moment",
      },
      outcomes: [
        {
          kind: "requested",
          capability: "appointmentRequests",
          exchange: {
            caller: {
              en: "I need winter tires put on my 2019 Corolla, maybe Tuesday.",
              fr: "Je dois faire poser mes pneus d’hiver sur ma Corolla 2019, mardi peut-être.",
            },
            receptionist: {
              en: "I've noted the 2019 Corolla, winter tires, Tuesday. The shop will confirm the time.",
              fr: "C’est noté : Corolla 2019, pneus d’hiver, mardi. Le garage va confirmer l’heure.",
            },
          },
          title: { en: "Appointment requested", fr: "Rendez-vous demandé" },
          body: {
            en: "The preferred time waits for your desk to confirm.",
            fr: "Le moment souhaité attend la confirmation de votre comptoir.",
          },
        },
        {
          kind: "humanFollowUp",
          capability: "ownerAlerts",
          exchange: {
            caller: {
              en: "My brakes are squealing. How much will it cost?",
              fr: "Mes freins grincent. Ça va coûter combien?",
            },
            receptionist: {
              en: "The shop needs to look at it first. I'll have them call you back.",
              fr: "Le garage doit d’abord regarder. Je leur demande de vous rappeler.",
            },
          },
          title: { en: "Desk calls back", fr: "Le comptoir rappelle" },
          body: {
            en: "Prices and diagnosis stay with your team.",
            fr: "Les prix et le diagnostic restent entre les mains de votre équipe.",
          },
        },
        {
          kind: "handled",
          capability: "quoteFollowUp",
          exchange: {
            caller: {
              en: "I got your estimate. I'm still thinking about it.",
              fr: "J’ai reçu votre estimation. J’y réfléchis encore.",
            },
            receptionist: {
              en: "No problem, I'll let the shop know you called.",
              fr: "Aucun problème, je dis au garage que vous avez appelé.",
            },
          },
          title: { en: "Estimate followed up", fr: "Estimation relancée" },
          body: {
            en: "An estimate you sent gets two reminders if the customer goes quiet.",
            fr: "Une estimation envoyée reçoit deux rappels si le client ne répond pas.",
          },
        },
      ],
    },
    faqs: [
      {
        q: { en: "Can it book into my shop calendar?", fr: "Peut-il réserver dans l’agenda de mon garage?" },
        a: {
          en: "Not for auto shops today. It records the preferred day and time with the vehicle and the work, and your desk confirms.",
          fr: "Pas pour les garages pour l’instant. Il note le jour et l’heure souhaités avec le véhicule et le travail, et votre comptoir confirme.",
        },
      },
      {
        q: { en: "Will it diagnose a problem?", fr: "Va-t-il diagnostiquer un problème?" },
        a: {
          en: "No. It writes down the symptom as the customer describes it and never gives mechanical advice or a repair price it was not given.",
          fr: "Non. Il note le symptôme tel que le client le décrit et ne donne jamais de conseil mécanique ni de prix de réparation qu’on ne lui a pas fourni.",
        },
      },
      {
        q: { en: "Can it tell customers my hours and address?", fr: "Peut-il donner mes heures et mon adresse?" },
        a: {
          en: "Yes. It answers from your business information, and can text your address, phone and hours to a caller who asks, once a texting number is set up.",
          fr: "Oui. Il répond à partir des informations de votre entreprise, et peut texter votre adresse, votre téléphone et vos heures à l’appelant qui le demande, une fois un numéro de texto configuré.",
        },
      },
      {
        q: { en: "Does it follow up on repair estimates?", fr: "Relance-t-il les estimations de réparation?" },
        a: {
          en: "Yes. An estimate with no answer gets a text after one day and another after five days, and it stops when the customer accepts, declines or replies STOP.",
          fr: "Oui. Une estimation sans réponse reçoit un texto après un jour et un autre après cinq jours, et la relance s’arrête quand le client accepte, refuse ou répond STOP.",
        },
      },
      {
        q: { en: "Does it work in French?", fr: "Est-ce que ça fonctionne en français?" },
        a: {
          en: "Yes. It answers in French or English and follows the customer if they switch.",
          fr: "Oui. Il répond en français ou en anglais et suit le client s’il change de langue.",
        },
      },
    ],
    cta: {
      title: { en: "See what a busy Monday sounds like", fr: "Voyez à quoi ressemble un lundi chargé" },
      body: {
        en: "Book a free demo and we'll run a service call for your shop, in French or English.",
        fr: "Réservez une démo gratuite et on simule un appel de service pour votre garage, en français ou en anglais.",
      },
    },
  },
};
