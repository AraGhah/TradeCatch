import type { IndustryEntry } from "../types";

/**
 * Property management: maintenance calls happen at the tenant's address, so
 * the receptionist's address-first intake fits as it is (street, unit, the
 * problem described for whoever does the repair). Copy never promises a
 * dispatch or an arrival time, and never implies the receptionist knows
 * anything about other tenants or units.
 */
export const PROPERTY_MANAGEMENT: IndustryEntry = {
  id: "property-management",
  slug: "property-management",
  kind: "sector",
  state: "published",
  intakeModel: "service-address",
  order: 20,
  title: { en: "Property management", fr: "Gestion immobilière" },
  summary: {
    en: "Maintenance requests with the building, the unit and the urgency.",
    fr: "Demandes d’entretien avec l’immeuble, le logement et l’urgence.",
  },
  seo: {
    title: {
      en: "Property management: maintenance calls sorted before they reach you",
      fr: "Gestion immobilière : les appels d’entretien triés avant d’arriver à vous",
    },
    description: {
      en: "TradeCatch answers tenant calls in French or English, records the building, the unit and the problem, flags urgent maintenance and alerts your team. It never promises a dispatch.",
      fr: "TradeCatch répond aux locataires en français ou en anglais, note l’immeuble, le logement et le problème, signale l’entretien urgent et alerte votre équipe. Il ne promet jamais d’envoyer quelqu’un.",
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
  },
  page: {
    hero: {
      eyebrow: { en: "Property management", fr: "Gestion immobilière" },
      headline: {
        en: ["Maintenance calls, sorted", "before they reach your desk."],
        fr: ["Les appels d’entretien triés", "avant d’arriver sur votre bureau."],
      },
      subheading: {
        en: "Tenants call about leaks, heat and broken locks. TradeCatch answers in French or English, records the building, the unit and the problem, marks what's urgent and alerts your team. It never promises that someone is on the way.",
        fr: "Les locataires appellent pour une fuite, le chauffage ou une serrure brisée. TradeCatch répond en français ou en anglais, note l’immeuble, le logement et le problème, marque ce qui est urgent et alerte votre équipe. Il ne promet jamais que quelqu’un est en route.",
      },
    },
    photos: [
      {
        id: "pm-hallway",
        motif: "building",
        alt: {
          en: "The front of a mid-size apartment building on a quiet street",
          fr: "La façade d’un immeuble à logements sur une rue tranquille",
        },
        caption: { en: "Every building, one line", fr: "Tous les immeubles, une ligne" },
      },
      {
        id: "pm-keys",
        motif: "keys",
        alt: {
          en: "A property manager's key ring on a desk next to a maintenance log",
          fr: "Le trousseau d’un gestionnaire sur un bureau, à côté d’un registre d’entretien",
        },
        caption: { en: "Unit by unit", fr: "Logement par logement" },
      },
    ],
    problems: [
      {
        title: { en: "One number, many buildings", fr: "Un numéro, plusieurs immeubles" },
        body: {
          en: "Tenants, contractors and future renters all call the same line, and the urgent leak waits behind a question about parking.",
          fr: "Locataires, entrepreneurs et futurs locataires appellent tous la même ligne, et la fuite urgente attend derrière une question de stationnement.",
        },
      },
      {
        title: { en: "Requests without a unit number", fr: "Des demandes sans numéro de logement" },
        body: {
          en: "\"The sink is leaking\" with no building and no unit means another round of calls before anyone can do anything about it.",
          fr: "« L’évier coule », sans immeuble ni logement : il faut rappeler avant que quiconque puisse agir.",
        },
      },
      {
        title: { en: "Evening calls wait until morning", fr: "Les appels du soir attendent au matin" },
        body: {
          en: "A no-heat call and a squeaky door both land in voicemail. Someone has to sort them the next day, in the order they arrived.",
          fr: "Une panne de chauffage et une porte qui grince tombent toutes deux dans la boîte vocale. Quelqu’un doit les trier le lendemain, dans l’ordre d’arrivée.",
        },
      },
    ],
    benefits: [
      {
        icon: "address",
        title: { en: "Building and unit on every request", fr: "L’immeuble et le logement à chaque demande" },
        body: {
          en: "Street, civic number and unit are saved part by part and read back to the tenant, so the request points to one door.",
          fr: "Rue, numéro civique et logement sont notés un à un et relus au locataire, pour que la demande mène à une seule porte.",
        },
      },
      {
        icon: "urgent",
        title: { en: "Urgent separated from routine", fr: "L’urgent séparé du courant" },
        body: {
          en: "Water coming through a ceiling is marked urgent with the reason. A loose cabinet door is not.",
          fr: "De l’eau qui traverse un plafond est marquée urgente, avec la raison. Une porte d’armoire mal fixée, non.",
        },
      },
      {
        icon: "alert",
        title: { en: "Your team alerted with the summary", fr: "Votre équipe alertée avec le résumé" },
        body: {
          en: "The person on duty gets the problem, the address and the callback number in one alert, ready to act on.",
          fr: "La personne de garde reçoit le problème, l’adresse et le numéro de rappel dans une seule alerte, prête à agir.",
        },
      },
      {
        icon: "languages",
        title: { en: "Tenants answered in their language", fr: "Les locataires servis dans leur langue" },
        body: {
          en: "French or English from the first word, so every tenant can explain the problem clearly.",
          fr: "En français ou en anglais dès le premier mot, pour que chaque locataire explique clairement le problème.",
        },
      },
    ],
    demo: {
      setup: {
        en: "Fictional call. Sunday, 9:15 p.m., the office is closed.",
        fr: "Appel fictif. Dimanche, 21 h 15, le bureau est fermé.",
      },
      lines: [
        {
          speaker: "caller",
          text: {
            en: "Hi, there's water coming through my bathroom ceiling.",
            fr: "Bonjour, il y a de l’eau qui passe à travers le plafond de ma salle de bain.",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "Thank you for calling. Is water still coming in right now?",
            fr: "Merci d’appeler. Est-ce que l’eau coule encore en ce moment?",
          },
        },
        {
          speaker: "caller",
          text: {
            en: "Yes, slowly. I'm in unit 4 at 85 avenue du Parc.",
            fr: "Oui, lentement. Je suis au logement 4, au 85, avenue du Parc.",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "That's unit 4, 85 avenue du Parc. Is that right?",
            fr: "C’est bien le logement 4, au 85, avenue du Parc?",
          },
        },
        {
          speaker: "caller",
          text: {
            en: "Yes. Will someone come tonight?",
            fr: "Oui. Est-ce que quelqu’un va venir ce soir?",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "I can't confirm a time, but I've marked this urgent and the maintenance team has your details now. They'll call you at this number.",
            fr: "Je ne peux pas confirmer d’heure, mais j’ai marqué la demande urgente et l’équipe d’entretien a vos détails. Elle va vous rappeler à ce numéro.",
          },
        },
      ],
      fields: [
        {
          label: { en: "Request", fr: "Demande" },
          value: {
            en: "Water coming through the bathroom ceiling, still active",
            fr: "Eau qui passe par le plafond de la salle de bain, toujours active",
          },
        },
        {
          label: { en: "Address", fr: "Adresse" },
          value: {
            en: "85 avenue du Parc, unit 4 (confirmed)",
            fr: "85, avenue du Parc, logement 4 (confirmée)",
          },
        },
        {
          label: { en: "Urgency", fr: "Urgence" },
          value: { en: "Urgent", fr: "Urgent" },
        },
        {
          label: { en: "Promised", fr: "Promis" },
          value: {
            en: "A callback from the team, no arrival time",
            fr: "Un rappel de l’équipe, sans heure d’arrivée",
          },
        },
      ],
      outcome: {
        kind: "humanFollowUp",
        capability: "ownerAlerts",
        title: { en: "Maintenance team alerted", fr: "Équipe d’entretien alertée" },
        body: {
          en: "The person on duty sees the urgent request with the unit and the number, and decides who goes.",
          fr: "La personne de garde voit la demande urgente avec le logement et le numéro, et décide qui y va.",
        },
      },
    },
    workflow: {
      inbound: { en: "A tenant calls", fr: "Un locataire appelle" },
      middle: {
        en: "TradeCatch records the unit and the problem",
        fr: "TradeCatch note le logement et le problème",
      },
      outcomes: [
        {
          kind: "confirmed",
          capability: "phoneBooking",
          exchange: {
            caller: {
              en: "My closet door came off its track. Any day works.",
              fr: "Ma porte de garde-robe est sortie du rail. N’importe quel jour me va.",
            },
            receptionist: {
              en: "Tuesday at 2 is open for unit 304. Does that suit you?",
              fr: "Mardi à 14 h, c’est libre pour le logement 304. Ça vous convient?",
            },
          },
          title: { en: "Routine visit booked", fr: "Visite courante réservée" },
          body: {
            en: "Professional: for non-urgent repairs, the tenant can pick an open time in your maintenance calendar.",
            fr: "Professional : pour une réparation non urgente, le locataire choisit une plage libre dans votre agenda d’entretien.",
          },
        },
        {
          kind: "requested",
          capability: "appointmentRequests",
          exchange: {
            caller: {
              en: "The kitchen tap drips. I'm home after five.",
              fr: "Le robinet de la cuisine coule. Je suis là après 17 h.",
            },
            receptionist: {
              en: "Noted: the kitchen tap, unit 304, after five. Your manager will confirm.",
              fr: "C’est noté : le robinet de la cuisine, logement 304, après 17 h. Votre gestionnaire va confirmer.",
            },
          },
          title: { en: "Access time noted", fr: "Disponibilité notée" },
          body: {
            en: "Essential: when the tenant will be home goes into the request, and your team confirms.",
            fr: "Essential : le moment où le locataire sera chez lui est ajouté à la demande, et votre équipe confirme.",
          },
        },
        {
          kind: "humanFollowUp",
          capability: "urgencyFlag",
          exchange: {
            caller: {
              en: "Water is coming through my ceiling!",
              fr: "Il y a de l’eau qui coule de mon plafond!",
            },
            receptionist: {
              en: "I'm marking this as urgent for the person on duty. Which unit are you in?",
              fr: "Je note que c’est urgent pour la personne de garde. Vous êtes dans quel logement?",
            },
          },
          title: { en: "Urgent issue flagged", fr: "Problème urgent signalé" },
          body: {
            en: "Leaks, no heat and lockouts reach the person on duty with the reason. A person decides what happens next.",
            fr: "Fuites, pannes de chauffage et portes verrouillées arrivent à la personne de garde avec la raison. C’est une personne qui décide de la suite.",
          },
        },
      ],
    },
    tabs: [
      {
        id: "intake",
        capability: "requestIntake",
        label: { en: "Requests", fr: "Demandes" },
        title: {
          en: "A maintenance request your team can act on",
          fr: "Une demande d’entretien sur laquelle votre équipe peut agir",
        },
        body: {
          en: "What is wrong, where in the unit, since when, and how to reach the tenant, in one or two clear sentences.",
          fr: "Ce qui ne va pas, à quel endroit du logement, depuis quand, et comment joindre le locataire, en une ou deux phrases claires.",
        },
        points: {
          en: [
            "Unit number saved with the address",
            "Address read back to the tenant",
            "One question at a time, never twice",
          ],
          fr: [
            "Numéro de logement noté avec l’adresse",
            "Adresse relue au locataire",
            "Une question à la fois, jamais deux fois",
          ],
        },
      },
      {
        id: "urgency",
        capability: "urgencyFlag",
        label: { en: "Urgency", fr: "Urgence" },
        title: { en: "Urgent requests stand out", fr: "Les demandes urgentes ressortent" },
        body: {
          en: "When a tenant says it can't wait, the request is marked urgent and says why. Danger, such as gas or flooding, is marked as an emergency.",
          fr: "Quand un locataire dit que ça ne peut pas attendre, la demande est marquée urgente et dit pourquoi. Un danger, comme du gaz ou une inondation, est marqué comme une urgence.",
        },
        points: {
          en: [
            "Urgency comes from what the tenant said, never guessed",
            "Emergencies ask for the address and a number first",
            "No dispatch and no arrival time promised",
          ],
          fr: [
            "L’urgence vient de ce que le locataire a dit, jamais devinée",
            "En cas d’urgence, l’adresse et un numéro d’abord",
            "Aucun envoi ni heure d’arrivée promis",
          ],
        },
      },
      {
        id: "privacy",
        capability: "callHistory",
        label: { en: "Discretion", fr: "Discrétion" },
        title: {
          en: "It talks about the caller's request only",
          fr: "Il ne parle que de la demande de l’appelant",
        },
        body: {
          en: "The receptionist never discusses other units or other tenants. Asked about an appointment, it only finds the ones booked under the number the tenant is calling from.",
          fr: "La réceptionniste ne parle jamais des autres logements ni des autres locataires. Pour un rendez-vous, elle ne trouve que ceux réservés au numéro d’où le locataire appelle.",
        },
        points: {
          en: [
            "Every call listed in your dashboard with its summary",
            "No tenant list is read to callers",
            "Never reveals anything it did not find for that number",
          ],
          fr: [
            "Chaque appel listé au tableau de bord avec son résumé",
            "Aucune liste de locataires n’est lue aux appelants",
            "Ne révèle rien qu’il n’a pas trouvé pour ce numéro",
          ],
        },
      },
    ],
    faqs: [
      {
        q: {
          en: "Will it tell a tenant when someone is coming?",
          fr: "Dit-il au locataire quand quelqu’un va passer?",
        },
        a: {
          en: "No. It never gives an arrival time and never promises a dispatch. It records the request, marks the urgency and tells the tenant your team will call back. On Professional, a tenant can book a routine visit in an open time slot you have set.",
          fr: "Non. Il ne donne jamais d’heure d’arrivée et ne promet jamais d’envoyer quelqu’un. Il note la demande, marque l’urgence et dit au locataire que votre équipe va rappeler. Avec Professional, un locataire peut réserver une visite courante dans une plage que vous avez ouverte.",
        },
      },
      {
        q: {
          en: "Can it share information about other units or tenants?",
          fr: "Peut-il donner de l’information sur d’autres logements ou locataires?",
        },
        a: {
          en: "No. It only discusses the caller's own request. When someone asks about an existing appointment, it only looks up appointments booked under the number they are calling from.",
          fr: "Non. Il ne parle que de la demande de l’appelant. Quand quelqu’un demande un rendez-vous existant, il ne cherche que ceux réservés au numéro d’où il appelle.",
        },
      },
      {
        q: {
          en: "How does it handle a flood or a gas smell?",
          fr: "Comment gère-t-il une inondation ou une odeur de gaz?",
        },
        a: {
          en: "The request is marked as an emergency, the receptionist asks for the address and a callback number first, and your team is alerted. It does not dispatch anyone and does not transfer the call, so keep your own emergency procedure in your tenants' hands.",
          fr: "La demande est marquée comme une urgence, la réceptionniste demande d’abord l’adresse et un numéro de rappel, et votre équipe est alertée. Elle n’envoie personne et ne transfère pas l’appel : vos locataires doivent donc garder votre procédure d’urgence sous la main.",
        },
        aWhenTransfer: {
          en: "The request is marked as an emergency, the receptionist asks for the address and a callback number first, and your team is alerted. It does not dispatch anyone. On Professional, it can also put the call through to your emergency line, but a transfer can go unanswered, so keep your own emergency procedure in your tenants' hands.",
          fr: "La demande est marquée comme une urgence, la réceptionniste demande d’abord l’adresse et un numéro de rappel, et votre équipe est alertée. Elle n’envoie personne. Avec Professional, elle peut aussi transférer l’appel à votre ligne d’urgence, mais un transfert peut rester sans réponse : vos locataires doivent donc garder votre procédure d’urgence sous la main.",
        },
      },
      {
        q: {
          en: "Does it check that the caller is really a tenant?",
          fr: "Vérifie-t-il que l’appelant est vraiment locataire?",
        },
        a: {
          en: "No. It records what the caller says, reads the address back and passes it to your team. It is not connected to a tenant list or a lease system.",
          fr: "Non. Il note ce que dit l’appelant, relit l’adresse et transmet la demande à votre équipe. Il n’est relié à aucune liste de locataires ni à aucun système de baux.",
        },
      },
      {
        q: {
          en: "Can tenants speak French or English?",
          fr: "Les locataires peuvent-ils parler français ou anglais?",
        },
        a: {
          en: "Yes. The receptionist answers in either language and follows the tenant if they switch.",
          fr: "Oui. La réceptionniste répond dans l’une ou l’autre langue et suit le locataire s’il change de langue.",
        },
      },
    ],
    cta: {
      title: {
        en: "See how a maintenance call comes through",
        fr: "Voyez comment arrive un appel d’entretien",
      },
      body: {
        en: "Book a free demo and we'll run a tenant call for one of your buildings, in French or English.",
        fr: "Réservez une démo gratuite et on simule un appel de locataire pour un de vos immeubles, en français ou en anglais.",
      },
    },
  },
};
