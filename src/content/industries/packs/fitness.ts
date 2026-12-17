import type { IndustryEntry } from "../types";
import { caller, exchange, field, receptionist, t } from "./trade-page";

/**
 * Published at the owner's request (2026-12-17) with request-only claims: the
 * front desk confirms every trial and class. The voice agent still asks every
 * caller for the address of the work (src/product/receptionist/agent-config.ts),
 * so this industry needs an on-premises intake before a customer goes live.
 */
export const FITNESS: IndustryEntry = {
  id: "fitness",
  slug: "fitness-wellness",
  kind: "sector",
  state: "published",
  intakeModel: "on-premises",
  order: 60,
  menu: {
    group: "appointment",
    order: 6,
    icon: "fitness",
    line: t("Handle membership inquiries", "Répondez aux demandes d’abonnement"),
  },
  title: t("Fitness and wellness", "Fitness et mieux-être"),
  summary: t(
    "Gyms and studios: membership questions answered, trial requests noted.",
    "Gyms et studios : les questions d’abonnement répondues, les demandes d’essai notées.",
  ),
  seo: {
    title: t(
      "Gyms and studios: membership calls answered during class",
      "Gyms et studios : les appels d’abonnement répondus pendant le cours",
    ),
    description: t(
      "TradeCatch answers gym, yoga and studio calls in French or English, shares the prices and hours you approve, notes trial and class requests, and never gives health or training advice.",
      "TradeCatch répond aux appels des gyms et des studios en français ou en anglais, donne les prix et les heures que vous approuvez, note les demandes d’essai et de cours, et ne donne jamais de conseil de santé ni d’entraînement.",
    ),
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
      eyebrow: t("Fitness and wellness", "Fitness et mieux-être"),
      headline: t<[string, string]>(
        ["You're coaching the six o'clock.", "New members still reach you."],
        ["Vous animez le cours de 18 h.", "Les nouveaux membres vous joignent."],
      ),
      subheading: t(
        "People call about joining when the floor is full and the desk is empty. TradeCatch answers in French or English, shares the prices and hours you approve, and notes who wants to try a class.",
        "Les gens appellent pour s’inscrire quand la salle est pleine et l’accueil, vide. TradeCatch répond en français ou en anglais, donne les prix et les heures que vous approuvez, et note qui veut essayer un cours.",
      ),
    },
    photos: [
      {
        id: "fitness-dumbbell",
        motif: "dumbbell",
        alt: t("A dumbbell on a studio floor", "Un haltère sur le plancher d’un studio"),
        caption: t("Class in progress", "Cours en cours"),
      },
    ],
    problems: [
      {
        title: t("The desk is empty during class", "L’accueil est vide pendant le cours"),
        body: t(
          "In a small studio, the person who answers the phone is also the one counting the reps.",
          "Dans un petit studio, la personne qui répond au téléphone est aussi celle qui compte les répétitions.",
        ),
      },
      {
        title: t("Motivation doesn't last", "La motivation ne dure pas"),
        body: t(
          "Someone decides to start on a Sunday night. If nobody answers, they join another gym, or none.",
          "Quelqu’un décide de commencer un dimanche soir. Si personne ne répond, cette personne s’inscrit ailleurs, ou nulle part.",
        ),
      },
      {
        title: t("Prices, hours, parking, repeat", "Prix, heures, stationnement, et on recommence"),
        body: t(
          "The same questions take your staff away from the members who are already there.",
          "Les mêmes questions éloignent votre équipe des membres qui sont déjà là.",
        ),
      },
    ],
    benefits: [
      {
        icon: "text",
        title: t("Membership questions answered", "Les questions d’abonnement répondues"),
        body: t(
          "It explains the memberships, prices and hours you approve, and nothing you didn't.",
          "Il explique les abonnements, les prix et les heures que vous approuvez, et rien d’autre.",
        ),
      },
      {
        icon: "note",
        title: t("Trial requests, noted", "Les demandes d’essai, notées"),
        body: t(
          "Name, number, the class they want to try and when. Your team confirms the spot.",
          "Le nom, le numéro, le cours à essayer et le moment. Votre équipe confirme la place.",
        ),
      },
      {
        icon: "shield",
        title: t("No health or training advice", "Aucun conseil de santé ni d’entraînement"),
        body: t(
          "Questions about an injury or a program are left for your coaches. The receptionist says so and takes the message.",
          "Les questions sur une blessure ou un programme sont laissées à vos entraîneurs. La réceptionniste le dit et prend le message.",
        ),
      },
      {
        icon: "followUp",
        title: t("Missed callers texted back", "Les appels manqués relancés par texto"),
        body: t(
          "If a call slips through, the caller gets a text within minutes, while the idea is still fresh.",
          "Si un appel passe entre les mailles, la personne reçoit un texto en quelques minutes, pendant que l’idée est encore fraîche.",
        ),
      },
    ],
    demo: {
      setup: t(
        "Fictional call. Tuesday, 6:20 p.m., a class is under way.",
        "Appel fictif. Mardi, 18 h 20, un cours est en marche.",
      ),
      lines: [
        caller("Hi, how much is a membership?", "Bonjour, c’est combien l’abonnement?"),
        receptionist(
          "It's $60 a month, with group classes included. Would you like to try a class first?",
          "C’est 60 $ par mois, cours de groupe compris. Voulez-vous essayer un cours avant?",
        ),
        caller(
          "Yes, yoga, maybe Saturday. My back has been sore, is that okay?",
          "Oui, le yoga, samedi peut-être. J’ai mal au dos, est-ce que c’est correct?",
        ),
        receptionist(
          "I can't advise on that, but the instructor can call you about it. What's your name?",
          "Je ne peux pas vous conseiller là-dessus, mais l’instructeur pourra vous appeler. Quel est votre nom?",
        ),
        caller("Nadia. This number is fine.", "Nadia. Ce numéro est correct."),
        receptionist(
          "Thank you, Nadia. I've noted yoga on Saturday, and the studio will confirm.",
          "Merci, Nadia. J’ai noté le yoga samedi, et le studio va confirmer.",
        ),
      ],
      fields: [
        field(t("Name", "Nom"), "Nadia", "Nadia"),
        field(t("Interested in", "Intérêt"), "Membership, yoga trial", "Abonnement, essai de yoga"),
        field(t("Preferred time", "Moment souhaité"), "Saturday", "Samedi"),
        field(t("For the instructor", "Pour l’instructeur"), "Has a question about a sore back", "A une question sur un mal de dos"),
      ],
      outcome: {
        kind: "requested",
        capability: "appointmentRequests",
        title: t("Trial request to confirm", "Demande d’essai à confirmer"),
        body: t(
          "After class, you call Nadia, answer the question and confirm Saturday.",
          "Après le cours, vous appelez Nadia, répondez à sa question et confirmez samedi.",
        ),
      },
    },
    workflow: {
      inbound: t("Someone calls about joining", "Quelqu’un appelle pour s’inscrire"),
      middle: t("TradeCatch answers and notes what they want", "TradeCatch répond et note la demande"),
      outcomes: [
        {
          kind: "requested",
          capability: "appointmentRequests",
          exchange: exchange(
            t("Could I try the spin class on Thursday?", "Je pourrais essayer le cours de vélo jeudi?"),
            t("I've noted the spin class, Thursday. The studio will confirm your spot.", "C’est noté : le cours de vélo, jeudi. Le studio va confirmer votre place."),
          ),
          title: t("Trial requested", "Essai demandé"),
          body: t(
            "The class and the day wait for your confirmation.",
            "Le cours et le jour attendent votre confirmation.",
          ),
        },
        {
          kind: "handled",
          capability: "textBusinessInfo",
          exchange: exchange(
            t("What time do you open on Sunday?", "Vous ouvrez à quelle heure le dimanche?"),
            t("We open at eight on Sunday. I can text you the address and hours.", "On ouvre à 8 h le dimanche. Je peux vous texter l’adresse et les heures."),
          ),
          title: t("Question answered", "Réponse donnée"),
          body: t(
            "From the information you approved. Address and hours texted on request, once texting is set up.",
            "À partir de l’information que vous avez approuvée. Adresse et heures textées sur demande, une fois le texto configuré.",
          ),
        },
        {
          kind: "humanFollowUp",
          capability: "ownerAlerts",
          exchange: exchange(
            t("I'd like to pause my membership.", "J’aimerais suspendre mon abonnement."),
            t("I'll pass that to the team today. What name is it under?", "Je transmets ça à l’équipe aujourd’hui. C’est à quel nom?"),
          ),
          title: t("Passed to your team", "Transmis à votre équipe"),
          body: t(
            "Changes, cancellations and health questions reach you as a message.",
            "Les changements, les annulations et les questions de santé vous arrivent en message.",
          ),
        },
      ],
    },
    faqs: [
      {
        q: t("Can it sign someone up?", "Peut-il inscrire quelqu’un?"),
        a: t(
          "No. It answers questions from the information you approve and notes the person's details. Your team completes the sign-up and the payment.",
          "Non. Il répond aux questions à partir de l’information que vous approuvez et note les coordonnées. Votre équipe termine l’inscription et le paiement.",
        ),
      },
      {
        q: t("Does it connect to my class booking app?", "Est-il relié à mon application de réservation de cours?"),
        a: t(
          "No. It is not connected to gym or studio software, so it can't see whether a class is full. It takes the request and your team confirms.",
          "Non. Il n’est relié à aucun logiciel de gym ou de studio, donc il ne voit pas si un cours est complet. Il prend la demande et votre équipe confirme.",
        ),
      },
      {
        q: t("Will it give training or health advice?", "Donne-t-il des conseils d’entraînement ou de santé?"),
        a: t(
          "No. It tells the caller that a coach will answer, and puts the question in the message you receive.",
          "Non. Il dit à l’appelant qu’un entraîneur lui répondra, et met la question dans le message que vous recevez.",
        ),
      },
      {
        q: t("Does it speak French and English?", "Parle-t-il français et anglais?"),
        a: t(
          "Yes. It answers in either language and follows the caller if they switch.",
          "Oui. Il répond dans l’une ou l’autre langue et suit l’appelant s’il change de langue.",
        ),
      },
    ],
    cta: {
      title: t("Hear it take a membership call", "Écoutez-le répondre à une demande d’abonnement"),
      body: t(
        "Book a free demo. We'll play a call from a future member of your studio, in French or English.",
        "Réservez une démo gratuite. On vous montre l’appel d’un futur membre de votre studio, en français ou en anglais.",
      ),
    },
  },
};
