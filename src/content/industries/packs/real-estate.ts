import type { IndustryEntry } from "../types";

/**
 * Published at the owner's request (2026-12-17) with request-only claims: the broker
 * confirms every time. The voice agent still asks every caller for the address
 * of the work (src/product/receptionist/agent-config.ts), so this industry
 * needs an on-premises intake before a customer goes live.
 */
export const REAL_ESTATE: IndustryEntry = {
  id: "real-estate",
  slug: "real-estate",
  kind: "sector",
  state: "published",
  intakeModel: "on-premises",
  order: 30,
  menu: {
    group: "appointment",
    order: 4,
    icon: "realEstate",
    line: { en: "Capture leads and visit requests", fr: "Captez les demandes de visite" },
  },
  title: { en: "Real estate", fr: "Immobilier" },
  summary: {
    en: "Showing requests with the property and the caller's availability.",
    fr: "Demandes de visite avec la propriété et les disponibilités de l’appelant.",
  },
  seo: {
    title: {
      en: "Real estate: showing requests answered while you're at a showing",
      fr: "Immobilier : les demandes de visite répondues pendant que vous faites visiter",
    },
    description: {
      en: "TradeCatch answers buyer and renter calls in French or English, notes which property they called about and when they'd like to visit, and sends the request to you to confirm. It never invents listing details.",
      fr: "TradeCatch répond aux acheteurs et aux locataires en français ou en anglais, note la propriété qui les intéresse et le moment souhaité pour la visite, puis vous envoie la demande à confirmer. Il n’invente jamais de détails sur une inscription.",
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
  },
  page: {
    hero: {
      eyebrow: { en: "Real estate", fr: "Immobilier" },
      headline: {
        en: ["Showing requests answered", "while you're at a showing."],
        fr: ["Les demandes de visite répondues", "pendant que vous faites visiter."],
      },
      subheading: {
        en: "Buyers call about a sign or a listing whenever it suits them. TradeCatch answers in French or English, notes the property and when they'd like to see it, and sends the request to you to confirm. It never guesses a price or an availability.",
        fr: "Les acheteurs appellent pour une pancarte ou une inscription au moment qui leur convient. TradeCatch répond en français ou en anglais, note la propriété et le moment souhaité pour la visite, puis vous envoie la demande à confirmer. Il ne devine jamais un prix ni une disponibilité.",
      },
    },
    photos: [
      {
        id: "re-sign",
        motif: "keys",
        alt: {
          en: "A set of house keys handed over on a front porch",
          fr: "Un trousseau de clés remis sur une galerie",
        },
        caption: { en: "From sign call to showing", fr: "De l’appel à la visite" },
      },
    ],
    problems: [
      {
        title: { en: "Sign calls during showings", fr: "Des appels de pancarte en pleine visite" },
        body: {
          en: "You're walking clients through a kitchen when the phone rings about another property. You can't answer, and the caller tries the next broker.",
          fr: "Vous faites visiter une cuisine quand le téléphone sonne pour une autre propriété. Vous ne pouvez pas répondre, et l’appelant essaie le courtier suivant.",
        },
      },
      {
        title: { en: "\"Which house was it?\"", fr: "« C’était quelle maison? »" },
        body: {
          en: "A voicemail about \"the place on the corner\" doesn't tell you which listing, which unit or when the caller is free.",
          fr: "Un message sur « la maison du coin » ne dit ni quelle inscription, ni quel logement, ni quand l’appelant est libre.",
        },
      },
      {
        title: { en: "Evening interest cools overnight", fr: "L’intérêt du soir refroidit pendant la nuit" },
        body: {
          en: "Buyers browse after work. By the time you call back the next morning, they've booked a visit elsewhere.",
          fr: "Les acheteurs magasinent après le travail. Quand vous rappelez le lendemain matin, ils ont déjà réservé une visite ailleurs.",
        },
      },
    ],
    benefits: [
      {
        icon: "address",
        title: { en: "The property they called about", fr: "La propriété qui les intéresse" },
        body: {
          en: "The address or the sign the caller mentions is written into the request in their words, so you know which listing they mean.",
          fr: "L’adresse ou la pancarte mentionnée par l’appelant est notée dans la demande, dans ses mots, pour que vous sachiez de quelle inscription il parle.",
        },
      },
      {
        icon: "calendar",
        title: { en: "When they'd like to visit", fr: "Quand il aimerait visiter" },
        body: {
          en: "The caller's preferred day and time go into the request. You confirm the showing yourself.",
          fr: "Le jour et l’heure souhaités sont ajoutés à la demande. C’est vous qui confirmez la visite.",
        },
      },
      {
        icon: "same",
        title: { en: "The same questions for everyone", fr: "Les mêmes questions pour tous" },
        body: {
          en: "Name, number, property and availability. The receptionist does not ask about financing, family or background, and does not screen callers.",
          fr: "Nom, numéro, propriété et disponibilités. La réceptionniste ne pose pas de questions sur le financement, la famille ou les origines, et ne filtre pas les appelants.",
        },
      },
      {
        icon: "shield",
        title: { en: "No guessing about listings", fr: "Aucune supposition sur les inscriptions" },
        body: {
          en: "It is not connected to any listing service, so it never states a price or says a property is available. Those answers come from you.",
          fr: "Il n’est relié à aucun service d’inscriptions, donc il n’annonce jamais un prix et ne dit jamais qu’une propriété est disponible. Ces réponses viennent de vous.",
        },
      },
    ],
    demo: {
      setup: {
        en: "Fictional call. Thursday, 6:50 p.m., you're at a showing across town.",
        fr: "Appel fictif. Jeudi, 18 h 50, vous faites visiter à l’autre bout de la ville.",
      },
      lines: [
        {
          speaker: "caller",
          text: {
            en: "Hi, I'm calling about the condo for sale on rue Fleury. I saw your sign.",
            fr: "Bonjour, j’appelle pour le condo à vendre sur la rue Fleury. J’ai vu votre pancarte.",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "Thanks for calling. I can take a visit request. What's the address on the sign?",
            fr: "Merci d’appeler. Je peux prendre une demande de visite. Quelle est l’adresse sur la pancarte?",
          },
        },
        {
          speaker: "caller",
          text: {
            en: "2045 rue Fleury, unit 3. Is it still available? What's the price?",
            fr: "Le 2045, rue Fleury, unité 3. Est-ce qu’il est encore disponible? C’est combien?",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "I don't have the details of that listing, so I won't guess. The broker will confirm with you. When would you like to see it?",
            fr: "Je n’ai pas les détails de cette inscription, alors je ne veux pas deviner. Le courtier va vous confirmer tout ça. Quand aimeriez-vous la visiter?",
          },
        },
        {
          speaker: "caller",
          text: {
            en: "Saturday morning, if possible.",
            fr: "Samedi matin, si possible.",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "Noted. The broker will call you at this number to confirm the visit.",
            fr: "C’est noté. Le courtier va vous rappeler à ce numéro pour confirmer la visite.",
          },
        },
      ],
      fields: [
        {
          label: { en: "Property", fr: "Propriété" },
          value: { en: "2045 rue Fleury, unit 3", fr: "2045, rue Fleury, unité 3" },
        },
        {
          label: { en: "Request", fr: "Demande" },
          value: { en: "Visit, Saturday morning", fr: "Visite, samedi matin" },
        },
        {
          label: { en: "Questions to answer", fr: "Questions à répondre" },
          value: { en: "Availability and price", fr: "Disponibilité et prix" },
        },
        {
          label: { en: "Callback", fr: "Rappel" },
          value: { en: "Number on the call", fr: "Numéro de l’appel" },
        },
      ],
      outcome: {
        kind: "requested",
        capability: "appointmentRequests",
        title: { en: "Visit request sent to the broker", fr: "Demande de visite envoyée au courtier" },
        body: {
          en: "You see the property, the preferred time and the caller's questions, and confirm the showing yourself.",
          fr: "Vous voyez la propriété, le moment souhaité et les questions de l’appelant, et vous confirmez la visite vous-même.",
        },
      },
    },
    workflow: {
      inbound: { en: "A buyer calls about a sign", fr: "Un acheteur appelle pour une pancarte" },
      middle: {
        en: "TradeCatch notes the property and the visit request",
        fr: "TradeCatch note la propriété et la demande de visite",
      },
      outcomes: [
        {
          kind: "requested",
          capability: "appointmentRequests",
          exchange: {
            caller: {
              en: "I saw your sign on Laurier Street. Could I visit Saturday?",
              fr: "J’ai vu votre pancarte rue Laurier. Je pourrais visiter samedi?",
            },
            receptionist: {
              en: "I've noted Laurier Street, Saturday. The broker will confirm the visit with you.",
              fr: "C’est noté : rue Laurier, samedi. Le courtier va confirmer la visite avec vous.",
            },
          },
          title: { en: "Visit requested", fr: "Visite demandée" },
          body: {
            en: "The preferred day and time wait for your confirmation.",
            fr: "Le jour et l’heure souhaités attendent votre confirmation.",
          },
        },
        {
          kind: "humanFollowUp",
          capability: "ownerAlerts",
          exchange: {
            caller: {
              en: "Is the price negotiable?",
              fr: "Est-ce que le prix est négociable?",
            },
            receptionist: {
              en: "That's a question for the broker. What's the best number to reach you?",
              fr: "C’est une question pour le courtier. Quel est le meilleur numéro pour vous joindre?",
            },
          },
          title: { en: "Broker calls back", fr: "Le courtier rappelle" },
          body: {
            en: "Price and availability questions come to you, never answered by guesswork.",
            fr: "Les questions de prix et de disponibilité vous reviennent, jamais devinées.",
          },
        },
        {
          kind: "handled",
          capability: "missedCallTextBack",
          exchange: {
            caller: {
              en: "I called earlier and nobody picked up.",
              fr: "J’ai appelé plus tôt et personne n’a répondu.",
            },
            receptionist: {
              en: "Thanks for trying again. Which property are you calling about?",
              fr: "Merci d’avoir réessayé. Vous appelez pour quelle propriété?",
            },
          },
          title: { en: "Missed caller texted", fr: "Appel manqué relancé par texto" },
          body: {
            en: "If a call is missed, the caller gets a text inviting them to leave their request.",
            fr: "Si un appel est manqué, l’appelant reçoit un texto qui l’invite à laisser sa demande.",
          },
        },
      ],
    },
    faqs: [
      {
        q: { en: "Does it know my listings?", fr: "Connaît-il mes inscriptions?" },
        a: {
          en: "No. It is not connected to any listing service and never states a price or an availability. It writes down the property the caller mentions and passes their questions to you.",
          fr: "Non. Il n’est relié à aucun service d’inscriptions et n’annonce jamais un prix ni une disponibilité. Il note la propriété mentionnée par l’appelant et vous transmet ses questions.",
        },
      },
      {
        q: { en: "Can it book showings in my calendar?", fr: "Peut-il réserver des visites dans mon agenda?" },
        a: {
          en: "Not for real estate today. It records the day and time the caller would like, and you confirm the showing.",
          fr: "Pas en immobilier pour l’instant. Il note le jour et l’heure souhaités par l’appelant, et vous confirmez la visite.",
        },
      },
      {
        q: { en: "Does it screen buyers or renters?", fr: "Filtre-t-il les acheteurs ou les locataires?" },
        a: {
          en: "No. Every caller is asked the same practical questions: name, number, property and availability. It does not ask about financing, family or background.",
          fr: "Non. Chaque appelant reçoit les mêmes questions pratiques : nom, numéro, propriété et disponibilités. Il ne pose aucune question sur le financement, la famille ou les origines.",
        },
      },
      {
        q: { en: "Can callers speak French or English?", fr: "Les appelants peuvent-ils parler français ou anglais?" },
        a: {
          en: "Yes. It answers in either language and follows the caller if they switch.",
          fr: "Oui. Il répond dans l’une ou l’autre langue et suit l’appelant s’il change de langue.",
        },
      },
      {
        q: { en: "What if a call is missed?", fr: "Et si un appel est manqué?" },
        a: {
          en: "The caller gets a text within minutes inviting them to leave their request, and the conversation appears in your dashboard.",
          fr: "L’appelant reçoit un texto en quelques minutes qui l’invite à laisser sa demande, et l’échange apparaît dans votre tableau de bord.",
        },
      },
    ],
    cta: {
      title: { en: "Talk through your listing calls with us", fr: "Parlons de vos appels d’inscriptions" },
      body: {
        en: "Book a free demo and tell us how buyers reach you today. We'll show what TradeCatch captures and what stays with you.",
        fr: "Réservez une démo gratuite et dites-nous comment les acheteurs vous joignent aujourd’hui. On vous montre ce que TradeCatch prend en note et ce qui reste entre vos mains.",
      },
    },
  },
};
