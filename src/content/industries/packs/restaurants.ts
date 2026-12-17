import type { IndustryEntry } from "../types";

/**
 * Published at the owner's request (2026-12-17) with request-only claims: a
 * reservation is always a request the restaurant confirms, never a held table.
 * Before selling it, the voice agent needs an intake for businesses the
 * customer comes to: today it asks every caller for "the street address of the
 * work" (src/product/receptionist/agent-config.ts, TAKING A REQUEST), which
 * makes no sense for a table. See capabilities.ts, requestIntake.
 */
export const RESTAURANTS: IndustryEntry = {
  id: "restaurants",
  slug: "restaurants",
  kind: "sector",
  state: "published",
  intakeModel: "on-premises",
  order: 24,
  menu: {
    group: "appointment",
    order: 1,
    icon: "restaurant",
    line: { en: "Manage reservation requests", fr: "Gérez les demandes de réservation" },
  },
  title: { en: "Restaurants", fr: "Restaurants" },
  summary: {
    en: "Reservation requests and everyday questions, answered during the rush.",
    fr: "Demandes de réservation et questions courantes, prises en charge en plein service.",
  },
  seo: {
    title: {
      en: "Restaurants: calls answered during the rush",
      fr: "Restaurants : vos appels répondus en plein service",
    },
    description: {
      en: "TradeCatch answers your restaurant's phone in French or English, takes reservation requests for your team to confirm, gives your hours and address, and passes allergy questions to you.",
      fr: "TradeCatch répond au téléphone de votre restaurant en français ou en anglais, prend les demandes de réservation à confirmer par votre équipe, donne vos heures et votre adresse, et vous transmet les questions d’allergies.",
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
      eyebrow: { en: "Restaurants", fr: "Restaurants" },
      headline: {
        en: ["The room is full.", "The phone is covered."],
        fr: ["La salle est pleine.", "Le téléphone est couvert."],
      },
      subheading: {
        en: "Calls come in when your hands are full of plates. TradeCatch answers in French or English, takes the reservation request, answers questions about your hours and address, and sends your team a clear note to confirm.",
        fr: "Les appels arrivent quand vous avez les mains pleines d’assiettes. TradeCatch répond en français ou en anglais, prend la demande de réservation, répond aux questions sur vos heures et votre adresse, puis envoie à votre équipe une note claire à confirmer.",
      },
    },
    photos: [
      {
        id: "restaurant-table",
        motif: "table",
        alt: {
          en: "A set table with a plate, a fork and a knife",
          fr: "Une table mise avec une assiette, une fourchette et un couteau",
        },
        caption: { en: "Table for four", fr: "Table pour quatre" },
      },
      {
        id: "restaurant-pass",
        motif: "bell",
        alt: {
          en: "A service bell on a kitchen pass",
          fr: "Une cloche de service sur un passe de cuisine",
        },
        caption: { en: "On the pass", fr: "Au passe" },
      },
      {
        id: "restaurant-ledger",
        motif: "ledger",
        alt: {
          en: "An open reservation book on a host stand",
          fr: "Un cahier de réservations ouvert à l’accueil",
        },
        caption: { en: "At the host stand", fr: "À l’accueil" },
      },
    ],
    problems: [
      {
        title: { en: "It rings at seven on a Friday", fr: "Ça sonne à 19 h un vendredi" },
        body: {
          en: "The busiest hour for the kitchen is also the busiest hour for the phone. Someone leaves the floor to answer, or nobody does.",
          fr: "L’heure la plus occupée en cuisine l’est aussi au téléphone. Quelqu’un quitte la salle pour répondre, ou personne ne répond.",
        },
      },
      {
        title: { en: "Hungry people don't leave voicemail", fr: "Un client affamé ne laisse pas de message" },
        body: {
          en: "They call the next place on the list. You never learn there was a table of six on the line.",
          fr: "Il appelle le prochain restaurant de la liste. Vous ne saurez jamais qu’il y avait une table de six au bout du fil.",
        },
      },
      {
        title: { en: "Names on the back of a receipt", fr: "Des noms au dos d’une facture" },
        body: {
          en: "A time without a date, a number missing a digit, an allergy nobody passed along. The details get lost between two tables.",
          fr: "Une heure sans date, un numéro à qui il manque un chiffre, une allergie que personne n’a transmise. Les détails se perdent entre deux tables.",
        },
      },
    ],
    benefits: [
      {
        icon: "calendar",
        title: { en: "Reservation requests, complete", fr: "Des demandes de réservation complètes" },
        body: {
          en: "The date, the time, the number of guests and a name, written down in one request. Your team checks the book and confirms with the guest.",
          fr: "La date, l’heure, le nombre de convives et un nom, notés dans une seule demande. Votre équipe vérifie le cahier et confirme avec le client.",
        },
      },
      {
        icon: "text",
        title: { en: "Hours and address, answered", fr: "Vos heures et votre adresse, données" },
        body: {
          en: "It answers from the information you give it, and can text your address and hours once a texting number is set up.",
          fr: "Il répond à partir de l’information que vous lui donnez, et peut texter votre adresse et vos heures une fois un numéro de texto configuré.",
        },
      },
      {
        icon: "shield",
        title: { en: "No guessing about allergies", fr: "Aucune supposition sur les allergies" },
        body: {
          en: "An allergy is noted and passed to your team. The receptionist never says a dish is safe.",
          fr: "Une allergie est notée et transmise à votre équipe. La réceptionniste ne dit jamais qu’un plat est sans danger.",
        },
      },
      {
        icon: "followUp",
        title: { en: "Missed callers texted back", fr: "Les appels manqués relancés par texto" },
        body: {
          en: "If a call slips through, the guest gets a text within minutes, so the table isn't lost to the place next door.",
          fr: "Si un appel passe entre les mailles, le client reçoit un texto en quelques minutes, pour que la table n’aille pas au restaurant d’à côté.",
        },
      },
    ],
    demo: {
      setup: {
        en: "Fictional call. Friday, 6:50 p.m., every table is seated.",
        fr: "Appel fictif. Vendredi, 18 h 50, toutes les tables sont occupées.",
      },
      lines: [
        {
          speaker: "caller",
          text: {
            en: "Hi, do you have a table for four tomorrow around seven?",
            fr: "Bonjour, avez-vous une table pour quatre demain vers 19 h?",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "I can take your request for four tomorrow at seven, and the restaurant will confirm it with you. What name should I put it under?",
            fr: "Je peux prendre votre demande pour quatre demain à 19 h, et le restaurant va la confirmer avec vous. À quel nom?",
          },
        },
        {
          speaker: "caller",
          text: {
            en: "Karim. One of us has a nut allergy. Is the menu okay for that?",
            fr: "Karim. Une personne est allergique aux noix. Est-ce que le menu convient?",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "I can't say for sure, so I'll note the nut allergy for the kitchen to answer. Is this the best number to reach you?",
            fr: "Je ne peux pas vous l’assurer, alors je note l’allergie aux noix pour que la cuisine vous réponde. Est-ce le meilleur numéro pour vous joindre?",
          },
        },
        {
          speaker: "caller",
          text: {
            en: "Yes. And how late are you open?",
            fr: "Oui. Et vous fermez à quelle heure?",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "We're open until eleven tomorrow. Thank you, Karim. The restaurant will call you back to confirm the table.",
            fr: "On ferme à 23 h demain. Merci, Karim. Le restaurant va vous rappeler pour confirmer la table.",
          },
        },
      ],
      fields: [
        { label: { en: "Name", fr: "Nom" }, value: { en: "Karim", fr: "Karim" } },
        {
          label: { en: "Reservation request", fr: "Demande de réservation" },
          value: { en: "4 guests, tomorrow at 7 p.m.", fr: "4 convives, demain à 19 h" },
        },
        {
          label: { en: "For the kitchen", fr: "Pour la cuisine" },
          value: {
            en: "Nut allergy, wants an answer before coming",
            fr: "Allergie aux noix, veut une réponse avant de venir",
          },
        },
        {
          label: { en: "Callback", fr: "Rappel" },
          value: { en: "The number they called from", fr: "Le numéro utilisé pour l’appel" },
        },
      ],
      outcome: {
        kind: "requested",
        capability: "appointmentRequests",
        title: { en: "Request ready to confirm", fr: "Demande prête à confirmer" },
        body: {
          en: "Your team checks the book, answers the allergy question and confirms with one call.",
          fr: "Votre équipe vérifie le cahier, répond à la question d’allergie et confirme en un appel.",
        },
      },
    },
    workflow: {
      inbound: { en: "A guest calls your restaurant", fr: "Un client appelle votre restaurant" },
      middle: {
        en: "TradeCatch answers and takes the request",
        fr: "TradeCatch répond et prend la demande",
      },
      outcomes: [
        {
          kind: "requested",
          capability: "appointmentRequests",
          exchange: {
            caller: {
              en: "A table for four tomorrow at seven, please.",
              fr: "Une table pour quatre demain à 19 h, s’il vous plaît.",
            },
            receptionist: {
              en: "I've noted four guests, tomorrow at seven. The restaurant will confirm it with you.",
              fr: "C’est noté : quatre convives, demain à 19 h. Le restaurant va confirmer avec vous.",
            },
          },
          title: { en: "Reservation requested", fr: "Réservation demandée" },
          body: {
            en: "Date, time and number of guests wait for your team to confirm.",
            fr: "La date, l’heure et le nombre de convives attendent la confirmation de votre équipe.",
          },
        },
        {
          kind: "handled",
          capability: "textBusinessInfo",
          exchange: {
            caller: {
              en: "Are you open Sunday, and where are you exactly?",
              fr: "Êtes-vous ouverts dimanche, et vous êtes où exactement?",
            },
            receptionist: {
              en: "We're open Sunday from five. I can text you the address.",
              fr: "On ouvre à 17 h dimanche. Je peux vous texter l’adresse.",
            },
          },
          title: { en: "Question answered", fr: "Réponse donnée" },
          body: {
            en: "Your hours and address, from your own information. Texted on request once texting is set up.",
            fr: "Vos heures et votre adresse, selon votre propre information. Textées sur demande une fois le texto configuré.",
          },
        },
        {
          kind: "humanFollowUp",
          capability: "ownerAlerts",
          exchange: {
            caller: {
              en: "We're thirty people for a birthday. Can you do a set menu?",
              fr: "On est trente pour un anniversaire. Faites-vous un menu fixe?",
            },
            receptionist: {
              en: "I'll pass that to the manager. What date, and what number can they call?",
              fr: "Je transmets ça à la gérance. Pour quelle date, et à quel numéro vous rappeler?",
            },
          },
          title: { en: "Passed to the manager", fr: "Transmis à la gérance" },
          body: {
            en: "Large groups, allergies and complaints reach a person, with the details.",
            fr: "Les grands groupes, les allergies et les plaintes arrivent à une personne, avec les détails.",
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
          en: "Picked up during the rush, in French or English",
          fr: "Répondu en plein service, en français ou en anglais",
        },
        body: {
          en: "Guests are greeted under your restaurant's name and answered in the language they speak.",
          fr: "Les clients sont accueillis au nom de votre restaurant et servis dans la langue qu’ils parlent.",
        },
        points: {
          en: [
            "Follows the guest if they switch languages",
            "Answers only from the information you approve",
            "Never invents a price, a dish or an open table",
          ],
          fr: [
            "Suit le client s’il change de langue",
            "Répond seulement avec l’information que vous approuvez",
            "N’invente jamais un prix, un plat ni une table libre",
          ],
        },
      },
      {
        id: "reservations",
        capability: "appointmentRequests",
        label: { en: "Reservations", fr: "Réservations" },
        title: {
          en: "A request your team can confirm in one call",
          fr: "Une demande que votre équipe confirme en un appel",
        },
        body: {
          en: "The receptionist records what the guest wants and says the restaurant will confirm. Your book stays in your hands.",
          fr: "La réceptionniste note ce que le client souhaite et dit que le restaurant va confirmer. Votre cahier reste entre vos mains.",
        },
        points: {
          en: [
            "Date, time and number of guests in one note",
            "Special requests in the guest's own words",
            "Never tells a guest that a table is held",
          ],
          fr: [
            "Date, heure et nombre de convives dans une seule note",
            "Les demandes spéciales dans les mots du client",
            "Ne dit jamais à un client qu’une table est réservée",
          ],
        },
      },
      {
        id: "after",
        capability: "callHistory",
        label: { en: "After the call", fr: "Après l’appel" },
        title: {
          en: "Everything waiting when service slows down",
          fr: "Tout vous attend quand le service se calme",
        },
        body: {
          en: "You are alerted with a summary, and every call stays in your dashboard.",
          fr: "Vous recevez une alerte avec un résumé, et chaque appel reste dans votre tableau de bord.",
        },
        points: {
          en: [
            "A summary after each handled call",
            "A text to callers you missed",
            "Every call listed with its details",
          ],
          fr: [
            "Un résumé après chaque appel pris",
            "Un texto aux appels manqués",
            "Chaque appel listé avec ses détails",
          ],
        },
      },
    ],
    faqs: [
      {
        q: {
          en: "Does it book the table itself?",
          fr: "Est-ce qu’il réserve la table lui-même?",
        },
        a: {
          en: "Not for restaurants today. It takes the date, the time, the number of guests and a name, tells the guest that the restaurant will confirm, and alerts your team. It never says a table is held.",
          fr: "Pas pour les restaurants pour l’instant. Il note la date, l’heure, le nombre de convives et un nom, dit au client que le restaurant va confirmer, et avertit votre équipe. Il ne dit jamais qu’une table est réservée.",
        },
      },
      {
        q: {
          en: "Does it connect to my reservation software?",
          fr: "Est-il relié à mon logiciel de réservation?",
        },
        a: {
          en: "No. It is not connected to any reservation system, so your team enters the confirmed table as it does now.",
          fr: "Non. Il n’est relié à aucun système de réservation. Votre équipe inscrit la table confirmée comme elle le fait déjà.",
        },
      },
      {
        q: {
          en: "What does it say about allergies?",
          fr: "Que dit-il au sujet des allergies?",
        },
        a: {
          en: "It never says a dish is safe. It notes the allergy in the guest's words and tells them your team will answer.",
          fr: "Il ne dit jamais qu’un plat est sans danger. Il note l’allergie dans les mots du client et lui dit que votre équipe va répondre.",
        },
      },
      {
        q: { en: "Can it take takeout orders?", fr: "Peut-il prendre des commandes pour emporter?" },
        a: {
          en: "No. It does not take orders or payments. It can pass a message to your team or give the hours you set for takeout.",
          fr: "Non. Il ne prend ni commande ni paiement. Il peut transmettre un message à votre équipe ou donner les heures que vous avez fixées pour les commandes à emporter.",
        },
      },
      {
        q: {
          en: "Can it answer questions about the menu?",
          fr: "Peut-il répondre aux questions sur le menu?",
        },
        a: {
          en: "Only from what you put in your business information. When it doesn't know, it says so and leaves the question for your team.",
          fr: "Seulement à partir de ce que vous inscrivez dans l’information de votre entreprise. Quand il ne sait pas, il le dit et laisse la question à votre équipe.",
        },
      },
    ],
    cta: {
      title: { en: "Hear it take your Friday night calls", fr: "Écoutez-le prendre vos appels du vendredi soir" },
      body: {
        en: "Book a free demo. We'll walk through a reservation request for your restaurant, in French or English.",
        fr: "Réservez une démo gratuite. On parcourt une demande de réservation pour votre restaurant, en français ou en anglais.",
      },
    },
  },
};
