import type { IndustryEntry, IndustryPageContent } from "../types";
import {
  BOOKING_FAQ,
  CALLBACK_CONFIRMED,
  LABEL,
  PRICE_FAQ,
  QUOTES_FOLLOWED_UP,
  booked,
  caller,
  exchange,
  field,
  flagged,
  receptionist,
  requested,
  t,
} from "./trade-page";

/**
 * The pages of the trades in the Solutions menu. These businesses go to the
 * customer, so they claim the same capabilities as Home services, including
 * booking on Professional.
 */

const PLUMBING: IndustryPageContent = {
  hero: {
    eyebrow: t("Plumbing", "Plomberie"),
    headline: t<[string, string]>(
      ["Water doesn't wait.", "Neither does the caller."],
      ["L’eau n’attend pas.", "Le client non plus."],
    ),
    subheading: t(
      "When you're under a sink, TradeCatch answers in French or English, asks whether the water is shut off, takes the address and puts the urgent calls at the top of your list.",
      "Quand vous êtes sous un évier, TradeCatch répond en français ou en anglais, demande si l’eau est fermée, prend l’adresse et fait passer les appels urgents en premier.",
    ),
  },
  photos: [
    {
      id: "plumbing-pipe",
      motif: "pipe",
      alt: t("A copper pipe being repaired under a sink", "Un tuyau de cuivre en réparation sous un évier"),
      caption: t("Under the sink", "Sous l’évier"),
    },
  ],
  problems: [
    {
      title: t("The urgent ones call around", "Les clients pressés appellent partout"),
      body: t(
        "Someone with water on the floor dials until a plumber answers. If it rings out at your number, the job is gone in a minute.",
        "Quelqu’un qui a de l’eau sur le plancher compose jusqu’à ce qu’un plombier réponde. Si ça sonne dans le vide chez vous, le travail est parti en une minute.",
      ),
    },
    {
      title: t("Wet hands, no phone", "Les mains mouillées, pas de téléphone"),
      body: t(
        "You can't pick up with a torch in your hand, and you can't call back until the job is done.",
        "Impossible de répondre avec un chalumeau dans la main, et impossible de rappeler avant d’avoir fini.",
      ),
    },
    {
      title: t("A drip and a flood sound the same", "Une goutte et une inondation sonnent pareil"),
      body: t(
        "Voicemail gives you \"there's a leak\". It doesn't say how bad, where, or whether the valve is closed.",
        "La boîte vocale vous dit « il y a une fuite ». Elle ne dit ni la gravité, ni l’endroit, ni si la valve est fermée.",
      ),
    },
  ],
  benefits: [
    {
      icon: "urgent",
      title: t("Flooding flagged first", "Les dégâts d’eau signalés en premier"),
      body: t(
        "An active leak reaches you marked urgent, with the reason. A slow tap waits its turn.",
        "Une fuite active vous arrive marquée urgente, avec la raison. Un robinet qui goutte attend son tour.",
      ),
    },
    {
      icon: "note",
      title: t("The right first questions", "Les bonnes premières questions"),
      body: t(
        "What is happening, where in the home, and is water still running. You know what to bring before you call back.",
        "Ce qui se passe, où dans la maison, et si l’eau coule encore. Vous savez quoi apporter avant de rappeler.",
      ),
    },
    {
      icon: "address",
      title: t("The address, read back", "L’adresse, relue au client"),
      body: t(
        "Number, street, unit and city are repeated to the caller, so you don't drive to the wrong building.",
        "Numéro, rue, appartement et ville sont répétés au client, pour ne pas vous rendre au mauvais immeuble.",
      ),
    },
    QUOTES_FOLLOWED_UP,
  ],
  demo: {
    setup: t(
      "Fictional call. Monday, 6:50 a.m., before your first job.",
      "Appel fictif. Lundi, 6 h 50, avant votre premier chantier.",
    ),
    lines: [
      caller("There's water coming through my kitchen ceiling!", "Il y a de l’eau qui coule du plafond de ma cuisine!"),
      receptionist(
        "I'm sorry, let's get this to the team. Were you able to close the main valve?",
        "Désolée d’entendre ça, je transmets tout à l’équipe. Avez-vous pu fermer la valve principale?",
      ),
      caller("Yes, just now. It's the bathroom above.", "Oui, à l’instant. C’est la salle de bain au-dessus."),
      receptionist("Good. What's the address, with the city?", "Parfait. Quelle est l’adresse, avec la ville?"),
      caller("418 Wellington Street, Verdun.", "Le 418, rue Wellington, à Verdun."),
      receptionist(
        "418 Wellington Street, Verdun. I've marked it urgent, and the team will call you at this number.",
        "Le 418, rue Wellington, à Verdun. Je l’ai marqué urgent, et l’équipe vous rappelle à ce numéro.",
      ),
    ],
    fields: [
      field(LABEL.request, "Leak from the upstairs bathroom, main valve closed", "Fuite de la salle de bain à l’étage, valve principale fermée"),
      field(LABEL.address, "418 Wellington Street, Verdun (confirmed)", "418, rue Wellington, Verdun (confirmée)"),
      field(LABEL.urgency, "Urgent", "Urgent"),
      CALLBACK_CONFIRMED,
    ],
    outcome: {
      kind: "humanFollowUp",
      capability: "ownerAlerts",
      title: t("You're alerted: urgent leak", "Vous êtes alerté : fuite urgente"),
      body: t(
        "The summary, the address and the number are in your alert. You decide who goes.",
        "Le résumé, l’adresse et le numéro sont dans votre alerte. Vous décidez qui y va.",
      ),
    },
  },
  workflow: {
    inbound: t("A homeowner calls", "Un client appelle"),
    middle: t("TradeCatch asks what is leaking and where", "TradeCatch demande ce qui coule et où"),
    outcomes: [
      booked(
        t("Visit booked", "Visite réservée"),
        exchange(
          t("My kitchen drain is blocked. Are you free Wednesday?", "Mon drain de cuisine est bouché. Êtes-vous libres mercredi?"),
          t("Wednesday at 9 is open. Would you like me to book it?", "Mercredi à 9 h, c’est libre. Voulez-vous que je réserve?"),
        ),
      ),
      requested(
        t("Preferred time noted", "Moment souhaité noté"),
        exchange(
          t("I want to replace my water heater, sometime next week.", "Je veux remplacer mon chauffe-eau la semaine prochaine."),
          t("Noted, next week. Which day suits you best? The team will confirm.", "C’est noté, la semaine prochaine. Quel jour vous convient? L’équipe confirmera."),
        ),
      ),
      flagged(
        t("Urgent leak flagged", "Fuite urgente signalée"),
        t("It reaches you marked urgent, with what the caller described.", "Elle vous arrive marquée urgente, avec ce que le client a décrit."),
        exchange(
          t("The pipe burst and I can't stop the water!", "Le tuyau a éclaté et je n’arrive pas à arrêter l’eau!"),
          t("I'm marking this urgent now. What's the address?", "Je le marque urgent tout de suite. Quelle est l’adresse?"),
        ),
      ),
    ],
  },
  faqs: [
    {
      q: t("How does it know a leak is urgent?", "Comment sait-il qu’une fuite est urgente?"),
      a: t(
        "It goes by what the caller says: water still running, flooding, no water at all. The request is marked urgent with that reason, and you decide what to do. It does not send anyone.",
        "Il se fie à ce que le client dit : l’eau coule encore, il y a une inondation, il n’y a plus d’eau. La demande est marquée urgente avec cette raison, et vous décidez. Il n’envoie personne.",
      ),
    },
    {
      q: t("Will it tell callers how to fix a leak?", "Va-t-il expliquer au client comment réparer une fuite?"),
      a: t(
        "No. It may ask whether the water is shut off, but the plumbing advice is yours to give.",
        "Non. Il peut demander si l’eau est fermée, mais c’est à vous de donner les conseils de plomberie.",
      ),
    },
    BOOKING_FAQ,
    PRICE_FAQ,
  ],
  cta: {
    title: t("Hear it take a leak call", "Écoutez-le prendre un appel de fuite"),
    body: t(
      "Book a free demo. We'll play a plumbing call from the first ring to your alert, in French or English.",
      "Réservez une démo gratuite. On vous montre un appel de plomberie, de la première sonnerie à votre alerte, en français ou en anglais.",
    ),
  },
};

const HVAC: IndustryPageContent = {
  hero: {
    eyebrow: t("Heating and cooling", "Chauffage et climatisation"),
    headline: t<[string, string]>(
      ["First cold night.", "Every call still answered."],
      ["Première nuit froide.", "Chaque appel est répondu."],
    ),
    subheading: t(
      "When the season turns, the phone rings all day. TradeCatch answers in French or English, notes what the system is doing, flags homes without heat and, on Professional, books the service visit.",
      "Quand la saison change, le téléphone sonne toute la journée. TradeCatch répond en français ou en anglais, note ce que fait le système, signale les maisons sans chauffage et, avec Professional, réserve la visite de service.",
    ),
  },
  photos: [
    {
      id: "hvac-airflow",
      motif: "airflow",
      alt: t("A heat pump outside a house in winter", "Une thermopompe à l’extérieur d’une maison en hiver"),
      caption: t("Peak season", "Haute saison"),
    },
  ],
  problems: [
    {
      title: t("Everyone calls the same week", "Tout le monde appelle la même semaine"),
      body: t(
        "The first freeze and the first heat wave bring a month of calls in a few days. One phone can't take them all.",
        "Le premier gel et la première canicule amènent un mois d’appels en quelques jours. Un seul téléphone ne suffit pas.",
      ),
    },
    {
      title: t("No heat gets lost among tune-ups", "La panne se perd parmi les entretiens"),
      body: t(
        "A family without heat sits in the same voicemail box as a filter question.",
        "Une famille sans chauffage attend dans la même boîte vocale qu’une question de filtre.",
      ),
    },
    {
      title: t("Big install quotes go cold", "Les grosses soumissions refroidissent"),
      body: t(
        "You priced the heat pump, then the season took over. Nobody called the customer back.",
        "Vous avez chiffré la thermopompe, puis la saison a pris le dessus. Personne n’a rappelé le client.",
      ),
    },
  ],
  benefits: [
    {
      icon: "urgent",
      title: t("No heat comes first", "Les pannes passent en premier"),
      body: t(
        "A home without heat reaches you marked urgent, with the reason, ahead of the maintenance requests.",
        "Une maison sans chauffage vous arrive marquée urgente, avec la raison, avant les demandes d’entretien.",
      ),
    },
    {
      icon: "calendar",
      title: t("Service visits booked", "Visites de service réservées"),
      body: t(
        "On Professional, once your calendar is connected and tested, callers pick an open time during the call.",
        "Avec Professional, une fois votre agenda branché et testé, le client choisit une plage libre pendant l’appel.",
      ),
    },
    {
      icon: "note",
      title: t("What the system is doing", "Ce que fait le système"),
      body: t(
        "Blowing cold, making noise, not starting. The symptom is written in the caller's words for your technician.",
        "Il souffle froid, il fait du bruit, il ne part pas. Le symptôme est noté dans les mots du client pour votre technicien.",
      ),
    },
    {
      icon: "followUp",
      title: t("Install quotes followed up", "Soumissions d’installation relancées"),
      body: t(
        "A heat pump or furnace quote with no answer gets two polite texts, after one day and after five, then it stops.",
        "Une soumission de thermopompe ou de fournaise sans réponse reçoit deux textos polis, après un jour et après cinq, puis la relance s’arrête.",
      ),
    },
  ],
  demo: {
    setup: t(
      "Fictional call. Thursday, 7:15 p.m., minus eighteen outside.",
      "Appel fictif. Jeudi, 19 h 15, moins dix-huit dehors.",
    ),
    lines: [
      caller("Hi, our furnace stopped. It's getting cold in here.", "Bonjour, notre fournaise a arrêté. Il commence à faire froid."),
      receptionist(
        "I'm sorry to hear that. Since when, and is it doing anything at all?",
        "Désolée d’entendre ça. Depuis quand, et est-ce qu’elle fait encore quelque chose?",
      ),
      caller("Since four o'clock. It clicks but never starts.", "Depuis 16 h. Elle fait un clic, mais elle ne part pas."),
      receptionist("Thank you. What's the address?", "Merci. Quelle est l’adresse?"),
      caller("77 Cartier Avenue, Longueuil.", "Le 77, avenue Cartier, à Longueuil."),
      receptionist(
        "77 Cartier Avenue, Longueuil. I've marked it urgent, no heat, and the team has it now.",
        "Le 77, avenue Cartier, à Longueuil. C’est marqué urgent, sans chauffage, et l’équipe l’a reçu.",
      ),
    ],
    fields: [
      field(LABEL.request, "Furnace clicks but won't start, no heat since 4 p.m.", "La fournaise fait un clic mais ne part pas, sans chauffage depuis 16 h"),
      field(LABEL.address, "77 Cartier Avenue, Longueuil (confirmed)", "77, avenue Cartier, Longueuil (confirmée)"),
      field(LABEL.urgency, "Urgent: no heat", "Urgent : sans chauffage"),
      CALLBACK_CONFIRMED,
    ],
    outcome: {
      kind: "humanFollowUp",
      capability: "ownerAlerts",
      title: t("You have the details", "Vous avez les détails"),
      body: t(
        "The symptom, the address and the number arrive in your alert. You call back knowing what to expect.",
        "Le symptôme, l’adresse et le numéro arrivent dans votre alerte. Vous rappelez en sachant à quoi vous attendre.",
      ),
    },
  },
  workflow: {
    inbound: t("A customer calls", "Un client appelle"),
    middle: t("TradeCatch notes what the system is doing", "TradeCatch note ce que fait le système"),
    outcomes: [
      booked(
        t("Service visit booked", "Visite de service réservée"),
        exchange(
          t("I'd like my heat pump serviced before winter.", "J’aimerais faire entretenir ma thermopompe avant l’hiver."),
          t("Tuesday at 1 is open. Does that work for you?", "Mardi à 13 h, c’est libre. Est-ce que ça vous va?"),
        ),
      ),
      requested(
        t("Estimate visit requested", "Visite d’estimation demandée"),
        exchange(
          t("I want a price on a new heat pump.", "Je veux un prix pour une nouvelle thermopompe."),
          t("The team will visit to estimate it. Which day suits you?", "L’équipe passera pour l’estimer. Quel jour vous convient?"),
        ),
      ),
      flagged(
        t("No heat flagged", "Panne de chauffage signalée"),
        t("It reaches you ahead of the routine requests, with the reason.", "Elle vous arrive avant les demandes courantes, avec la raison."),
        exchange(
          t("We have no heat and there's a baby in the house.", "On n’a plus de chauffage et il y a un bébé dans la maison."),
          t("I'm marking this urgent. What's the address?", "Je le marque urgent. Quelle est l’adresse?"),
        ),
      ),
    ],
  },
  faqs: [
    {
      q: t("Can it handle a seasonal rush?", "Peut-il absorber une pointe saisonnière?"),
      a: t(
        "It answers while you and your office are busy, and each call becomes one request in your dashboard. Your plan includes a number of minutes, shown on the pricing page.",
        "Il répond pendant que vous et votre bureau êtes occupés, et chaque appel devient une demande dans votre tableau de bord. Votre forfait comprend un nombre de minutes, indiqué sur la page des tarifs.",
      ),
    },
    {
      q: t("What if a caller smells gas?", "Et si un client sent une odeur de gaz?"),
      a: t(
        "The request is marked as an emergency and you are alerted. TradeCatch is not an emergency service: it does not dispatch anyone or replace a call to 911 or the gas company.",
        "La demande est marquée comme une urgence et vous êtes alerté. TradeCatch n’est pas un service d’urgence : il n’envoie personne et ne remplace pas un appel au 911 ou à la compagnie de gaz.",
      ),
    },
    BOOKING_FAQ,
    PRICE_FAQ,
  ],
  cta: {
    title: t("Hear it on your busiest day", "Écoutez-le pendant votre plus grosse journée"),
    body: t(
      "Book a free demo. We'll play a no-heat call and a tune-up call, in French or English.",
      "Réservez une démo gratuite. On vous montre un appel de panne et un appel d’entretien, en français ou en anglais.",
    ),
  },
};

const ELECTRICAL: IndustryPageContent = {
  hero: {
    eyebrow: t("Electrical", "Électricité"),
    headline: t<[string, string]>(
      ["Hands in the panel.", "The phone is covered."],
      ["Les mains dans le panneau.", "Le téléphone est couvert."],
    ),
    subheading: t(
      "TradeCatch answers while you work safely. It finds out whether it's an outlet, a panel or a burning smell, takes the address and tells you which calls can't wait.",
      "TradeCatch répond pendant que vous travaillez en sécurité. Il demande s’il s’agit d’une prise, d’un panneau ou d’une odeur de brûlé, prend l’adresse et vous dit quels appels ne peuvent pas attendre.",
    ),
  },
  photos: [
    {
      id: "electrical-spark",
      motif: "spark",
      alt: t("An open electrical panel with labelled breakers", "Un panneau électrique ouvert avec des disjoncteurs étiquetés"),
      caption: t("At the panel", "Devant le panneau"),
    },
  ],
  problems: [
    {
      title: t("Answering isn't safe", "Répondre n’est pas sécuritaire"),
      body: t(
        "You don't reach for a phone with a panel open. By the time it's closed, the caller has moved on.",
        "On ne prend pas son téléphone devant un panneau ouvert. Quand il est refermé, le client est passé à un autre.",
      ),
    },
    {
      title: t("Every message says \"no power\"", "Chaque message dit « pas de courant »"),
      body: t(
        "One room or the whole house? Since when? Any smell? You have to call back just to find out what the job is.",
        "Une pièce ou toute la maison? Depuis quand? Une odeur? Il faut rappeler juste pour savoir de quel travail il s’agit.",
      ),
    },
    {
      title: t("Estimates pile up unanswered", "Les estimations s’accumulent sans réponse"),
      body: t(
        "Panel upgrades and charger installs need a second touch. After a full day on site, it rarely happens.",
        "Un changement de panneau ou une borne de recharge demandent une relance. Après une journée de chantier, elle se fait rarement.",
      ),
    },
  ],
  benefits: [
    {
      icon: "note",
      title: t("Jobs qualified on the call", "Des travaux qualifiés pendant l’appel"),
      body: t(
        "What isn't working, where, and since when. You can tell a quick fix from a rewiring before you call.",
        "Ce qui ne fonctionne pas, où, et depuis quand. Vous distinguez une petite réparation d’un recâblage avant de rappeler.",
      ),
    },
    {
      icon: "urgent",
      title: t("Burning smell, flagged", "Odeur de brûlé, signalée"),
      body: t(
        "Signs of danger are marked in your alert with the caller's own words, so they don't wait in a list.",
        "Les signes de danger sont marqués dans votre alerte avec les mots du client, pour ne pas attendre dans une liste.",
      ),
    },
    {
      icon: "address",
      title: t("The address, read back", "L’adresse, relue au client"),
      body: t(
        "Number, street, unit and city are confirmed with the caller before anything is booked.",
        "Numéro, rue, appartement et ville sont confirmés avec le client avant toute réservation.",
      ),
    },
    QUOTES_FOLLOWED_UP,
  ],
  demo: {
    setup: t(
      "Fictional call. Wednesday, 2:30 p.m., you're in a commercial panel.",
      "Appel fictif. Mercredi, 14 h 30, vous êtes dans un panneau commercial.",
    ),
    lines: [
      caller("Hi, I'd like a charger installed for my electric car.", "Bonjour, j’aimerais faire installer une borne pour mon auto électrique."),
      receptionist("Happy to note that. Where would it go?", "Avec plaisir, je le note. Où irait-elle?"),
      caller("In the garage. The panel is on the same wall.", "Dans le garage. Le panneau est sur le même mur."),
      receptionist(
        "Good to know. What's the address, and when could someone come see it?",
        "Bon à savoir. Quelle est l’adresse, et quand quelqu’un pourrait-il venir voir?",
      ),
      caller("905 Maple Street, Brossard. Friday morning.", "Le 905, rue des Érables, à Brossard. Vendredi matin."),
      receptionist(
        "905 Maple Street, Brossard, Friday morning. The team will call to confirm the time.",
        "Le 905, rue des Érables, à Brossard, vendredi matin. L’équipe vous appelle pour confirmer l’heure.",
      ),
    ],
    fields: [
      field(LABEL.request, "Car charger in the garage, panel on the same wall", "Borne de recharge au garage, panneau sur le même mur"),
      field(LABEL.address, "905 Maple Street, Brossard (confirmed)", "905, rue des Érables, Brossard (confirmée)"),
      field(LABEL.time, "Friday morning", "Vendredi matin"),
      field(LABEL.urgency, "Not urgent", "Pas urgent"),
    ],
    outcome: {
      kind: "requested",
      capability: "appointmentRequests",
      title: t("A qualified job to confirm", "Un travail qualifié à confirmer"),
      body: t(
        "You already know what, where and when. One call settles Friday.",
        "Vous savez déjà quoi, où et quand. Un appel suffit pour régler vendredi.",
      ),
    },
  },
  workflow: {
    inbound: t("A customer calls", "Un client appelle"),
    middle: t("TradeCatch finds out what kind of job it is", "TradeCatch détermine de quel travail il s’agit"),
    outcomes: [
      booked(
        t("Visit booked", "Visite réservée"),
        exchange(
          t("Two outlets stopped working in my kitchen.", "Deux prises ne fonctionnent plus dans ma cuisine."),
          t("I can offer Thursday at 11. Shall I book it?", "Je peux vous proposer jeudi à 11 h. Je réserve?"),
        ),
      ),
      requested(
        t("Estimate requested", "Estimation demandée"),
        exchange(
          t("I need a price to replace an old fuse panel.", "J’ai besoin d’un prix pour remplacer un vieux panneau à fusibles."),
          t("Noted. Which day could someone come and look?", "C’est noté. Quel jour quelqu’un pourrait-il venir voir?"),
        ),
      ),
      flagged(
        t("Danger flagged", "Danger signalé"),
        t("It reaches you marked urgent. TradeCatch gives no electrical advice.", "L’appel vous arrive marqué urgent. TradeCatch ne donne aucun conseil en électricité."),
        exchange(
          t("There's a burning smell near my panel.", "Ça sent le brûlé près de mon panneau."),
          t("I'm flagging this as urgent right now. What's the address?", "Je le signale comme urgent tout de suite. Quelle est l’adresse?"),
        ),
      ),
    ],
  },
  faqs: [
    {
      q: t("What does it ask an electrical customer?", "Que demande-t-il à un client en électricité?"),
      a: t(
        "What isn't working or what they want installed, where, since when, and whether there is a burning smell. Then the address and the best number to reach them.",
        "Ce qui ne fonctionne pas ou ce qu’il veut faire installer, où, depuis quand, et s’il y a une odeur de brûlé. Puis l’adresse et le meilleur numéro pour le joindre.",
      ),
    },
    {
      q: t("What happens with a dangerous situation?", "Que se passe-t-il en cas de danger?"),
      a: t(
        "The request is marked as an emergency and you are alerted. TradeCatch does not dispatch anyone and does not replace a call to 911.",
        "La demande est marquée comme une urgence et vous êtes alerté. TradeCatch n’envoie personne et ne remplace pas un appel au 911.",
      ),
    },
    BOOKING_FAQ,
    PRICE_FAQ,
  ],
  cta: {
    title: t("Hear it qualify an electrical job", "Écoutez-le qualifier un travail d’électricité"),
    body: t(
      "Book a free demo. We'll walk through a call like yours, in French or English.",
      "Réservez une démo gratuite. On parcourt un appel comme les vôtres, en français ou en anglais.",
    ),
  },
};

const LANDSCAPING: IndustryPageContent = {
  hero: {
    eyebrow: t("Landscaping", "Aménagement paysager"),
    headline: t<[string, string]>(
      ["Spring is calling.", "Someone picks up."],
      ["Le printemps appelle.", "Quelqu’un répond."],
    ),
    subheading: t(
      "When the ground thaws, everyone wants a price. TradeCatch answers in French or English while the mower runs, notes the yard, the work and the timing, and follows up on the quotes you send.",
      "Quand le sol dégèle, tout le monde veut un prix. TradeCatch répond en français ou en anglais pendant que la tondeuse tourne, note le terrain, les travaux et le moment, et relance les soumissions que vous envoyez.",
    ),
  },
  photos: [
    {
      id: "landscaping-leaf",
      motif: "leaf",
      alt: t("A landscaped front yard with young trees", "Un terrain avant aménagé avec de jeunes arbres"),
      caption: t("In season", "En pleine saison"),
    },
  ],
  problems: [
    {
      title: t("The whole season calls at once", "Toute la saison appelle en même temps"),
      body: t(
        "Openings, sod, hedges, patios. The year's inquiries land while the crew is already out.",
        "Ouvertures de terrain, tourbe, haies, patios. Les demandes de l’année arrivent quand l’équipe est déjà sur la route.",
      ),
    },
    {
      title: t("You can't hear it ring", "On n’entend pas sonner"),
      body: t(
        "Mowers, blowers, ear protection. You find the missed calls at lunch, and no messages.",
        "Tondeuses, souffleurs, coquilles. À midi, vous trouvez les appels manqués, et aucun message.",
      ),
    },
    {
      title: t("Quotes left on the kitchen table", "Des soumissions oubliées sur la table"),
      body: t(
        "The customer meant to say yes. Nobody reminded them, and the work went to someone else.",
        "Le client voulait dire oui. Personne ne le lui a rappelé, et les travaux sont allés à un autre.",
      ),
    },
  ],
  benefits: [
    {
      icon: "note",
      title: t("The yard and the work", "Le terrain et les travaux"),
      body: t(
        "Maintenance or a new patio, front or back, rough size. You arrive at the estimate with a head start.",
        "Entretien ou nouveau patio, avant ou arrière, grandeur approximative. Vous arrivez à l’estimation avec une longueur d’avance.",
      ),
    },
    {
      icon: "calendar",
      title: t("Estimate visits lined up", "Visites d’estimation planifiées"),
      body: t(
        "The day the customer would like goes into the request. On Professional, the visit can be booked during the call.",
        "Le jour souhaité par le client est ajouté à la demande. Avec Professional, la visite peut être réservée pendant l’appel.",
      ),
    },
    QUOTES_FOLLOWED_UP,
    {
      icon: "text",
      title: t("Missed callers texted back", "Les appels manqués relancés par texto"),
      body: t(
        "If a call slips through, the customer gets a text within minutes, while they're still looking at their yard.",
        "Si un appel passe entre les mailles, le client reçoit un texto en quelques minutes, pendant qu’il regarde encore son terrain.",
      ),
    },
  ],
  demo: {
    setup: t(
      "Fictional call. Late April, 12:10 p.m., the crew is laying sod.",
      "Appel fictif. Fin avril, 12 h 10, l’équipe pose de la tourbe.",
    ),
    lines: [
      caller("Hi, I'd like a price to redo my backyard.", "Bonjour, j’aimerais un prix pour refaire ma cour arrière."),
      receptionist("Happy to help. What do you have in mind for it?", "Avec plaisir. Qu’est-ce que vous avez en tête?"),
      caller("A small patio and a cedar hedge along the fence.", "Un petit patio et une haie de cèdres le long de la clôture."),
      receptionist("Lovely. What's the address, and which day suits a visit?", "C’est beau. Quelle est l’adresse, et quel jour vous convient pour une visite?"),
      caller("62 Lakeshore Road, Pointe-Claire. Any evening.", "Le 62, chemin du Bord-du-Lac, à Pointe-Claire. N’importe quel soir."),
      receptionist(
        "62 Lakeshore Road, Pointe-Claire, an evening. The team will call you to set the time.",
        "Le 62, chemin du Bord-du-Lac, à Pointe-Claire, en soirée. L’équipe vous appelle pour fixer l’heure.",
      ),
    ],
    fields: [
      field(LABEL.request, "Backyard: small patio and cedar hedge", "Cour arrière : petit patio et haie de cèdres"),
      field(LABEL.address, "62 Lakeshore Road, Pointe-Claire (confirmed)", "62, chemin du Bord-du-Lac, Pointe-Claire (confirmée)"),
      field(LABEL.time, "Any evening", "N’importe quel soir"),
      CALLBACK_CONFIRMED,
    ],
    outcome: {
      kind: "requested",
      capability: "appointmentRequests",
      title: t("Estimate visit to confirm", "Visite d’estimation à confirmer"),
      body: t(
        "You see the project and the evenings that work, and set the visit at the end of the day.",
        "Vous voyez le projet et les soirs possibles, et vous fixez la visite en fin de journée.",
      ),
    },
  },
  workflow: {
    inbound: t("A homeowner calls", "Un propriétaire appelle"),
    middle: t("TradeCatch notes the yard, the work and the timing", "TradeCatch note le terrain, les travaux et le moment"),
    outcomes: [
      booked(
        t("Estimate visit booked", "Visite d’estimation réservée"),
        exchange(
          t("Can someone come measure for sod this week?", "Quelqu’un peut venir mesurer pour de la tourbe cette semaine?"),
          t("Thursday at 4 is open. Would you like that time?", "Jeudi à 16 h, c’est libre. Est-ce que ça vous va?"),
        ),
      ),
      requested(
        t("Season request noted", "Demande de saison notée"),
        exchange(
          t("Do you do weekly mowing? I'd start in May.", "Faites-vous la tonte chaque semaine? Je commencerais en mai."),
          t("I've noted weekly mowing from May. The team will call you about it.", "C’est noté : tonte chaque semaine dès mai. L’équipe vous appelle à ce sujet."),
        ),
      ),
      {
        kind: "handled",
        capability: "quoteFollowUp",
        exchange: exchange(
          t("I have your quote here, I'm still deciding.", "J’ai votre soumission ici, j’hésite encore."),
          t("No rush. I'll let the team know you called.", "Prenez votre temps. Je dis à l’équipe que vous avez appelé."),
        ),
        title: t("Quote followed up", "Soumission relancée"),
        body: t(
          "A quote you sent gets two reminders by text if the customer goes quiet.",
          "Une soumission envoyée reçoit deux rappels par texto si le client ne répond pas.",
        ),
      },
    ],
  },
  faqs: [
    {
      q: t("Does it cover paving, fencing and excavation?", "Est-ce que ça couvre le pavage, les clôtures et l’excavation?"),
      a: t(
        "Yes. You describe your services during setup, and the receptionist takes requests for those. If a caller asks for something you don't list, it says the team will confirm.",
        "Oui. Vous décrivez vos services pendant l’installation, et la réceptionniste prend les demandes pour ceux-là. Si un client demande autre chose, elle dit que l’équipe confirmera.",
      ),
    },
    {
      q: t("I also do snow removal. Can one number handle both?", "Je fais aussi le déneigement. Un seul numéro suffit?"),
      a: t(
        "Yes. List both services and update your hours when the season changes. The request says which one the caller needs.",
        "Oui. Inscrivez les deux services et mettez vos heures à jour quand la saison change. La demande précise ce que le client cherche.",
      ),
    },
    BOOKING_FAQ,
    PRICE_FAQ,
  ],
  cta: {
    title: t("Be ready before the rush", "Soyez prêt avant la ruée"),
    body: t(
      "Book a free demo. We'll play a spring call, from the question to the request on your phone, in French or English.",
      "Réservez une démo gratuite. On vous montre un appel de printemps, de la question à la demande sur votre téléphone, en français ou en anglais.",
    ),
  },
};

const SNOW_REMOVAL: IndustryPageContent = {
  hero: {
    eyebrow: t("Snow removal", "Déneigement"),
    headline: t<[string, string]>(
      ["Storm at four.", "Phones at five."],
      ["La tempête à 4 h.", "Les appels à 5 h."],
    ),
    subheading: t(
      "While you clear the route, TradeCatch answers in French or English, notes the address and the driveway, flags blocked access and follows up on the season quotes you send.",
      "Pendant que vous faites votre tournée, TradeCatch répond en français ou en anglais, note l’adresse et l’entrée, signale les accès bloqués et relance vos soumissions de saison.",
    ),
  },
  photos: [
    {
      id: "snow-route",
      motif: "snow",
      alt: t("A snow-removal truck clearing a driveway at dawn", "Une déneigeuse dégage une entrée au lever du jour"),
      caption: t("On the route", "Sur la tournée"),
    },
  ],
  problems: [
    {
      title: t("Calls come during the storm", "Les appels arrivent pendant la tempête"),
      body: t(
        "The hour the phone rings most is the hour you can't leave the wheel.",
        "L’heure où le téléphone sonne le plus est celle où vous ne pouvez pas lâcher le volant.",
      ),
    },
    {
      title: t("Contract season is short", "La saison des contrats est courte"),
      body: t(
        "Customers shop in October, and the company that answers and sends a price is the one they remember.",
        "Les clients magasinent en octobre, et c’est l’entreprise qui répond et envoie un prix qu’ils retiennent.",
      ),
    },
    {
      title: t("\"You missed my driveway\"", "« Vous avez oublié mon entrée »"),
      body: t(
        "With no address and no name, a voicemail like that costs you three calls to sort out.",
        "Sans adresse ni nom, un message comme celui-là vous coûte trois appels à démêler.",
      ),
    },
  ],
  benefits: [
    {
      icon: "followUp",
      title: t("Season quotes that get an answer", "Des soumissions qui obtiennent une réponse"),
      body: t(
        "The quote you send is followed up by text after one day and after five, and it stops at a yes, a no or a STOP.",
        "La soumission que vous envoyez est relancée par texto après un jour et après cinq, et ça s’arrête à un oui, un non ou un STOP.",
      ),
    },
    {
      icon: "address",
      title: t("The address and the driveway", "L’adresse et l’entrée"),
      body: t(
        "Street, number and city are read back, with the size of the driveway in the caller's words.",
        "La rue, le numéro et la ville sont relus, avec la grandeur de l’entrée dans les mots du client.",
      ),
    },
    {
      icon: "urgent",
      title: t("Blocked access flagged", "Accès bloqué signalé"),
      body: t(
        "Someone who can't get out reaches you marked urgent, with the reason they gave.",
        "L’appel de quelqu’un qui ne peut pas sortir vous arrive marqué urgent, avec la raison donnée.",
      ),
    },
    {
      icon: "text",
      title: t("Missed callers texted back", "Les appels manqués relancés par texto"),
      body: t(
        "If a call still slips through, the customer gets a text within minutes and can leave the request there.",
        "Si un appel passe quand même, le client reçoit un texto en quelques minutes et peut y laisser sa demande.",
      ),
    },
  ],
  demo: {
    setup: t(
      "Fictional call. Mid-October, 5:40 p.m., the first snow is in the forecast.",
      "Appel fictif. Mi-octobre, 17 h 40, la première neige est annoncée.",
    ),
    lines: [
      caller("Hi, do you still have room on your route this winter?", "Bonjour, avez-vous encore de la place pour l’hiver?"),
      receptionist("I can take your request for the team. What's the address?", "Je peux prendre votre demande pour l’équipe. Quelle est l’adresse?"),
      caller("240 Notre-Dame Street, Repentigny. A double driveway.", "Le 240, rue Notre-Dame, à Repentigny. Une entrée double."),
      receptionist(
        "240 Notre-Dame Street, Repentigny, a double driveway. Is it for the whole season?",
        "Le 240, rue Notre-Dame, à Repentigny, une entrée double. C’est pour toute la saison?",
      ),
      caller("Yes, with the steps if you do them.", "Oui, avec les marches si vous les faites."),
      receptionist(
        "Noted: full season, double driveway, steps. The team will call you with a price.",
        "C’est noté : saison complète, entrée double, marches. L’équipe vous appelle avec un prix.",
      ),
    ],
    fields: [
      field(LABEL.request, "Full season, double driveway and steps", "Saison complète, entrée double et marches"),
      field(LABEL.address, "240 Notre-Dame Street, Repentigny (confirmed)", "240, rue Notre-Dame, Repentigny (confirmée)"),
      field(LABEL.urgency, "Not urgent", "Pas urgent"),
      CALLBACK_CONFIRMED,
    ],
    outcome: {
      kind: "humanFollowUp",
      capability: "ownerAlerts",
      title: t("A season contract to price", "Un contrat de saison à chiffrer"),
      body: t(
        "You check the route, send the quote, and TradeCatch follows up if they go quiet.",
        "Vous vérifiez la tournée, envoyez la soumission, et TradeCatch relance si le client ne répond pas.",
      ),
    },
  },
  workflow: {
    inbound: t("A customer calls", "Un client appelle"),
    middle: t("TradeCatch notes the address and the driveway", "TradeCatch note l’adresse et l’entrée"),
    outcomes: [
      {
        kind: "requested",
        capability: "requestIntake",
        exchange: exchange(
          t("How much for the season, for a single driveway?", "C’est combien pour la saison, une entrée simple?"),
          t("I'll note it, and the team will call with a price. What's the address?", "Je le note, et l’équipe vous appelle avec un prix. Quelle est l’adresse?"),
        ),
        title: t("Season quote requested", "Soumission de saison demandée"),
        body: t(
          "The address and the driveway are in the request. Your team sends the price.",
          "L’adresse et l’entrée sont dans la demande. Votre équipe envoie le prix.",
        ),
      },
      {
        kind: "handled",
        capability: "quoteFollowUp",
        exchange: exchange(
          t("I got your quote, I'm comparing two companies.", "J’ai reçu votre soumission, je compare deux entreprises."),
          t("Of course. I'll tell the team you called.", "Bien sûr. Je dis à l’équipe que vous avez appelé."),
        ),
        title: t("Quote followed up", "Soumission relancée"),
        body: t(
          "Two reminders by text, then it stops. A yes, a no or a STOP ends it sooner.",
          "Deux rappels par texto, puis ça s’arrête. Un oui, un non ou un STOP y met fin plus tôt.",
        ),
      },
      flagged(
        t("Blocked access flagged", "Accès bloqué signalé"),
        t("It reaches you marked urgent. You decide whether the route changes.", "L’appel vous arrive marqué urgent. Vous décidez si la tournée change."),
        exchange(
          t("My driveway is blocked and I have a hospital appointment.", "Mon entrée est bloquée et j’ai un rendez-vous à l’hôpital."),
          t("I'm marking this urgent for the team. What's the address?", "Je le marque urgent pour l’équipe. Quelle est l’adresse?"),
        ),
      ),
    ],
  },
  faqs: [
    {
      q: t("Can it tell customers when the truck will pass?", "Peut-il dire au client quand le camion passera?"),
      a: t(
        "No. There is no live route tracking, so it never gives an arrival time. It takes the address and leaves the message for your team.",
        "Non. Il n’y a pas de suivi des tournées en direct, donc il ne donne jamais d’heure de passage. Il prend l’adresse et laisse le message à votre équipe.",
      ),
    },
    {
      q: t("Does it renew last year's contracts?", "Renouvelle-t-il les contrats de l’an dernier?"),
      a: t(
        "Not today. It answers the customers who call about the new season and follows up on the quotes you send them.",
        "Pas pour l’instant. Il répond aux clients qui appellent pour la nouvelle saison et relance les soumissions que vous leur envoyez.",
      ),
    },
    {
      q: t("Does it check whether an address is on my route?", "Vérifie-t-il si une adresse est sur ma tournée?"),
      a: t(
        "No. It records the address exactly, and you decide whether it fits.",
        "Non. Il note l’adresse exacte, et c’est vous qui décidez si elle convient.",
      ),
    },
    PRICE_FAQ,
  ],
  cta: {
    title: t("Hear it on a storm morning", "Écoutez-le un matin de tempête"),
    body: t(
      "Book a free demo. We'll play a season inquiry and a blocked driveway, in French or English.",
      "Réservez une démo gratuite. On vous montre une demande de contrat et une entrée bloquée, en français ou en anglais.",
    ),
  },
};

const CONSTRUCTION: IndustryPageContent = {
  hero: {
    eyebrow: t("Construction", "Construction"),
    headline: t<[string, string]>(
      ["You're building this one.", "The next one is calling."],
      ["Vous bâtissez celui-ci.", "Le prochain projet appelle."],
    ),
    subheading: t(
      "Extensions, basements, new builds: someone with a project wants to talk to a person, not a mailbox. TradeCatch answers in French or English, notes the space, the size and the timing, and sends you a project you can price.",
      "Agrandissements, sous-sols, constructions neuves : quelqu’un qui a un projet veut une réponse, pas une boîte vocale. TradeCatch répond en français ou en anglais, note l’espace, la grandeur et l’échéancier, et vous envoie un projet prêt à chiffrer.",
    ),
  },
  photos: [
    {
      id: "construction-frame",
      motif: "frame",
      alt: t("The timber frame of a house under construction", "La charpente de bois d’une maison en construction"),
      caption: t("On site", "Sur le chantier"),
    },
  ],
  problems: [
    {
      title: t("The site is louder than the phone", "Le chantier enterre le téléphone"),
      body: t(
        "Between saws, deliveries and the crew, the call about your next big contract rings in a pocket nobody hears.",
        "Entre les scies, les livraisons et l’équipe, l’appel pour votre prochain gros contrat sonne dans une poche que personne n’entend.",
      ),
    },
    {
      title: t("Suppliers and projects, same voicemail", "Fournisseurs et projets, même boîte vocale"),
      body: t(
        "A supplier, a neighbour and a full extension all leave the same message: call me back.",
        "Un fournisseur, un voisin et un agrandissement complet laissent le même message : rappelez-moi.",
      ),
    },
    {
      title: t("Estimates take days, answers take weeks", "L’estimation prend des jours, la réponse des semaines"),
      body: t(
        "You put real work into a quote. Without a follow-up, you never learn whether it was read.",
        "Vous mettez beaucoup de travail dans une soumission. Sans relance, vous ne savez même pas si elle a été lue.",
      ),
    },
  ],
  benefits: [
    {
      icon: "note",
      title: t("A project, not just a number", "Un projet, pas juste un numéro"),
      body: t(
        "Which space, how big, what they want done and when they hope to start, written in the caller's words.",
        "Quel espace, quelle grandeur, les travaux voulus et le moment espéré, notés dans les mots du client.",
      ),
    },
    {
      icon: "calendar",
      title: t("Site visits lined up", "Visites planifiées"),
      body: t(
        "The preferred day goes into the request. On Professional, the visit can be booked during the call.",
        "Le jour souhaité est ajouté à la demande. Avec Professional, la visite peut être réservée pendant l’appel.",
      ),
    },
    QUOTES_FOLLOWED_UP,
    {
      icon: "languages",
      title: t("French or English", "En français ou en anglais"),
      body: t(
        "It answers in the caller's language and follows if they switch, so a project isn't lost at hello.",
        "Il répond dans la langue du client et le suit s’il en change, pour ne pas perdre un projet dès le bonjour.",
      ),
    },
  ],
  demo: {
    setup: t(
      "Fictional call. Tuesday, 10:05 a.m., concrete is being poured.",
      "Appel fictif. Mardi, 10 h 05, on coule le béton.",
    ),
    lines: [
      caller("Hello, we're thinking of adding a room at the back of our house.", "Bonjour, on pense ajouter une pièce à l’arrière de la maison."),
      receptionist("That's a nice project. About how big would it be?", "C’est un beau projet. Environ quelle grandeur?"),
      caller("Around twelve by sixteen feet. We're hoping for spring.", "Environ douze pieds par seize. On espère au printemps."),
      receptionist("Thank you. What's the address?", "Merci. Quelle est l’adresse?"),
      caller("1510 Victoria Avenue, Saint-Lambert.", "Le 1510, avenue Victoria, à Saint-Lambert."),
      receptionist(
        "1510 Victoria Avenue, Saint-Lambert. The team will call you to arrange a visit.",
        "Le 1510, avenue Victoria, à Saint-Lambert. L’équipe vous appelle pour organiser une visite.",
      ),
    ],
    fields: [
      field(LABEL.request, "Extension at the back, about 12 by 16 feet", "Agrandissement à l’arrière, environ 12 pieds par 16"),
      field(LABEL.address, "1510 Victoria Avenue, Saint-Lambert (confirmed)", "1510, avenue Victoria, Saint-Lambert (confirmée)"),
      field(t("Start", "Début des travaux"), "Spring", "Au printemps"),
      CALLBACK_CONFIRMED,
    ],
    outcome: {
      kind: "humanFollowUp",
      capability: "ownerAlerts",
      title: t("A project on your desk", "Un projet sur votre bureau"),
      body: t(
        "You know the scope before you call back, and you decide whether to visit.",
        "Vous connaissez l’ampleur avant de rappeler, et vous décidez si vous allez voir.",
      ),
    },
  },
  workflow: {
    inbound: t("Someone calls with a project", "Quelqu’un appelle avec un projet"),
    middle: t("TradeCatch notes the space, the size and the timing", "TradeCatch note l’espace, la grandeur et l’échéancier"),
    outcomes: [
      booked(
        t("Site visit booked", "Visite réservée"),
        exchange(
          t("Could you come see my basement before I decide?", "Pourriez-vous venir voir mon sous-sol avant que je décide?"),
          t("Monday at 3 is open. Shall I book the visit?", "Lundi à 15 h, c’est libre. Je réserve la visite?"),
        ),
      ),
      requested(
        t("Project request noted", "Demande de projet notée"),
        exchange(
          t("We want to finish our basement this fall.", "On veut finir notre sous-sol cet automne."),
          t("I've noted the basement, this fall. Which day is best for a visit?", "C’est noté : le sous-sol, cet automne. Quel jour vous convient pour une visite?"),
        ),
      ),
      {
        kind: "humanFollowUp",
        capability: "ownerAlerts",
        exchange: exchange(
          t("I'm calling about the delivery for your site tomorrow.", "J’appelle pour la livraison à votre chantier demain."),
          t("I'll pass that on right away. What number can they reach you at?", "Je transmets ça tout de suite. À quel numéro peut-on vous joindre?"),
        ),
        title: t("Message passed on", "Message transmis"),
        body: t(
          "Suppliers, inspectors and clients on current jobs reach you as a clear message.",
          "Les appels des fournisseurs, des inspecteurs et des clients en cours vous arrivent en message clair.",
        ),
      },
    ],
  },
  faqs: [
    {
      q: t("Can it estimate a project?", "Peut-il estimer un projet?"),
      a: t(
        "No. It records the space, the rough size, the work and the timing, and never gives a price you didn't provide. The estimate stays yours.",
        "Non. Il note l’espace, la grandeur approximative, les travaux et l’échéancier, et ne donne jamais un prix que vous n’avez pas fourni. L’estimation reste la vôtre.",
      ),
    },
    {
      q: t("What about calls for jobs already under way?", "Et les appels pour des chantiers en cours?"),
      a: t(
        "It takes the message with the caller's name and number and alerts you. It has no access to your project files, so it doesn't answer questions about progress.",
        "Il prend le message avec le nom et le numéro de l’appelant et vous avertit. Il n’a pas accès à vos dossiers de projet, donc il ne répond pas aux questions sur l’avancement.",
      ),
    },
    BOOKING_FAQ,
    {
      q: t("Does it follow up on my estimates?", "Relance-t-il mes soumissions?"),
      a: t(
        "Yes, on both plans. A quote with no answer gets a text after one day and another after five, and it stops when the customer accepts, declines or replies STOP.",
        "Oui, avec les deux forfaits. Une soumission sans réponse reçoit un texto après un jour et un autre après cinq, et la relance s’arrête quand le client accepte, refuse ou répond STOP.",
      ),
    },
  ],
  cta: {
    title: t("Hear it take a project call", "Écoutez-le prendre un appel de projet"),
    body: t(
      "Book a free demo. We'll go from a homeowner's idea to a request you can price, in French or English.",
      "Réservez une démo gratuite. On part de l’idée d’un client et on arrive à une demande prête à chiffrer, en français ou en anglais.",
    ),
  },
};

type TradeExtras = Pick<IndustryEntry, "page" | "menu" | "seo"> & { slug?: string };

/** By trade id. A trade that is missing here is only a section of Home services. */
export const TRADE_PAGES: Readonly<Record<string, TradeExtras>> = {
  plumbing: {
    page: PLUMBING,
    menu: {
      group: "field",
      order: 1,
      icon: "plumbing",
      line: t("Capture urgent service requests", "Captez les demandes urgentes"),
    },
    seo: {
      title: t("Plumbers: urgent calls answered while you work", "Plombiers : les appels urgents répondus pendant que vous travaillez"),
      description: t(
        "TradeCatch answers plumbing calls in French or English, asks whether water is still running, takes the address, flags urgent leaks and follows up on your quotes.",
        "TradeCatch répond aux appels de plomberie en français ou en anglais, demande si l’eau coule encore, prend l’adresse, signale les fuites urgentes et relance vos soumissions.",
      ),
    },
  },
  hvac: {
    page: HVAC,
    menu: {
      group: "field",
      order: 2,
      icon: "hvac",
      title: t("HVAC", "Chauffage et climatisation"),
      line: t("Book more service appointments", "Réservez plus de visites de service"),
    },
    seo: {
      title: t("HVAC: every call answered in peak season", "Chauffage et climatisation : chaque appel répondu en haute saison"),
      description: t(
        "TradeCatch answers heating and cooling calls in French or English, notes what the system is doing, flags homes without heat, and books service visits on Professional.",
        "TradeCatch répond aux appels de chauffage et de climatisation en français ou en anglais, note ce que fait le système, signale les pannes de chauffage et réserve les visites avec Professional.",
      ),
    },
  },
  electrical: {
    page: ELECTRICAL,
    menu: {
      group: "field",
      order: 3,
      icon: "electrical",
      line: t("Qualify incoming jobs", "Qualifiez les nouveaux travaux"),
    },
    seo: {
      title: t("Electricians: calls qualified while you're at the panel", "Électriciens : vos appels qualifiés pendant que vous êtes au panneau"),
      description: t(
        "TradeCatch answers electrical calls in French or English, finds out what the job is, takes the address, flags signs of danger and follows up on panel and charger quotes.",
        "TradeCatch répond aux appels d’électricité en français ou en anglais, précise les travaux, prend l’adresse, signale les dangers et relance vos soumissions de panneaux et de bornes.",
      ),
    },
  },
  exterior: {
    slug: "landscaping",
    page: LANDSCAPING,
    menu: {
      group: "field",
      order: 4,
      icon: "landscaping",
      title: t("Landscaping", "Aménagement paysager"),
      line: t("Manage seasonal inquiries", "Gérez les demandes saisonnières"),
    },
    seo: {
      title: t("Landscaping: seasonal calls answered while you're on site", "Aménagement paysager : les appels de saison répondus pendant le travail"),
      description: t(
        "TradeCatch answers landscaping calls in French or English, notes the yard, the work and the timing, lines up estimate visits and follows up on your quotes.",
        "TradeCatch répond aux appels d’aménagement paysager en français ou en anglais, note le terrain, les travaux et le moment, planifie les visites et relance vos soumissions.",
      ),
    },
  },
  "snow-removal": {
    page: SNOW_REMOVAL,
    menu: {
      group: "field",
      order: 5,
      icon: "snow",
      line: t("Convert inquiries into contracts", "Transformez les demandes en contrats"),
    },
    seo: {
      title: t("Snow removal: storm calls answered while you clear the route", "Déneigement : les appels de tempête répondus pendant la tournée"),
      description: t(
        "TradeCatch answers snow-removal calls in French or English, notes the address and the driveway, flags blocked access and follows up on your season quotes.",
        "TradeCatch répond aux appels de déneigement en français ou en anglais, note l’adresse et l’entrée, signale les accès bloqués et relance vos soumissions de saison.",
      ),
    },
  },
  construction: {
    page: CONSTRUCTION,
    menu: {
      group: "field",
      order: 6,
      icon: "construction",
      line: t("Capture project opportunities", "Captez les occasions de projets"),
    },
    seo: {
      title: t("Construction: project calls answered while you're on site", "Construction : les appels de projets répondus pendant le chantier"),
      description: t(
        "TradeCatch answers construction calls in French or English, notes the space, the size and the timing of each project, lines up visits and follows up on your quotes.",
        "TradeCatch répond aux appels de construction en français ou en anglais, note l’espace, la grandeur et l’échéancier de chaque projet, planifie les visites et relance vos soumissions.",
      ),
    },
  },
};
