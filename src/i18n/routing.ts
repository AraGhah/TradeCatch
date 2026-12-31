import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en", "fr"],
  defaultLocale: "en",
  localePrefix: "as-needed",
  pathnames: {
    "/": "/",
    "/services": { en: "/services", fr: "/services" },
    "/how-it-works": { en: "/how-it-works", fr: "/fonctionnement" },
    "/industries": { en: "/industries", fr: "/industries" },
    // One slug per industry, the same in both locales (src/content/industries).
    "/industries/[slug]": { en: "/industries/[slug]", fr: "/industries/[slug]" },
    "/receptionist": { en: "/receptionist", fr: "/receptionniste" },
    "/pricing": { en: "/pricing", fr: "/tarifs" },
    "/roi-calculator": { en: "/roi-calculator", fr: "/calculateur-rentabilite" },
    "/referral": { en: "/referral", fr: "/parrainage" },
    "/website-request": { en: "/website-request", fr: "/demande-site-web" },
    "/about": { en: "/about", fr: "/a-propos" },
    "/book-audit": { en: "/book-audit", fr: "/reserver-audit" },
    "/faq": { en: "/faq", fr: "/faq" },
    "/help": { en: "/help", fr: "/aide" },
    "/help/[id]": { en: "/help/[id]", fr: "/aide/[id]" },
    "/privacy-policy": {
      en: "/privacy-policy",
      fr: "/politique-de-confidentialite",
    },
    "/terms-of-service": {
      en: "/terms-of-service",
      fr: "/conditions-utilisation",
    },
    "/cookie-policy": { en: "/cookie-policy", fr: "/politique-de-cookies" },
    "/acceptable-use-policy": {
      en: "/acceptable-use-policy",
      fr: "/politique-utilisation-acceptable",
    },
    "/accessibility-statement": {
      en: "/accessibility-statement",
      fr: "/declaration-accessibilite",
    },
    "/emergency-service-disclaimer": {
      en: "/emergency-service-disclaimer",
      fr: "/avis-services-urgence",
    },
    "/one-pager": {
      en: "/one-pager",
      fr: "/fiche-resume",
    },
    "/demo-video": {
      en: "/demo-video",
      fr: "/demo-video",
    },
    "/billing": { en: "/billing", fr: "/facturation" },
    "/login": {
      en: "/login",
      fr: "/connexion",
    },
    "/forgot-password": {
      en: "/forgot-password",
      fr: "/mot-de-passe-oublie",
    },
    "/set-password": {
      en: "/set-password",
      fr: "/definir-mot-de-passe",
    },
    "/account-recovery": {
      en: "/account-recovery",
      fr: "/recuperation-de-compte",
    },
    "/admin": {
      en: "/admin",
      fr: "/admin",
    },
    "/admin/sales": { en: "/admin/sales", fr: "/admin/sales" },
    "/admin/account-recovery": {
      en: "/admin/account-recovery",
      fr: "/admin/account-recovery",
    },
    "/admin/installations": {
      en: "/admin/installations",
      fr: "/admin/installations",
    },
    "/admin/monitoring": {
      en: "/admin/monitoring",
      fr: "/admin/monitoring",
    },
    "/admin/qa": {
      en: "/admin/qa",
      fr: "/admin/qa",
    },
    "/admin/launch": {
      en: "/admin/launch",
      fr: "/admin/launch",
    },
    "/admin/pilots": {
      en: "/admin/pilots",
      fr: "/admin/pilots",
    },
    "/admin/support": {
      en: "/admin/support",
      fr: "/admin/support",
    },
    "/admin/businesses": {
      en: "/admin/businesses",
      fr: "/admin/businesses",
    },
    "/admin/businesses/[id]": {
      en: "/admin/businesses/[id]",
      fr: "/admin/businesses/[id]",
    },
    "/admin/referrals": {
      en: "/admin/referrals",
      fr: "/admin/referrals",
    },
    "/admin/billing": {
      en: "/admin/billing",
      fr: "/admin/billing",
    },
    "/admin/subscriptions": {
      en: "/admin/subscriptions",
      fr: "/admin/subscriptions",
    },
    "/admin/payments": { en: "/admin/payments", fr: "/admin/payments" },
    "/admin/website-requests": {
      en: "/admin/website-requests",
      fr: "/admin/website-requests",
    },
    "/admin/system-health": {
      en: "/admin/system-health",
      fr: "/admin/system-health",
    },
    "/admin/audit-logs": {
      en: "/admin/audit-logs",
      fr: "/admin/audit-logs",
    },
    "/admin/analytics": {
      en: "/admin/analytics",
      fr: "/admin/analytics",
    },
    "/admin/monitoring/api": {
      en: "/admin/monitoring/api",
      fr: "/admin/monitoring/api",
    },
    "/admin/monitoring/errors": {
      en: "/admin/monitoring/errors",
      fr: "/admin/monitoring/errors",
    },
    "/admin/monitoring/jobs": {
      en: "/admin/monitoring/jobs",
      fr: "/admin/monitoring/jobs",
    },
    "/admin/monitoring/receptionist": {
      en: "/admin/monitoring/receptionist",
      fr: "/admin/monitoring/receptionist",
    },
    "/admin/monitoring/database": {
      en: "/admin/monitoring/database",
      fr: "/admin/monitoring/database",
    },
    "/admin/monitoring/deployments": {
      en: "/admin/monitoring/deployments",
      fr: "/admin/monitoring/deployments",
    },
    "/admin/monitoring/costs": {
      en: "/admin/monitoring/costs",
      fr: "/admin/monitoring/costs",
    },
    "/app": {
      en: "/app",
      fr: "/app",
    },
    "/app/referrals": {
      en: "/app/referrals",
      fr: "/app/parrainage",
    },
    "/app/conversations": {
      en: "/app/conversations",
      fr: "/app/conversations",
    },
    "/app/analytics": {
      en: "/app/analytics",
      fr: "/app/analytique",
    },
    "/app/test-center": {
      en: "/app/test-center",
      fr: "/app/centre-de-test",
    },
    "/app/leads": {
      en: "/app/leads",
      fr: "/app/leads",
    },
    "/app/leads/[id]": {
      en: "/app/leads/[id]",
      fr: "/app/leads/[id]",
    },
    "/app/website-leads": {
      en: "/app/website-leads",
      fr: "/app/leads-web",
    },
    "/app/quotes": {
      en: "/app/quotes",
      fr: "/app/soumissions",
    },
    "/app/bookings": {
      en: "/app/bookings",
      fr: "/app/rendez-vous",
    },
    "/app/bookings/availability": {
      en: "/app/bookings/availability",
      fr: "/app/rendez-vous/disponibilite",
    },
    "/app/bookings/services": {
      en: "/app/bookings/services",
      fr: "/app/rendez-vous/services",
    },
    "/app/pipeline": {
      en: "/app/pipeline",
      fr: "/app/pipeline",
    },
    "/app/reviews": {
      en: "/app/reviews",
      fr: "/app/avis",
    },
    "/app/availability": {
      en: "/app/availability",
      fr: "/app/disponibilite",
    },
    "/app/calls": {
      en: "/app/calls",
      fr: "/app/appels",
    },
    "/app/calls/settings": {
      en: "/app/calls/settings",
      fr: "/app/appels/parametres",
    },
    "/app/test-center/live-phone": {
      en: "/app/test-center/live-phone",
      fr: "/app/centre-de-test/telephone-live",
    },
    "/app/receptionist": {
      en: "/app/receptionist",
      fr: "/app/receptionniste",
    },
    "/app/receptionist/voice": {
      en: "/app/receptionist/voice",
      fr: "/app/receptionniste/voix",
    },
    "/app/website-services": {
      en: "/app/website-services",
      fr: "/app/services-site-web",
    },
    "/app/receptionist/fallback": {
      en: "/app/receptionist/fallback",
      fr: "/app/receptionniste/repli",
    },
    "/app/receptionist/privacy": {
      en: "/app/receptionist/privacy",
      fr: "/app/receptionniste/confidentialite",
    },
    "/app/email": {
      en: "/app/email",
      fr: "/app/courriels",
    },
    "/app/mail": {
      en: "/app/mail",
      fr: "/app/courrier",
    },
    "/app/mail/[id]": {
      en: "/app/mail/[id]",
      fr: "/app/courrier/[id]",
    },
    "/app/timeline": {
      en: "/app/timeline",
      fr: "/app/chronologie",
    },
    "/app/onboarding": {
      en: "/app/onboarding",
      fr: "/app/demarrage",
    },
    "/app/inbox": {
      en: "/app/inbox",
      fr: "/app/boite-reception",
    },
    "/app/settings": {
      en: "/app/settings",
      fr: "/app/parametres",
    },
    "/app/settings/calendar": {
      en: "/app/settings/calendar",
      fr: "/app/parametres/calendrier",
    },
    "/app/settings/notifications": {
      en: "/app/settings/notifications",
      fr: "/app/parametres/notifications",
    },
    "/app/settings/security": {
      en: "/app/settings/security",
      fr: "/app/parametres/securite",
    },
    "/app/settings/account": {
      en: "/app/settings/account",
      fr: "/app/parametres/compte",
    },
    "/app/settings/team": {
      en: "/app/settings/team",
      fr: "/app/parametres/equipe",
    },
    "/app/settings/sms-receptionist": {
      en: "/app/settings/sms-receptionist",
      fr: "/app/parametres/receptionniste-sms",
    },
    "/app/support": {
      en: "/app/support",
      fr: "/app/soutien",
    },
    "/app/support/[ticketId]": {
      en: "/app/support/[ticketId]",
      fr: "/app/soutien/[ticketId]",
    },
    "/app/support/diagnostics": {
      en: "/app/support/diagnostics",
      fr: "/app/soutien/diagnostic",
    },
    "/app/help": {
      en: "/app/help",
      fr: "/app/aide",
    },
    "/app/help/[id]": {
      en: "/app/help/[id]",
      fr: "/app/aide/[id]",
    },
    "/app/feedback": {
      en: "/app/feedback",
      fr: "/app/commentaires",
    },
    "/app/automations": {
      en: "/app/automations",
      fr: "/app/automatisations",
    },
    "/app/notifications": {
      en: "/app/notifications",
      fr: "/app/alertes",
    },
    "/app/notifications/escalation": {
      en: "/app/notifications/escalation",
      fr: "/app/alertes/escalade",
    },
    "/app/automations/missed-call": {
      en: "/app/automations/missed-call",
      fr: "/app/automatisations/appel-manque",
    },
    "/app/automations/quotes": {
      en: "/app/automations/quotes",
      fr: "/app/automatisations/soumissions",
    },
    "/app/automations/templates": {
      en: "/app/automations/templates",
      fr: "/app/automatisations/modeles",
    },
    "/app/automations/history": {
      en: "/app/automations/history",
      fr: "/app/automatisations/historique",
    },
  },
});

export type AppPathnames = keyof typeof routing.pathnames;
