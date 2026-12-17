import type { IndustryEntry } from "../types";

export const BEAUTY_WELLNESS: IndustryEntry = {
  id: "beauty-wellness",
  slug: "beauty-wellness",
  kind: "sector",
  state: "review",
  stateReason:
    "Clients come to the salon or studio, but the intake asks for the street address of the work, describes the request 'for a technician' and booking requires a confirmed service address (agents/receptionist/agent.py, src/product/receptionist/agent-config.ts). There is no service-and-practitioner intake. Publish after industry-specific intake (skill 46) and an on-premises booking path exist and a salon call has been tested.",
  intakeModel: "on-premises",
  order: 50,
  title: { en: "Beauty and wellness", fr: "Beauté et bien-être" },
  summary: {
    en: "Salons, spas and studios: the service and the time the client wants.",
    fr: "Salons, spas et studios : le service et le moment voulus par le client.",
  },
  seo: {
    title: {
      en: "Beauty and wellness: calls answered without stepping away from a client",
      fr: "Beauté et bien-être : les appels répondus sans quitter votre client",
    },
    description: {
      en: "TradeCatch answers salon, spa and studio calls in French or English, notes the service and the preferred time, texts your address and hours on request, and never gives health or treatment advice.",
      fr: "TradeCatch répond aux appels des salons, spas et studios en français ou en anglais, note le service et le moment souhaité, texte votre adresse et vos heures sur demande, et ne donne jamais de conseil de santé ni de soin.",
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
      eyebrow: { en: "Beauty and wellness", fr: "Beauté et bien-être" },
      headline: {
        en: ["Mid-appointment calls,", "answered without stepping away."],
        fr: ["Les appels en plein rendez-vous,", "répondus sans quitter votre poste."],
      },
      subheading: {
        en: "Salons, spas and studios get calls while every chair is busy. TradeCatch answers in French or English, notes the service and the time the client would like, and sends you the request to confirm. It never gives health or treatment advice.",
        fr: "Les salons, spas et studios reçoivent des appels quand toutes les chaises sont occupées. TradeCatch répond en français ou en anglais, note le service et le moment voulu par le client, puis vous envoie la demande à confirmer. Il ne donne jamais de conseil de santé ni de soin.",
      },
    },
    photos: [
      {
        id: "beauty-station",
        motif: "salon",
        alt: {
          en: "A tidy salon station with a mirror, brushes and a chair",
          fr: "Un poste de coiffure bien rangé, avec un miroir, des brosses et une chaise",
        },
        caption: { en: "Every chair busy", fr: "Toutes les chaises occupées" },
      },
    ],
    problems: [
      {
        title: { en: "The phone rings during a colour", fr: "Le téléphone sonne en pleine coloration" },
        body: {
          en: "You can't put down the brush to answer, and the client in your chair deserves your full attention.",
          fr: "Impossible de lâcher le pinceau pour répondre, et la cliente dans votre chaise mérite toute votre attention.",
        },
      },
      {
        title: { en: "Booking requests by voicemail", fr: "Des demandes de rendez-vous sur la boîte vocale" },
        body: {
          en: "A message asking for \"something next week\" turns into three calls back and forth before it becomes an appointment.",
          fr: "Un message qui demande « quelque chose la semaine prochaine » devient trois appels aller-retour avant d’être un rendez-vous.",
        },
      },
      {
        title: { en: "The same questions, all day", fr: "Les mêmes questions, toute la journée" },
        body: {
          en: "Where are you, when are you open, is there parking. Each one costs you a minute between clients.",
          fr: "Où êtes-vous, quelles sont vos heures, y a-t-il du stationnement. Chaque question vous coûte une minute entre deux clients.",
        },
      },
    ],
    benefits: [
      {
        icon: "note",
        title: { en: "Service and time, noted", fr: "Le service et le moment, notés" },
        body: {
          en: "The service the client wants and the day and time they'd like are written into the request for you to confirm.",
          fr: "Le service voulu et le jour et l’heure souhaités sont notés dans la demande, pour que vous confirmiez.",
        },
      },
      {
        icon: "text",
        title: { en: "Address and hours by text", fr: "Adresse et heures par texto" },
        body: {
          en: "When a caller asks, your address, phone and hours are texted to them, once a texting number is set up.",
          fr: "Quand un client le demande, votre adresse, votre téléphone et vos heures lui sont textés, une fois un numéro de texto configuré.",
        },
      },
      {
        icon: "shield",
        title: { en: "No advice, only the request", fr: "Aucun conseil, seulement la demande" },
        body: {
          en: "Questions about skin, allergies or treatments are left for you to answer. The receptionist does not give health advice.",
          fr: "Les questions sur la peau, les allergies ou les soins vous sont laissées. La réceptionniste ne donne pas de conseil de santé.",
        },
      },
      {
        icon: "followUp",
        title: { en: "Missed callers texted back", fr: "Les appels manqués relancés par texto" },
        body: {
          en: "If a call slips through, the client gets a text within minutes so the request isn't lost.",
          fr: "Si un appel passe entre les mailles, le client reçoit un texto en quelques minutes pour que la demande ne se perde pas.",
        },
      },
    ],
    demo: {
      setup: {
        en: "Fictional call. Saturday, 11:05 a.m., every chair is taken.",
        fr: "Appel fictif. Samedi, 11 h 05, toutes les chaises sont prises.",
      },
      lines: [
        {
          speaker: "caller",
          text: {
            en: "Hi, I'd like a cut and colour sometime next week.",
            fr: "Bonjour, j’aimerais une coupe et une coloration la semaine prochaine.",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "I'd be glad to take your request. Which day and time would suit you?",
            fr: "Avec plaisir, je prends votre demande. Quel jour et quelle heure vous conviendraient?",
          },
        },
        {
          speaker: "caller",
          text: {
            en: "Wednesday evening. Is that colour okay for sensitive skin?",
            fr: "Mercredi en fin de journée. Est-ce que la coloration est correcte pour une peau sensible?",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "I can't advise on that, but your stylist can go over it with you. What name should I put the request under?",
            fr: "Je ne peux pas vous conseiller là-dessus, mais votre coiffeuse pourra en parler avec vous. À quel nom je mets la demande?",
          },
        },
        {
          speaker: "caller",
          text: { en: "Maya.", fr: "Maya." },
        },
        {
          speaker: "receptionist",
          text: {
            en: "Thank you, Maya. The salon will call you at this number to confirm Wednesday evening.",
            fr: "Merci, Maya. Le salon va vous rappeler à ce numéro pour confirmer mercredi en fin de journée.",
          },
        },
      ],
      fields: [
        {
          label: { en: "Client", fr: "Cliente" },
          value: { en: "Maya", fr: "Maya" },
        },
        {
          label: { en: "Service", fr: "Service" },
          value: { en: "Cut and colour", fr: "Coupe et coloration" },
        },
        {
          label: { en: "Preferred time", fr: "Moment souhaité" },
          value: { en: "Wednesday evening", fr: "Mercredi en fin de journée" },
        },
        {
          label: { en: "For the stylist", fr: "Pour la coiffeuse" },
          value: {
            en: "Has a question about the colour to discuss",
            fr: "A une question sur la coloration à discuter",
          },
        },
      ],
      outcome: {
        kind: "requested",
        capability: "appointmentRequests",
        title: { en: "Request ready to confirm", fr: "Demande prête à confirmer" },
        body: {
          en: "Between clients, you confirm Wednesday with one call or text.",
          fr: "Entre deux clients, vous confirmez mercredi en un appel ou un texto.",
        },
      },
    },
    workflow: {
      inbound: { en: "A client calls the salon", fr: "Un client appelle le salon" },
      middle: {
        en: "TradeCatch notes the service and the time",
        fr: "TradeCatch note le service et le moment",
      },
      outcomes: [
        {
          kind: "requested",
          capability: "appointmentRequests",
          exchange: {
            caller: {
              en: "Could I get a cut and colour Wednesday evening?",
              fr: "Je pourrais avoir une coupe et une coloration mercredi soir?",
            },
            receptionist: {
              en: "I've noted a cut and colour, Wednesday evening. The salon will confirm.",
              fr: "C’est noté : coupe et coloration, mercredi soir. Le salon va confirmer.",
            },
          },
          title: { en: "Appointment requested", fr: "Rendez-vous demandé" },
          body: {
            en: "The preferred time waits for your confirmation.",
            fr: "Le moment souhaité attend votre confirmation.",
          },
        },
        {
          kind: "humanFollowUp",
          capability: "ownerAlerts",
          exchange: {
            caller: {
              en: "Is that treatment safe for sensitive skin?",
              fr: "Ce soin convient-il à une peau sensible?",
            },
            receptionist: {
              en: "I can't advise on that. I'll have the salon call you back.",
              fr: "Je ne peux pas vous conseiller là-dessus. Je demande au salon de vous rappeler.",
            },
          },
          title: { en: "You call or text back", fr: "Vous rappelez ou textez" },
          body: {
            en: "Questions about treatments stay with you.",
            fr: "Les questions sur les soins restent entre vos mains.",
          },
        },
        {
          kind: "handled",
          capability: "textBusinessInfo",
          exchange: {
            caller: {
              en: "Where are you, and are you open Sunday?",
              fr: "Vous êtes où, et êtes-vous ouverts dimanche?",
            },
            receptionist: {
              en: "We're open Sunday from ten. I can text you the address.",
              fr: "On ouvre à 10 h dimanche. Je peux vous texter l’adresse.",
            },
          },
          title: { en: "Address and hours sent", fr: "Adresse et heures envoyées" },
          body: {
            en: "Texted to the caller who asks, once texting is set up.",
            fr: "Textées au client qui le demande, une fois le texto configuré.",
          },
        },
      ],
    },
    faqs: [
      {
        q: {
          en: "Can it book directly in my booking software?",
          fr: "Peut-il réserver directement dans mon logiciel de rendez-vous?",
        },
        a: {
          en: "No. It is not connected to salon booking software. It records the service and the preferred time, and you confirm the appointment.",
          fr: "Non. Il n’est relié à aucun logiciel de rendez-vous de salon. Il note le service et le moment souhaité, et vous confirmez le rendez-vous.",
        },
      },
      {
        q: {
          en: "Will it give advice about treatments or products?",
          fr: "Va-t-il donner des conseils sur les soins ou les produits?",
        },
        a: {
          en: "No. It does not give health, skin or treatment advice. It tells the caller you will discuss it with them.",
          fr: "Non. Il ne donne aucun conseil de santé, de peau ni de soin. Il dit au client que vous en discuterez avec lui.",
        },
      },
      {
        q: {
          en: "Can it handle cancellations?",
          fr: "Peut-il gérer les annulations?",
        },
        a: {
          en: "It takes the cancellation as a message for you. It does not change appointments kept in another system.",
          fr: "Il prend l’annulation comme un message pour vous. Il ne modifie pas les rendez-vous gérés dans un autre système.",
        },
      },
      {
        q: {
          en: "Can it text my address and hours?",
          fr: "Peut-il texter mon adresse et mes heures?",
        },
        a: {
          en: "Yes, when a caller asks, once a texting number is set up for your business.",
          fr: "Oui, quand un client le demande, une fois un numéro de texto configuré pour votre entreprise.",
        },
      },
      {
        q: { en: "Does it speak French and English?", fr: "Parle-t-il français et anglais?" },
        a: {
          en: "Yes. It answers in either language and follows the client if they switch.",
          fr: "Oui. Il répond dans l’une ou l’autre langue et suit le client s’il change de langue.",
        },
      },
    ],
    cta: {
      title: { en: "Hear a salon call, start to finish", fr: "Écoutez un appel de salon du début à la fin" },
      body: {
        en: "Book a free demo and we'll run a booking request for your studio, in French or English.",
        fr: "Réservez une démo gratuite et on simule une demande de rendez-vous pour votre studio, en français ou en anglais.",
      },
    },
  },
};
