import type { IndustryEntry } from "../types";

/**
 * Published at the owner's request (2026-12-17) with request-only claims: the
 * shop confirms every appointment. The same gap as restaurants.ts applies:
 * the voice agent still asks every caller for the address of the work, so it
 * needs an on-premises intake before a barbershop goes live.
 */
export const BARBERSHOPS: IndustryEntry = {
  id: "barbershops",
  slug: "barbershops",
  kind: "sector",
  state: "published",
  intakeModel: "on-premises",
  order: 26,
  menu: {
    group: "appointment",
    order: 2,
    icon: "barber",
    line: { en: "Capture appointment requests", fr: "Captez les demandes de rendez-vous" },
  },
  title: { en: "Barbershops", fr: "Barbiers" },
  summary: {
    en: "The cut, the barber and the time the client wants, noted while you work.",
    fr: "La coupe, le barbier et l’heure voulus par le client, notés pendant que vous coupez.",
  },
  seo: {
    title: {
      en: "Barbershops: calls answered without putting the clippers down",
      fr: "Barbiers : vos appels répondus sans poser la tondeuse",
    },
    description: {
      en: "TradeCatch answers your barbershop's phone in French or English, takes appointment requests with the service and the time, shares the prices and hours you approve, and alerts you to confirm.",
      fr: "TradeCatch répond au téléphone de votre salon de barbier en français ou en anglais, prend les demandes de rendez-vous avec le service et l’heure, donne les prix et les heures que vous approuvez, et vous avertit pour confirmer.",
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
      eyebrow: { en: "Barbershops", fr: "Barbiers" },
      headline: {
        en: ["Keep your hands on the fade.", "We'll get the phone."],
        fr: ["Gardez les mains sur le dégradé.", "On s’occupe du téléphone."],
      },
      subheading: {
        en: "Nobody wants a haircut that stops for a phone call. TradeCatch answers in French or English, notes the service, the barber and the time the client wants, and sends you the request to confirm between two chairs.",
        fr: "Personne ne veut d’une coupe interrompue par un appel. TradeCatch répond en français ou en anglais, note le service, le barbier et l’heure voulus par le client, puis vous envoie la demande à confirmer entre deux chaises.",
      },
    },
    photos: [
      {
        id: "barber-pole",
        motif: "pole",
        alt: { en: "A striped barber pole", fr: "Une enseigne de barbier à rayures" },
        caption: { en: "Open chair, open line", fr: "Chaise libre, ligne libre" },
      },
      {
        id: "barber-scissors",
        motif: "scissors",
        alt: { en: "A pair of barber scissors", fr: "Une paire de ciseaux de barbier" },
        caption: { en: "Hands busy", fr: "Les mains occupées" },
      },
      {
        id: "barber-chair",
        motif: "salon",
        alt: {
          en: "A barber chair facing a mirror",
          fr: "Une chaise de barbier devant un miroir",
        },
        caption: { en: "Every chair full", fr: "Toutes les chaises prises" },
      },
    ],
    problems: [
      {
        title: { en: "You can't answer mid-fade", fr: "Impossible de répondre en plein dégradé" },
        body: {
          en: "Clippers in one hand, a client in the chair. The phone rings out, and the caller books somewhere else.",
          fr: "La tondeuse dans une main, un client dans la chaise. Le téléphone sonne dans le vide, et l’appelant réserve ailleurs.",
        },
      },
      {
        title: { en: "How much? Are you open? Any wait?", fr: "C’est combien? C’est ouvert? Il y a de l’attente?" },
        body: {
          en: "The same three questions, twenty times a week, each one stopping a cut.",
          fr: "Les trois mêmes questions, vingt fois par semaine, et chaque fois une coupe s’arrête.",
        },
      },
      {
        title: { en: "Requests scattered everywhere", fr: "Des demandes éparpillées partout" },
        body: {
          en: "A voicemail here, a text there, a name shouted across the shop. Someone shows up and nobody wrote it down.",
          fr: "Un message vocal ici, un texto là, un nom crié d’un bout à l’autre du salon. Quelqu’un se présente et personne ne l’avait noté.",
        },
      },
    ],
    benefits: [
      {
        icon: "note",
        title: { en: "Service, barber and time, noted", fr: "Service, barbier et heure, notés" },
        body: {
          en: "Fade, beard, kid's cut, the barber they ask for and when they'd like to come. One clear request, and you confirm it.",
          fr: "Dégradé, barbe, coupe enfant, le barbier demandé et le moment souhaité. Une seule demande claire, et c’est vous qui confirmez.",
        },
      },
      {
        icon: "text",
        title: { en: "Your services, explained", fr: "Vos services, expliqués" },
        body: {
          en: "It shares the services, prices and hours you approve, and nothing you didn't.",
          fr: "Il donne les services, les prix et les heures que vous approuvez, et rien d’autre.",
        },
      },
      {
        icon: "languages",
        title: { en: "French or English", fr: "En français ou en anglais" },
        body: {
          en: "It answers in the client's language and follows if they switch.",
          fr: "Il répond dans la langue du client et le suit s’il en change.",
        },
      },
      {
        icon: "followUp",
        title: { en: "Missed callers texted back", fr: "Les appels manqués relancés par texto" },
        body: {
          en: "If a call slips through, the client gets a text within minutes, before they try the shop down the street.",
          fr: "Si un appel passe entre les mailles, le client reçoit un texto en quelques minutes, avant d’essayer le barbier d’à côté.",
        },
      },
    ],
    demo: {
      setup: {
        en: "Fictional call. Saturday, 11:10 a.m., every chair is taken.",
        fr: "Appel fictif. Samedi, 11 h 10, toutes les chaises sont prises.",
      },
      lines: [
        {
          speaker: "caller",
          text: {
            en: "Hey, how much is a skin fade with a beard trim?",
            fr: "Salut, c’est combien un dégradé à blanc avec la barbe?",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "A skin fade with a beard trim is $45. Would you like to come in?",
            fr: "Le dégradé à blanc avec la barbe est à 45 $. Voulez-vous passer?",
          },
        },
        {
          speaker: "caller",
          text: {
            en: "Yeah, Tuesday after five, with Sam if he's working.",
            fr: "Oui, mardi après 17 h, avec Sam s’il travaille.",
          },
        },
        {
          speaker: "receptionist",
          text: {
            en: "I've noted Tuesday after five, with Sam. The shop will confirm the time. What's your name?",
            fr: "Je note mardi après 17 h, avec Sam. Le salon va confirmer l’heure. Quel est votre nom?",
          },
        },
        {
          speaker: "caller",
          text: { en: "Theo. You can text me at this number.", fr: "Théo. Vous pouvez me texter à ce numéro." },
        },
        {
          speaker: "receptionist",
          text: {
            en: "Perfect, Theo. You'll hear from the shop to confirm Tuesday.",
            fr: "Parfait, Théo. Le salon vous revient pour confirmer mardi.",
          },
        },
      ],
      fields: [
        { label: { en: "Client", fr: "Client" }, value: { en: "Theo", fr: "Théo" } },
        {
          label: { en: "Service", fr: "Service" },
          value: { en: "Skin fade and beard trim", fr: "Dégradé à blanc et barbe" },
        },
        {
          label: { en: "Preferred time", fr: "Moment souhaité" },
          value: { en: "Tuesday after 5 p.m.", fr: "Mardi après 17 h" },
        },
        {
          label: { en: "Barber requested", fr: "Barbier demandé" },
          value: { en: "Sam", fr: "Sam" },
        },
      ],
      outcome: {
        kind: "requested",
        capability: "appointmentRequests",
        title: { en: "Request ready to confirm", fr: "Demande prête à confirmer" },
        body: {
          en: "Between two clients, you check Sam's day and confirm with one text.",
          fr: "Entre deux clients, vous vérifiez la journée de Sam et confirmez en un texto.",
        },
      },
    },
    workflow: {
      inbound: { en: "A client calls the shop", fr: "Un client appelle le salon" },
      middle: {
        en: "TradeCatch notes the service and the time",
        fr: "TradeCatch note le service et l’heure",
      },
      outcomes: [
        {
          kind: "requested",
          capability: "appointmentRequests",
          exchange: {
            caller: {
              en: "Can I get a fade Tuesday after five?",
              fr: "Je peux avoir un dégradé mardi après 17 h?",
            },
            receptionist: {
              en: "I've noted a fade, Tuesday after five. The shop will confirm the time with you.",
              fr: "C’est noté : un dégradé, mardi après 17 h. Le salon va confirmer l’heure avec vous.",
            },
          },
          title: { en: "Appointment requested", fr: "Rendez-vous demandé" },
          body: {
            en: "The service, the barber and the time wait for your confirmation.",
            fr: "Le service, le barbier et l’heure attendent votre confirmation.",
          },
        },
        {
          kind: "handled",
          capability: "textBusinessInfo",
          exchange: {
            caller: {
              en: "How much is a kid's cut, and where are you?",
              fr: "C’est combien une coupe enfant, et vous êtes où?",
            },
            receptionist: {
              en: "A kid's cut is $25. I can text you the address and the hours.",
              fr: "La coupe enfant est à 25 $. Je peux vous texter l’adresse et les heures.",
            },
          },
          title: { en: "Question answered", fr: "Réponse donnée" },
          body: {
            en: "Services, prices and hours you approved. Address texted on request once texting is set up.",
            fr: "Les services, les prix et les heures que vous avez approuvés. Adresse textée sur demande une fois le texto configuré.",
          },
        },
        {
          kind: "humanFollowUp",
          capability: "ownerAlerts",
          exchange: {
            caller: {
              en: "I have to cancel my three o'clock with Sam.",
              fr: "Je dois annuler mon rendez-vous de 15 h avec Sam.",
            },
            receptionist: {
              en: "I'll pass that to the shop right away. What name is it under?",
              fr: "Je transmets ça au salon tout de suite. C’est à quel nom?",
            },
          },
          title: { en: "Passed to the shop", fr: "Transmis au salon" },
          body: {
            en: "Changes, cancellations and special requests reach you as a message.",
            fr: "Les changements, les annulations et les demandes spéciales vous arrivent en message.",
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
          en: "Every call picked up, even on Saturday",
          fr: "Chaque appel répondu, même le samedi",
        },
        body: {
          en: "Clients are greeted under your shop's name, in French or English, while you finish the cut.",
          fr: "Les clients sont accueillis au nom de votre salon, en français ou en anglais, pendant que vous finissez la coupe.",
        },
        points: {
          en: [
            "Follows the client if they switch languages",
            "Shares only the services and prices you approve",
            "Never guesses how long the wait is",
          ],
          fr: [
            "Suit le client s’il change de langue",
            "Donne seulement les services et les prix que vous approuvez",
            "Ne devine jamais le temps d’attente",
          ],
        },
      },
      {
        id: "appointments",
        capability: "appointmentRequests",
        label: { en: "Appointments", fr: "Rendez-vous" },
        title: {
          en: "Requests that are ready to confirm",
          fr: "Des demandes prêtes à confirmer",
        },
        body: {
          en: "The receptionist records what the client wants and says the shop will confirm. You decide what fits in the day.",
          fr: "La réceptionniste note ce que le client veut et dit que le salon va confirmer. Vous décidez de ce qui entre dans la journée.",
        },
        points: {
          en: [
            "Service, barber and preferred time in one note",
            "Name and callback number every time",
            "Never tells a client the time is booked",
          ],
          fr: [
            "Service, barbier et moment souhaité dans une seule note",
            "Le nom et un numéro de rappel à chaque fois",
            "Ne dit jamais au client que l’heure est réservée",
          ],
        },
      },
      {
        id: "after",
        capability: "callHistory",
        label: { en: "After the call", fr: "Après l’appel" },
        title: {
          en: "One list instead of scattered messages",
          fr: "Une seule liste au lieu de messages éparpillés",
        },
        body: {
          en: "You get an alert with the summary, and every call stays in your dashboard.",
          fr: "Vous recevez une alerte avec le résumé, et chaque appel reste dans votre tableau de bord.",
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
          en: "Does it book the appointment itself?",
          fr: "Est-ce qu’il réserve le rendez-vous lui-même?",
        },
        a: {
          en: "Not for barbershops today. It records the service, the barber and the preferred time, tells the client that the shop will confirm, and alerts you.",
          fr: "Pas pour les barbiers pour l’instant. Il note le service, le barbier et le moment souhaité, dit au client que le salon va confirmer, et vous avertit.",
        },
      },
      {
        q: {
          en: "Does it connect to my booking app?",
          fr: "Est-il relié à mon application de rendez-vous?",
        },
        a: {
          en: "No. It is not connected to barbershop booking apps. You enter the appointment where you keep them today.",
          fr: "Non. Il n’est relié à aucune application de rendez-vous pour barbiers. Vous inscrivez le rendez-vous là où vous les gardez déjà.",
        },
      },
      {
        q: { en: "Can it give my prices?", fr: "Peut-il donner mes prix?" },
        a: {
          en: "Yes, the ones you approve in your business information. If a price isn't there, it says the shop will answer.",
          fr: "Oui, ceux que vous approuvez dans l’information de votre entreprise. Si un prix n’y est pas, il dit que le salon va répondre.",
        },
      },
      {
        q: {
          en: "Can it tell clients how long the wait is?",
          fr: "Peut-il dire aux clients combien de temps ils vont attendre?",
        },
        a: {
          en: "No. It can't see your chairs, so it never guesses. It gives your hours and offers to take a request.",
          fr: "Non. Il ne voit pas vos chaises, alors il ne devine jamais. Il donne vos heures et propose de prendre une demande.",
        },
      },
      {
        q: {
          en: "Can it cancel or move an appointment?",
          fr: "Peut-il annuler ou déplacer un rendez-vous?",
        },
        a: {
          en: "It takes the change as a message for you. It does not edit appointments kept in another system.",
          fr: "Il prend le changement en message pour vous. Il ne modifie pas les rendez-vous gardés dans un autre système.",
        },
      },
    ],
    cta: {
      title: { en: "Hear it answer a Saturday call", fr: "Écoutez-le répondre un samedi" },
      body: {
        en: "Book a free demo. We'll walk through an appointment request for your shop, in French or English.",
        fr: "Réservez une démo gratuite. On parcourt une demande de rendez-vous pour votre salon, en français ou en anglais.",
      },
    },
  },
};
