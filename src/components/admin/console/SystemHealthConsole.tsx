"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { AreaState, SystemHealth, VerifiedService } from "@/product/admin-console/health";
import type { LatencySummary, PercentileEstimate } from "@/product/reliability/latency";
import type { PerformanceDiagnostics, RouteDiagnostic } from "@/product/reliability/performance";
import { PRIORITY_LEVEL, type Diagnosis } from "@/product/reliability/diagnosis";
import {
  DISPLAY_PRIORITIES,
  displayPriority,
  type AlertDelivery,
  type DisplayPriority,
  type FailedOperation,
  type Incident,
  type SystemError,
} from "@/product/reliability/types";
import { Link } from "@/i18n/navigation";
import { SkeletonTiles } from "@/components/ui/Skeleton";
import { adminFetch, queryString, useAdminAction, useAdminData, useAdminPermissions } from "./api";
import {
  Badge,
  BusinessSelect,
  ConfirmPanel,
  DataState,
  DataTable,
  Field,
  FilterBar,
  Notice,
  PageHeader,
  Tile,
  card,
  formatDateTime,
  inputClass,
  primaryButton,
  secondaryButton,
  useCommon,
  useErrorText,
  useLoadErrorText,
  useLocaleTag,
  type Column,
  type Tone,
} from "./ui";

const en = {
  title: "System health",
  intro:
    "Live readings from the platform: the website, API, voice receptionist, SMS, Stripe, database, calendar and automations, plus the incidents, errors, webhook failures and failed jobs TradeCatch has recorded. While this page is open it checks for changes every 15 seconds and reloads as soon as something changes.",
  liveOn: "Live: checking for changes every 15 seconds.",
  liveOff: "Live updates paused: the last change check failed. The page still reloads every 5 minutes.",
  levels: { P0: "P0", P1: "P1", P2: "P2", P3: "P3" } as Record<string, string>,
  scopes: { platform: "Platform-wide", business: "One business" } as Record<string, string>,
  scopeCounts: "{platform} platform-wide · {business} business-specific",
  verifications: {
    confirmed: "Confirmed failure",
    configuration: "Configuration problem",
    monitoring_defect: "Monitoring defect",
    unverified: "Unverified",
    legacy: "Legacy record",
  } as Record<string, string>,
  serviceVerifications: {
    verified: "Verified",
    failing: "Failing",
    check_failed: "Check could not run",
    misconfigured: "Misconfigured",
    unverified: "Unverified",
    unconfigured: "Not configured",
  } as Record<string, string>,
  deprecated: "Deprecated (removed)",
  rootCause: "Root cause",
  actionsTitle: "Recommended actions",
  nextStep: "Next step",
  selfHealing: "Closes on its own once the checks pass again.",
  needsChange: "Will not close on its own: someone has to make the change below.",
  twinStatus: { active: "still active", resolved: "resolved" } as Record<string, string>,
  migrationFromCheck: "<the id that --check reports missing>",
  rules: {
    check_runtime_error: {
      cause: "The check itself failed with a {kind} before any request reached the provider, so it says nothing about the provider. Until 2026-12-01 every Twilio and Stripe check failed this way: the Worker rejects the fetch option redirect: \"error\".",
      actions: [
        "Deploy the release that contains src/lib/no-redirect-fetch.ts.",
        "No provider change is needed; the incident closes after the checks pass for the quiet period.",
        "If it appears after that release, the check has a new defect: find the {kind} in the Worker logs.",
      ],
    },
    credentials_rejected: {
      cause: "The provider refused the stored credentials (HTTP {http}).",
      actions: ["Compare the key in the Worker secrets with the provider's live key.", "Rotate it if it was revoked, then wait for the next check."],
    },
    provider_server_error: {
      cause: "The provider answered with a server error (HTTP {http}), which usually means an outage on their side.",
      actions: ["Check the provider's status page.", "Nothing to change if they are down; the incident closes once checks pass."],
    },
    provider_timeout: {
      cause: "The provider did not answer within 4 seconds.",
      actions: ["Check the provider's status page.", "If it repeats while the provider is up, look for CPU-limit or network errors in the Worker logs."],
    },
    schema_missing: {
      cause: "The database answers, but a table or column this check reads is missing (SQLSTATE {sqlstate}). Production's schema is behind the code: migration {migration} was not applied. This is not an outage.",
      actions: [
        "Back up first: npm run db:backup.",
        "Compare: node scripts/schema-targeted.js --check (against production).",
        "Apply: node scripts/schema-targeted.js --apply {migration} --yes",
      ],
    },
    worker_cpu_limit: {
      cause: "Cloudflare stopped the Worker for exceeding its CPU limit (error 1102).",
      actions: ["Confirm the account is on Workers Paid (the Free plan allows 10 ms per request).", "Check Worker CPU time in the Cloudflare dashboard for the hours affected."],
    },
    website_unavailable: {
      cause: "Several availability checks in a row could not load the public site or API.",
      actions: ["Open the site and the API health address yourself.", "Check the latest deploy and Cloudflare's status; roll back if the failures started with a deploy."],
    },
    database_unavailable: {
      cause: "The database did not answer the monitor's SELECT 1.",
      actions: ["Check the Supabase project's status and connection limits.", "Check DATABASE_URL in the Worker secrets."],
    },
    receptionist_runtime: {
      cause: "Recorded when the receptionist runtime could not answer a call. Only a real call proves it works again, so this never closes on its own.",
      actions: ["Call the business number and speak French, then English.", "Read the LiveKit agent logs for that call.", "Mark it resolved once the call was answered and recorded."],
    },
    livekit_agent_unavailable: {
      cause: "The LiveKit voice agent did not answer handed-off calls in time, or hung up on them within seconds. The built-in receptionist answered those callers instead.",
      actions: ["Run lk agent status: the agent should have at least one running replica.", "In LiveKit Cloud, check Settings → Usage and limits: on the free plan the monthly inference allowance is a hard cap.", "Make a test call and read lk agent logs while it rings."],
    },
    job_failures: {
      cause: "A scheduled job failed or did not report in time.",
      actions: ["Open the reliability desk to see which job and its last error.", "Retry it there once the cause is fixed."],
    },
    legacy_duplicate: {
      cause: "A second copy of the {service} check, recorded by the monitor that predates incident grouping. Incident {twin} tracks the same check and is {twinStatus}.",
      actions: ["Nothing to do here: this closes automatically once {twin} recovers on its own. Work on {twin} instead."],
    },
    legacy_untracked: {
      cause: "Recorded by the monitor that predates incident grouping. It has no recovery rule, so it never closes on its own.",
      actions: ["Check the matching service in the Services list below.", "Mark it resolved once that service is verified."],
    },
    unverified_check: {
      cause: "Nothing failed, but no check has proved this service works.",
      actions: ["Perform a real operation (a call, an SMS, a payment) and confirm it in the provider's dashboard."],
    },
    unclassified: {
      cause: "No diagnosis rule matches this incident, so no cause is suggested.",
      actions: ["Read the errors behind it below, and the Worker logs for its request reference."],
    },
  } as Record<string, { cause: string; actions: string[] }>,
  overall: "Overall",
  overallStates: { healthy: "Healthy", degraded: "Degraded", unavailable: "Unavailable" } as Record<string, string>,
  checked: "Checked",
  database: "Database",
  apiRequests: "API requests",
  noTraffic: "No traffic recorded yet",
  serverErrors: "Server errors (5xx)",
  errorRate: "Server error rate",
  authFailures: "Sign-in and permission failures",
  authFailuresNote: "401 and 403 responses",
  rateLimited: "Rate-limited requests",
  rateLimitedNote: "429 responses",
  latency: "API response time (p95)",
  latencyNote: "between {low} and {high} ms · median ≈ {median} ms · {n} requests",
  latencyOpen: "over {low} ms · {n} requests",
  latencyFew: "only {n} requests: too few to rely on",
  perfTitle: "Performance by endpoint (last 24 hours)",
  perfIntro: "Real API requests only (the monitor's own checks are left out). Percentiles are estimates read from a histogram, shown with the range they certainly fall in; averages and slowest times are measured. Database time adds up a request's queries, so it can exceed the request itself.",
  perfEmpty: "No per-endpoint data yet. It appears once the performance migration (064) is applied and API traffic has been recorded.",
  perfRoute: "Endpoint",
  perfRequests: "Requests",
  perfP95: "p95 (estimate)",
  perfP99: "p99",
  perfAvg: "Average",
  perfMax: "Slowest",
  perfErrors: "5xx",
  perfSlow: "Over 1 s / over {threshold} ms",
  perfDb: "Database / request",
  perfDbLine: "{ms} ms · {q} queries · {c} new connections",
  perfExt: "Providers / request",
  perfExtLine: "{ms} ms · {calls} calls · {timeouts} timeouts",
  perfTimeouts: "Timeouts",
  perfTrend: "Slow API requests by hour",
  perfTrendLine: "{hour}: {n} requests, {slow} over 1 s, {over} over {threshold} ms, p95 {p95}",
  perfPages: "Page requests (24 h): {n}, p95 {p95}",
  perfApi: "API requests (24 h): {n}, p95 {p95}, average {avg}",
  notEnough: "not enough data",
  openErrors: "Open errors",
  webhooks: "Webhook failures",
  failedJobs: "Failed jobs",
  jobsLine: "{pending} pending · {failed} failed · {dead} gave up · {resolved} resolved",

  monitorNever:
    "The monitor has not run yet. Nothing below has been measured by it, so no area is shown as healthy.",
  monitorStale:
    "The monitor last ran {ago} ago. Until it runs again, areas are shown as not measured rather than healthy.",
  monitorRunning: "Monitor last ran {ago} ago.",

  areasTitle: "Areas",
  areasIntro:
    "Each area is judged only from what the monitor measured and from recorded incidents. “Not measured” means nobody has checked it recently; it is never shown as healthy by default.",
  areaNames: {
    website: "Website",
    api: "API",
    receptionist: "Voice receptionist",
    sms: "SMS",
    stripe: "Stripe billing",
    database: "Database",
    calendar: "Calendar",
    automations: "Automations",
  } as Record<string, string>,
  areaStates: { healthy: "Healthy", degraded: "Degraded", incident: "Incident", unknown: "Not measured" } as Record<string, string>,
  areaHealthy: "No active incidents.",
  areaDegraded: "A recent check found a problem.",
  incidentsOne: "1 active incident",
  incidentsMany: "{n} active incidents",
  warningsOne: "1 active warning",
  warningsMany: "{n} active warnings",
  areaReasons: {
    monitor_never: "The monitor has not run yet.",
    monitor_stale: "The monitor has not run recently.",
    no_address: "No public address is configured to check.",
    no_database: "No database is configured to check.",
    no_traffic: "No traffic has been recorded yet.",
    data_unreadable: "The data for this check could not be read.",
  } as Record<string, string>,
  checkedAt: "Checked {time}",

  alertsTitle: "Alert emails",
  alertsIntro:
    "Emails sent to administrators when an incident opens, escalates or recovers. A failed send is retried a limited number of times and is listed here with a short reason. Message contents are never shown.",
  alertsWaiting: "Waiting to send",
  alertsGaveUp: "Gave up",
  alertsSent: "Sent in 24 hours",
  alertsLastFailure: "Last failure {time}",
  alertsFailedNotice:
    "Some alert emails could not be delivered after repeated attempts. Check that an administrator email address and the email provider are configured.",
  alertsEmpty: "No failed alert emails.",
  alertKinds: {
    opened: "Opening alert",
    escalated: "Escalation",
    reminder: "Reminder",
    recovered: "Recovery notice",
    digest: "Summary alert",
  } as Record<string, string>,
  alertStatuses: { pending: "Waiting to retry", sent: "Sent", exhausted: "Gave up" } as Record<string, string>,
  alertErrors: {
    send_failed: "The email provider failed to send it",
    timeout: "The email provider did not answer in time",
    not_configured: "No administrator email or email provider is configured",
  } as Record<string, string>,
  nextAttempt: "Next attempt",
  showIncident: "Show incident",
  kind: "Kind",
  priority: "Priority",

  servicesTitle: "Services",
  servicesIntro: "Provider checks. “Unknown” means nothing has verified that service yet; it is never shown as healthy by default.",
  integrationsTitle: "Integrations",
  integrationsIntro: "Whether each integration's credentials are present. Only presence is shown, never the credentials.",
  configured: "Configured",
  notConfigured: "Not configured",
  notConnected: "Not connected",
  serviceNames: {
    api: "API", database: "Database", ai_receptionist: "Voice receptionist", twilio_voice: "Twilio voice",
    twilio_sms: "Twilio SMS", google_calendar: "Google Calendar", stripe: "Stripe", jobs: "Background jobs",
    notifications: "Notifications", website: "Website", calcom: "Calendar bookings", scheduling: "Scheduling",
  } as Record<string, string>,
  integrationNames: { twilio: "Twilio", bland: "Bland AI", stripe: "Stripe", resend: "Email (Resend)", cloudflare: "Cloudflare" } as Record<string, string>,
  healthStatus: { healthy: "Healthy", degraded: "Degraded", unavailable: "Unavailable", unknown: "Unknown" } as Record<string, string>,
  serviceState: {
    unconfigured: "Not configured", configured: "Configured", connected: "Connected",
    operational: "Operational", delivery_verified: "Delivery verified",
  } as Record<string, string>,
  required: "required",
  errorsTitle: "Recent errors",
  webhookTitle: "Webhook failures",
  jobsTitle: "Failed jobs",
  incidentsTitle: "Incidents",
  incidentsIntro:
    "Repeated identical failures are grouped into one incident with a count, most urgent first. Tick an incident once its cause is fixed to move it to the resolved history; if the problem comes back it opens again by itself. Open one to see its history, the alert emails sent for it and the errors behind it.",
  remaining: "Remaining",
  remainingNone: "Nothing left to fix.",
  filterPriority: "Show only {priority}",
  showAllPriorities: "Show all priorities",
  markResolvedFor: "Mark resolved: {title}",
  resolvingNow: "Resolving…",
  resolvedAnnounce: "Marked resolved: {title}",
  tickFailed: "That incident could not be marked resolved. Refresh and try again.",
  cannotTick: "Your role can view incidents but not resolve them, so the checkboxes are disabled.",
  occurrencesShort: "{n} occurrences",
  resolvedHistory: "Resolved history",
  resolvedHistoryIntro: "Resolved incidents are kept here, newest first. If one of these problems returns, it moves back to the active list.",
  resolvedHistoryEmpty: "No resolved incidents yet.",
  resolvedAt: "Resolved",
  reopenedShort: "Reopened {n}×",
  when: "When",
  service: "Service",
  operation: "Operation",
  code: "Error",
  severity: "Severity",
  status: "Status",
  business: "Business",
  request: "Request",
  attempts: "Attempts",
  lastError: "Last error",
  retryable: "Retryable",
  titleCol: "Incident",
  occurrences: "Occurrences",
  lastSeen: "Last seen",
  simulated: "Simulated",
  platformWide: "Platform-wide",
  errorsEmpty: "No errors match these filters.",
  webhookEmpty: "No webhook failures match these filters.",
  jobsEmpty: "No failed jobs match these filters.",
  incidentsEmpty: "No incidents match these filters.",
  yes: "Yes",
  no: "No",
  priorities: { critical: "Critical", high: "High", warning: "Warning", low: "Low" } as Record<string, string>,
  severities: { low: "Low", medium: "Medium", high: "High", critical: "Critical" } as Record<string, string>,
  statuses: {
    open: "Active", investigating: "Acknowledged", resolved: "Resolved",
    failed: "Failed", retrying: "Retrying", dead: "Gave up",
  } as Record<string, string>,
  statusFilter: "Status",
  anyStatus: "Any status",
  serviceFilter: "Service",
  anyService: "Any service",
  jobsLink: "Open the full reliability desk",
  loadError: "System health could not be loaded.",
  note: "Worker and API errors here are the failures this app recorded itself. Cloudflare's own analytics are not connected.",

  detailLoading: "Loading the incident…",
  detailLoadError: "The incident details could not be loaded.",
  firstSeen: "First seen",
  reopenedTimes: "Reopened",
  affected: "Businesses affected",
  acknowledgedBy: "Acknowledged by",
  resolvedBy: "Resolved by",
  clearedOnItsOwn: "Cleared on its own",
  diagRef: "Diagnostic reference",
  requestRef: "Request reference",
  category: "Category",
  history: "History",
  noHistory: "No history recorded.",
  incidentAlerts: "Alert emails for this incident",
  incidentAlertsEmpty: "No alert emails have been queued for this incident.",
  incidentErrors: "Recent errors behind it",
  incidentErrorsEmpty: "No recorded errors.",
  acknowledge: "Acknowledge",
  resolve: "Mark resolved",
  resolveTitle: "Mark this incident resolved?",
  resolveBody: "Use this once the cause is fixed. If the problem is still happening, the incident will open again by itself.",
  cannotChange: "Your role can view incidents but not acknowledge or resolve them.",
  changeFailed: "The incident could not be changed. It may already be resolved; refresh and try again.",
  eventKinds: {
    opened: "Opened",
    reopened: "Opened again",
    escalated: "Escalated",
    acknowledged: "Acknowledged",
    resolved: "Resolved",
    alert_suppressed: "Alert held back to avoid flooding",
    admin_notified: "Administrators emailed",
    admin_notification_failed: "Alert email failed, will retry",
    admin_notification_exhausted: "Alert email gave up",
    reminder: "Reminder",
    digest: "Included in a summary alert",
  } as Record<string, string>,
};
type Copy = typeof en;
const fr: Copy = {
  title: "Santé du système",
  intro:
    "Relevés en direct de la plateforme : site Web, API, réceptionniste vocale, SMS, Stripe, base de données, agenda et automatisations, ainsi que les incidents, erreurs, échecs de webhook et tâches en échec consignés par TradeCatch. Tant que cette page est ouverte, elle vérifie les changements toutes les 15 secondes et se recharge dès que quelque chose change.",
  liveOn: "En direct : vérification des changements toutes les 15 secondes.",
  liveOff: "Mises à jour en direct en pause : la dernière vérification a échoué. La page se recharge quand même toutes les 5 minutes.",
  levels: { P0: "P0", P1: "P1", P2: "P2", P3: "P3" },
  scopes: { platform: "Toute la plateforme", business: "Une entreprise" },
  scopeCounts: "{platform} touchant toute la plateforme · {business} propres à une entreprise",
  verifications: {
    confirmed: "Panne confirmée",
    configuration: "Problème de configuration",
    monitoring_defect: "Défaut de surveillance",
    unverified: "Non vérifié",
    legacy: "Ancien enregistrement",
  },
  serviceVerifications: {
    verified: "Vérifié",
    failing: "En échec",
    check_failed: "Vérification impossible",
    misconfigured: "Mal configuré",
    unverified: "Non vérifié",
    unconfigured: "Non configuré",
  },
  deprecated: "Abandonné (retiré)",
  rootCause: "Cause",
  actionsTitle: "Actions recommandées",
  nextStep: "Prochaine étape",
  selfHealing: "Se ferme de lui-même quand les vérifications réussissent de nouveau.",
  needsChange: "Ne se fermera pas seul : quelqu'un doit faire le changement ci-dessous.",
  twinStatus: { active: "encore actif", resolved: "résolu" },
  migrationFromCheck: "<l'identifiant que --check indique comme manquant>",
  rules: {
    check_runtime_error: {
      cause: "La vérification elle-même a échoué (« {kind} ») avant qu'une requête n'atteigne le fournisseur : elle ne dit donc rien du fournisseur. Jusqu'au 2026-12-01, toutes les vérifications Twilio et Stripe échouaient ainsi, car le Worker refuse l'option fetch redirect: \"error\".",
      actions: [
        "Déployer la version qui contient src/lib/no-redirect-fetch.ts.",
        "Aucun changement chez le fournisseur n'est nécessaire ; l'incident se ferme après la période de calme.",
        "S'il réapparaît après cette version, la vérification a un nouveau défaut : chercher « {kind} » dans les journaux du Worker.",
      ],
    },
    credentials_rejected: {
      cause: "Le fournisseur a refusé les identifiants enregistrés (HTTP {http}).",
      actions: ["Comparer la clé des secrets du Worker avec la clé active du fournisseur.", "La remplacer si elle a été révoquée, puis attendre la vérification suivante."],
    },
    provider_server_error: {
      cause: "Le fournisseur a répondu par une erreur serveur (HTTP {http}), ce qui signale en général une panne de son côté.",
      actions: ["Consulter la page d'état du fournisseur.", "Rien à changer s'il est en panne ; l'incident se ferme quand les vérifications réussissent."],
    },
    provider_timeout: {
      cause: "Le fournisseur n'a pas répondu en 4 secondes.",
      actions: ["Consulter la page d'état du fournisseur.", "Si cela se répète alors qu'il fonctionne, chercher des erreurs de limite CPU ou de réseau dans les journaux du Worker."],
    },
    schema_missing: {
      cause: "La base de données répond, mais une table ou une colonne lue par cette vérification manque (SQLSTATE {sqlstate}). Le schéma de production est en retard sur le code : la migration {migration} n'a pas été appliquée. Ce n'est pas une panne.",
      actions: [
        "Sauvegarder d'abord : npm run db:backup.",
        "Comparer : node scripts/schema-targeted.js --check (sur la production).",
        "Appliquer : node scripts/schema-targeted.js --apply {migration} --yes",
      ],
    },
    worker_cpu_limit: {
      cause: "Cloudflare a arrêté le Worker pour dépassement de sa limite CPU (erreur 1102).",
      actions: ["Confirmer que le compte est sur Workers Paid (le forfait gratuit permet 10 ms par requête).", "Vérifier le temps CPU du Worker dans le tableau de bord Cloudflare pour les heures touchées."],
    },
    website_unavailable: {
      cause: "Plusieurs vérifications de disponibilité de suite n'ont pas pu charger le site public ou l'API.",
      actions: ["Ouvrir soi-même le site et l'adresse de santé de l'API.", "Vérifier le dernier déploiement et l'état de Cloudflare ; revenir en arrière si les échecs ont commencé avec un déploiement."],
    },
    database_unavailable: {
      cause: "La base de données n'a pas répondu au SELECT 1 de la surveillance.",
      actions: ["Vérifier l'état du projet Supabase et ses limites de connexions.", "Vérifier DATABASE_URL dans les secrets du Worker."],
    },
    receptionist_runtime: {
      cause: "Consigné quand la réceptionniste n'a pas pu répondre à un appel. Seul un vrai appel prouve qu'elle fonctionne de nouveau : il ne se ferme donc jamais seul.",
      actions: ["Appeler le numéro de l'entreprise et parler français, puis anglais.", "Lire les journaux de l'agent LiveKit pour cet appel.", "Le marquer résolu une fois l'appel répondu et consigné."],
    },
    livekit_agent_unavailable: {
      cause: "L'agent vocal LiveKit n'a pas répondu à temps aux appels qui lui étaient passés, ou il a raccroché en quelques secondes. La réceptionniste intégrée a répondu à ces appelants à sa place.",
      actions: ["Lancer lk agent status : l'agent doit avoir au moins une instance en marche.", "Dans LiveKit Cloud, vérifier Settings → Usage and limits : sur le forfait gratuit, l'allocation mensuelle d'inférence est un plafond strict.", "Faire un appel d'essai et lire lk agent logs pendant qu'il sonne."],
    },
    job_failures: {
      cause: "Une tâche planifiée a échoué ou n'a pas rendu compte à temps.",
      actions: ["Ouvrir le poste de fiabilité pour voir quelle tâche et sa dernière erreur.", "La relancer depuis là une fois la cause corrigée."],
    },
    legacy_duplicate: {
      cause: "Une deuxième copie de la vérification {service}, consignée par l'ancienne surveillance, avant le regroupement des incidents. L'incident {twin} suit la même vérification et est {twinStatus}.",
      actions: ["Rien à faire ici : il se ferme automatiquement quand {twin} se rétablit de lui-même. Traiter plutôt {twin}."],
    },
    legacy_untracked: {
      cause: "Consigné par l'ancienne surveillance, avant le regroupement des incidents. Il n'a pas de règle de rétablissement et ne se ferme donc jamais seul.",
      actions: ["Vérifier le service correspondant dans la liste Services ci-dessous.", "Le marquer résolu une fois ce service vérifié."],
    },
    unverified_check: {
      cause: "Rien n'a échoué, mais aucune vérification n'a prouvé que ce service fonctionne.",
      actions: ["Faire une vraie opération (un appel, un SMS, un paiement) et la confirmer dans le tableau de bord du fournisseur."],
    },
    unclassified: {
      cause: "Aucune règle de diagnostic ne correspond à cet incident : aucune cause n'est donc proposée.",
      actions: ["Lire les erreurs ci-dessous et les journaux du Worker pour sa référence de requête."],
    },
  },
  overall: "Ensemble",
  overallStates: { healthy: "En bonne santé", degraded: "Dégradé", unavailable: "Indisponible" },
  checked: "Vérifié",
  database: "Base de données",
  apiRequests: "Requêtes API",
  noTraffic: "Aucun trafic consigné pour l’instant",
  serverErrors: "Erreurs serveur (5xx)",
  errorRate: "Taux d’erreurs serveur",
  authFailures: "Échecs de connexion et d’autorisation",
  authFailuresNote: "Réponses 401 et 403",
  rateLimited: "Requêtes limitées",
  rateLimitedNote: "Réponses 429",
  latency: "Temps de réponse (p95)",
  latencyNote: "entre {low} et {high} ms · médiane ≈ {median} ms · {n} requêtes",
  latencyOpen: "plus de {low} ms · {n} requêtes",
  latencyFew: "seulement {n} requêtes : trop peu pour s’y fier",
  perfTitle: "Performance par point d’accès (24 dernières heures)",
  perfIntro: "Requêtes API réelles seulement (les vérifications du moniteur sont exclues). Les centiles sont des estimations tirées d’un histogramme, affichées avec l’intervalle où ils se trouvent à coup sûr; les moyennes et les temps les plus lents sont mesurés. Le temps de base de données additionne les requêtes SQL d’une requête et peut donc dépasser sa durée.",
  perfEmpty: "Pas encore de données par point d’accès. Elles apparaissent une fois la migration de performance (064) appliquée et du trafic API enregistré.",
  perfRoute: "Point d’accès",
  perfRequests: "Requêtes",
  perfP95: "p95 (estimation)",
  perfP99: "p99",
  perfAvg: "Moyenne",
  perfMax: "La plus lente",
  perfErrors: "5xx",
  perfSlow: "Plus de 1 s / plus de {threshold} ms",
  perfDb: "Base de données / requête",
  perfDbLine: "{ms} ms · {q} requêtes SQL · {c} nouvelles connexions",
  perfExt: "Fournisseurs / requête",
  perfExtLine: "{ms} ms · {calls} appels · {timeouts} expirations",
  perfTimeouts: "Expirations",
  perfTrend: "Requêtes API lentes par heure",
  perfTrendLine: "{hour} : {n} requêtes, {slow} de plus de 1 s, {over} de plus de {threshold} ms, p95 {p95}",
  perfPages: "Requêtes de pages (24 h) : {n}, p95 {p95}",
  perfApi: "Requêtes API (24 h) : {n}, p95 {p95}, moyenne {avg}",
  notEnough: "données insuffisantes",
  openErrors: "Erreurs ouvertes",
  webhooks: "Échecs de webhook",
  failedJobs: "Tâches en échec",
  jobsLine: "{pending} en attente · {failed} échouées · {dead} abandonnées · {resolved} résolues",

  monitorNever:
    "La surveillance ne s’est pas encore exécutée. Rien ci-dessous n’a été mesuré par elle, donc aucun secteur n’est présenté comme sain.",
  monitorStale:
    "La surveillance s’est exécutée pour la dernière fois il y a {ago}. D’ici sa prochaine exécution, les secteurs sont présentés comme non mesurés plutôt que sains.",
  monitorRunning: "Dernière exécution de la surveillance il y a {ago}.",

  areasTitle: "Secteurs",
  areasIntro:
    "Chaque secteur est jugé uniquement d’après les mesures de la surveillance et les incidents consignés. « Non mesuré » signifie que personne ne l’a vérifié récemment; il n’est jamais présenté comme sain par défaut.",
  areaNames: {
    website: "Site Web",
    api: "API",
    receptionist: "Réceptionniste vocale",
    sms: "SMS",
    stripe: "Facturation Stripe",
    database: "Base de données",
    calendar: "Agenda",
    automations: "Automatisations",
  },
  areaStates: { healthy: "En bonne santé", degraded: "Dégradé", incident: "Incident", unknown: "Non mesuré" },
  areaHealthy: "Aucun incident actif.",
  areaDegraded: "Une vérification récente a relevé un problème.",
  incidentsOne: "1 incident actif",
  incidentsMany: "{n} incidents actifs",
  warningsOne: "1 avertissement actif",
  warningsMany: "{n} avertissements actifs",
  areaReasons: {
    monitor_never: "La surveillance ne s’est pas encore exécutée.",
    monitor_stale: "La surveillance ne s’est pas exécutée récemment.",
    no_address: "Aucune adresse publique n’est configurée pour la vérification.",
    no_database: "Aucune base de données n’est configurée pour la vérification.",
    no_traffic: "Aucun trafic n’a encore été consigné.",
    data_unreadable: "Les données de cette vérification n’ont pas pu être lues.",
  },
  checkedAt: "Vérifié {time}",

  alertsTitle: "Courriels d’alerte",
  alertsIntro:
    "Courriels envoyés aux administrateurs quand un incident s’ouvre, s’aggrave ou se rétablit. Un envoi échoué est retenté un nombre limité de fois et figure ici avec une courte raison. Le contenu des messages n’est jamais affiché.",
  alertsWaiting: "En attente d’envoi",
  alertsGaveUp: "Abandonnés",
  alertsSent: "Envoyés en 24 heures",
  alertsLastFailure: "Dernier échec {time}",
  alertsFailedNotice:
    "Certains courriels d’alerte n’ont pas pu être livrés après plusieurs tentatives. Vérifiez qu’une adresse courriel d’administrateur et le fournisseur de courriel sont configurés.",
  alertsEmpty: "Aucun courriel d’alerte en échec.",
  alertKinds: {
    opened: "Alerte d’ouverture",
    escalated: "Aggravation",
    reminder: "Rappel",
    recovered: "Avis de rétablissement",
    digest: "Alerte récapitulative",
  },
  alertStatuses: { pending: "En attente de nouvelle tentative", sent: "Envoyé", exhausted: "Abandonné" },
  alertErrors: {
    send_failed: "Le fournisseur de courriel n’a pas pu l’envoyer",
    timeout: "Le fournisseur de courriel n’a pas répondu à temps",
    not_configured: "Aucun courriel d’administrateur ni fournisseur de courriel n’est configuré",
  },
  nextAttempt: "Prochaine tentative",
  showIncident: "Afficher l’incident",
  kind: "Type",
  priority: "Priorité",

  servicesTitle: "Services",
  servicesIntro: "Vérifications des fournisseurs. « Inconnu » signifie que rien n’a encore vérifié ce service; il n’est jamais présenté comme sain par défaut.",
  integrationsTitle: "Intégrations",
  integrationsIntro: "Indique si les identifiants de chaque intégration sont présents. Seule leur présence est affichée, jamais les identifiants.",
  configured: "Configurée",
  notConfigured: "Non configurée",
  notConnected: "Non connectée",
  serviceNames: {
    api: "API", database: "Base de données", ai_receptionist: "Réceptionniste vocale", twilio_voice: "Voix Twilio",
    twilio_sms: "SMS Twilio", google_calendar: "Google Agenda", stripe: "Stripe", jobs: "Tâches en arrière-plan",
    notifications: "Notifications", website: "Site Web", calcom: "Réservations d’agenda", scheduling: "Planification",
  },
  integrationNames: { twilio: "Twilio", bland: "Bland AI", stripe: "Stripe", resend: "Courriel (Resend)", cloudflare: "Cloudflare" },
  healthStatus: { healthy: "En bonne santé", degraded: "Dégradé", unavailable: "Indisponible", unknown: "Inconnu" },
  serviceState: {
    unconfigured: "Non configuré", configured: "Configuré", connected: "Connecté",
    operational: "Opérationnel", delivery_verified: "Livraison vérifiée",
  },
  required: "requis",
  errorsTitle: "Erreurs récentes",
  webhookTitle: "Échecs de webhook",
  jobsTitle: "Tâches en échec",
  incidentsTitle: "Incidents",
  incidentsIntro:
    "Les échecs identiques et répétés sont regroupés en un seul incident avec un compteur, le plus urgent en premier. Cochez un incident une fois sa cause corrigée pour le déplacer dans l’historique des résolus; si le problème revient, il se rouvre de lui-même. Ouvrez-en un pour voir son historique, les courriels d’alerte envoyés et les erreurs en cause.",
  remaining: "Restants",
  remainingNone: "Plus rien à corriger.",
  filterPriority: "Afficher seulement : {priority}",
  showAllPriorities: "Afficher toutes les priorités",
  markResolvedFor: "Marquer comme résolu : {title}",
  resolvingNow: "Résolution…",
  resolvedAnnounce: "Marqué comme résolu : {title}",
  tickFailed: "Cet incident n’a pas pu être marqué comme résolu. Actualisez et réessayez.",
  cannotTick: "Votre rôle permet de consulter les incidents, mais pas de les résoudre; les cases sont donc désactivées.",
  occurrencesShort: "{n} occurrences",
  resolvedHistory: "Historique des résolus",
  resolvedHistoryIntro: "Les incidents résolus sont conservés ici, du plus récent au plus ancien. Si l’un de ces problèmes revient, il retourne dans la liste active.",
  resolvedHistoryEmpty: "Aucun incident résolu pour l’instant.",
  resolvedAt: "Résolu",
  reopenedShort: "Rouvert {n} fois",
  when: "Date",
  service: "Service",
  operation: "Opération",
  code: "Erreur",
  severity: "Gravité",
  status: "Statut",
  business: "Entreprise",
  request: "Requête",
  attempts: "Tentatives",
  lastError: "Dernière erreur",
  retryable: "Reprise possible",
  titleCol: "Incident",
  occurrences: "Occurrences",
  lastSeen: "Dernière occurrence",
  simulated: "Simulé",
  platformWide: "Toute la plateforme",
  errorsEmpty: "Aucune erreur ne correspond à ces filtres.",
  webhookEmpty: "Aucun échec de webhook ne correspond à ces filtres.",
  jobsEmpty: "Aucune tâche en échec ne correspond à ces filtres.",
  incidentsEmpty: "Aucun incident ne correspond à ces filtres.",
  yes: "Oui",
  no: "Non",
  priorities: { critical: "Critique", high: "Élevée", warning: "Avertissement", low: "Faible" },
  severities: { low: "Faible", medium: "Moyenne", high: "Élevée", critical: "Critique" },
  statuses: {
    open: "Actif", investigating: "Pris en compte", resolved: "Résolu",
    failed: "Échoué", retrying: "Nouvelle tentative", dead: "Abandonné",
  },
  statusFilter: "Statut",
  anyStatus: "Tout statut",
  serviceFilter: "Service",
  anyService: "Tout service",
  jobsLink: "Ouvrir le bureau de fiabilité complet",
  loadError: "La santé du système n’a pas pu être chargée.",
  note: "Les erreurs Worker et API affichées ici sont les échecs que l’application a elle-même consignés. Les analyses propres à Cloudflare ne sont pas connectées.",

  detailLoading: "Chargement de l’incident…",
  detailLoadError: "Les détails de l’incident n’ont pas pu être chargés.",
  firstSeen: "Première occurrence",
  reopenedTimes: "Rouvert",
  affected: "Entreprises touchées",
  acknowledgedBy: "Pris en compte par",
  resolvedBy: "Résolu par",
  clearedOnItsOwn: "Rétabli de lui-même",
  diagRef: "Référence de diagnostic",
  requestRef: "Référence de requête",
  category: "Catégorie",
  history: "Historique",
  noHistory: "Aucun historique consigné.",
  incidentAlerts: "Courriels d’alerte de cet incident",
  incidentAlertsEmpty: "Aucun courriel d’alerte n’a été mis en file pour cet incident.",
  incidentErrors: "Erreurs récentes en cause",
  incidentErrorsEmpty: "Aucune erreur consignée.",
  acknowledge: "Prendre en compte",
  resolve: "Marquer comme résolu",
  resolveTitle: "Marquer cet incident comme résolu?",
  resolveBody: "À utiliser une fois la cause corrigée. Si le problème persiste, l’incident se rouvrira de lui-même.",
  cannotChange: "Votre rôle permet de consulter les incidents, mais pas de les prendre en compte ni de les résoudre.",
  changeFailed: "L’incident n’a pas pu être modifié. Il est peut-être déjà résolu; actualisez et réessayez.",
  eventKinds: {
    opened: "Ouvert",
    reopened: "Rouvert",
    escalated: "Aggravé",
    acknowledged: "Pris en compte",
    resolved: "Résolu",
    alert_suppressed: "Alerte retenue pour éviter l’inondation",
    admin_notified: "Administrateurs avisés par courriel",
    admin_notification_failed: "Courriel d’alerte échoué, nouvelle tentative prévue",
    admin_notification_exhausted: "Courriel d’alerte abandonné",
    reminder: "Rappel",
    digest: "Inclus dans une alerte récapitulative",
  },
};

const PRIORITY_TONE: Record<string, Tone> = { critical: "bad", high: "warn", warning: "neutral", low: "neutral" };
const SEVERITY_TONE: Record<string, Tone> = { low: "neutral", medium: "warn", high: "bad", critical: "bad" };
const STATUS_TONE: Record<string, Tone> = {
  open: "bad", investigating: "warn", resolved: "good", failed: "bad", retrying: "warn", dead: "bad",
};
const HEALTH_TONE: Record<string, Tone> = { healthy: "good", degraded: "warn", unavailable: "bad", unknown: "neutral" };
const AREA_TONE: Record<AreaState, Tone> = { healthy: "good", degraded: "warn", incident: "bad", unknown: "neutral" };
const DELIVERY_TONE: Record<string, Tone> = { pending: "warn", sent: "good", exhausted: "bad" };
const VERIFICATION_TONE: Record<string, Tone> = {
  confirmed: "bad", configuration: "warn", monitoring_defect: "info", unverified: "neutral", legacy: "neutral",
};
const SERVICE_VERIFICATION_TONE: Record<string, Tone> = {
  verified: "good", failing: "bad", check_failed: "info", misconfigured: "warn", unverified: "neutral", unconfigured: "neutral",
};
/** How often the console asks whether anything changed, and how often it reloads anyway. */
const REVISION_POLL_MS = 15_000;
const FULL_REFRESH_MS = 5 * 60_000;

/** "P1 · High": the level first, so it reads the same in both languages. */
const levelLabel = (t: Copy, priority: DisplayPriority) =>
  `${t.levels[PRIORITY_LEVEL[priority]]} · ${t.priorities[priority] ?? priority}`;

/** The diagnosis rule's copy, with its parameters filled in. */
function diagnosisText(t: Copy, diagnosis: Diagnosis): { cause: string; actions: string[] } {
  const copy = t.rules[diagnosis.rule] ?? t.rules.unclassified;
  const params: Record<string, string> = {
    ...diagnosis.params,
    service: t.serviceNames[diagnosis.params.service] ?? diagnosis.params.service ?? "",
    twinStatus: t.twinStatus[diagnosis.params.twinStatus] ?? diagnosis.params.twinStatus ?? "",
    migration: diagnosis.params.migration ?? t.migrationFromCheck,
  };
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (_, key: string) => params[key] ?? "");
  return { cause: fill(copy.cause), actions: copy.actions.map(fill) };
}

function DiagnosisBadges({ t, diagnosis }: { t: Copy; diagnosis: Diagnosis }) {
  return (
    <>
      <Badge tone={diagnosis.scope === "business" ? "info" : "neutral"}>{t.scopes[diagnosis.scope]}</Badge>
      <Badge tone={VERIFICATION_TONE[diagnosis.verification] ?? "neutral"}>{t.verifications[diagnosis.verification]}</Badge>
    </>
  );
}

function DiagnosisPanel({ t, diagnosis }: { t: Copy; diagnosis: Diagnosis }) {
  const text = diagnosisText(t, diagnosis);
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-navy/10 bg-white px-4 py-3" data-testid="incident-diagnosis" data-rule={diagnosis.rule}>
      <h3 className="text-sm font-semibold text-navy">{t.rootCause}</h3>
      <p className="break-words text-sm text-navy/80">{text.cause}</p>
      <h3 className="text-sm font-semibold text-navy">{t.actionsTitle}</h3>
      <ol className="list-decimal pl-5 text-sm text-navy/80">
        {text.actions.map((action) => (
          <li key={action} className="break-words">{action}</li>
        ))}
      </ol>
      <p className="text-xs text-navy/70">{diagnosis.selfHealing ? t.selfHealing : t.needsChange}</p>
    </div>
  );
}

const SERVICES = [
  "website", "api", "database", "ai_receptionist", "twilio_voice", "twilio_sms", "google_calendar", "stripe", "jobs", "notifications",
];

type Response = SystemHealth & { ok: true };
type IncidentEvent = { kind: string; detail?: string; actor?: string; at: string };
type DetailResponse = {
  diagnosis?: Diagnosis;
  ok: true;
  incident: Incident;
  events: IncidentEvent[];
  deliveries: AlertDelivery[];
  errors: SystemError[];
};

/** Critical, High, Warning or Low, from the priority KAN-28 records, or the older severity. */
const priorityOf = displayPriority;

/** The incident an alert email linked to, if the address names a well-formed one. */
function linkedIncident(): string | null {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("incident");
  return value && /^[A-Za-z0-9_-]{1,120}$/.test(value) ? value : null;
}

function ago(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function BusinessCell({ organizationId, t }: { organizationId?: string; t: Copy }) {
  return organizationId ? (
    <Link href={{ pathname: "/admin/businesses/[id]", params: { id: organizationId } }} className="underline">
      {organizationId}
    </Link>
  ) : (
    <span className="text-navy/70">{t.platformWide}</span>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-navy/70">{label}</dt>
      <dd className="break-words text-sm text-navy">{children}</dd>
    </div>
  );
}

function eventDetail(t: Copy, event: IncidentEvent): string | null {
  if (!event.detail) return null;
  if (event.kind === "escalated") {
    const [from, to] = event.detail.split(" to ");
    return from && to ? `${t.priorities[from] ?? from} → ${t.priorities[to] ?? to}` : null;
  }
  if (event.kind === "admin_notified") return t.alertKinds[event.detail] ?? null;
  if (event.kind === "admin_notification_failed" || event.kind === "admin_notification_exhausted")
    return t.alertErrors[event.detail] ?? event.detail;
  return null;
}

function IncidentDetail({
  id,
  t,
  locale,
  canManage,
  permissionKnown,
  errorColumns,
  deliveryColumns,
  onClose,
  onChanged,
}: {
  id: string;
  t: Copy;
  locale: "en" | "fr";
  canManage: boolean;
  permissionKnown: boolean;
  errorColumns: Column<SystemError>[];
  deliveryColumns: Column<AlertDelivery>[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const common = useCommon();
  const errorText = useErrorText();
  const loadError = useLoadErrorText();
  const action = useAdminAction();
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [confirming, setConfirming] = useState(false);
  const detail = useAdminData<DetailResponse>(`/api/admin/incidents/${encodeURIComponent(id)}`);
  const loaded = Boolean(detail.data);

  // Move keyboard and screen-reader focus to the details once they have loaded.
  useEffect(() => {
    if (loaded) heading.current?.focus();
  }, [loaded]);

  const when = (iso: string) => formatDateTime(iso, locale);

  async function change(kind: "acknowledge" | "resolve") {
    const result = await action.run(() =>
      adminFetch(`/api/admin/incidents/${encodeURIComponent(id)}/${kind}`, { method: "POST", body: {} }),
    );
    if (result) {
      setConfirming(false);
      detail.refresh();
      onChanged();
    }
  }

  const incident = detail.data?.incident;
  const priority: DisplayPriority = incident ? priorityOf(incident) : "warning";

  return (
    <section className={`${card} flex flex-col gap-4 border-navy/30`} aria-labelledby={headingId}>
      {!incident ? (
        detail.error ? (
          <div className="flex flex-col gap-2">
            <Notice tone="bad">{loadError(detail.error, t.detailLoadError)}</Notice>
            <div className="flex gap-2">
              <button type="button" className={secondaryButton} onClick={detail.refresh}>{common.retry}</button>
              <button type="button" className={secondaryButton} onClick={onClose}>{common.close}</button>
            </div>
          </div>
        ) : (
          <p id={headingId} role="status" className="text-sm text-navy/70">{t.detailLoading}</p>
        )
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id={headingId} ref={heading} tabIndex={-1} className="break-words font-semibold text-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-navy/60">
                {incident.title}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge tone={PRIORITY_TONE[priority]}>{levelLabel(t, priority)}</Badge>
                <Badge tone={STATUS_TONE[incident.status] ?? "neutral"}>{t.statuses[incident.status] ?? incident.status}</Badge>
                {detail.data?.diagnosis ? <DiagnosisBadges t={t} diagnosis={detail.data.diagnosis} /> : null}
                {incident.simulated ? <Badge tone="info">{t.simulated}</Badge> : null}
              </div>
              {incident.summary ? <p className="mt-2 break-words text-sm text-navy/80">{incident.summary}</p> : null}
            </div>
            <button type="button" className={secondaryButton} onClick={onClose}>{common.close}</button>
          </div>

          {detail.data?.diagnosis ? <DiagnosisPanel t={t} diagnosis={detail.data.diagnosis} /> : null}

          <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            <Fact label={t.service}>{t.serviceNames[incident.service] ?? incident.service}</Fact>
            {incident.category ? <Fact label={t.category}><code className="break-all text-xs">{incident.category}</code></Fact> : null}
            <Fact label={t.occurrences}>{incident.occurrenceCount ?? 1}</Fact>
            <Fact label={t.firstSeen}>{when(incident.firstSeenAt ?? incident.createdAt)}</Fact>
            <Fact label={t.lastSeen}>{when(incident.lastSeenAt ?? incident.createdAt)}</Fact>
            {incident.reopenCount ? <Fact label={t.reopenedTimes}>{incident.reopenCount}</Fact> : null}
            <Fact label={t.business}><BusinessCell organizationId={incident.organizationId} t={t} /></Fact>
            {incident.affectedBusinesses ? <Fact label={t.affected}>{incident.affectedBusinesses}</Fact> : null}
            {incident.acknowledgedAt ? (
              <Fact label={t.acknowledgedBy}>
                {incident.acknowledgedBy ?? "—"} · {when(incident.acknowledgedAt)}
              </Fact>
            ) : null}
            {incident.resolvedAt ? (
              <Fact label={t.resolvedBy}>
                {incident.resolvedBy === "auto" ? t.clearedOnItsOwn : (incident.resolvedBy ?? "—")} · {when(incident.resolvedAt)}
              </Fact>
            ) : null}
            <Fact label={t.diagRef}><code className="break-all text-xs">{incident.id}</code></Fact>
            {incident.correlationId && incident.correlationId !== incident.id ? (
              <Fact label={t.requestRef}><code className="break-all text-xs">{incident.correlationId}</code></Fact>
            ) : null}
          </dl>

          {incident.status !== "resolved" ? (
            <div className="flex flex-col gap-2">
              {permissionKnown && !canManage ? <Notice tone="neutral">{t.cannotChange}</Notice> : null}
              {action.error ? <Notice tone="bad">{errorText(action.error, { default: t.changeFailed })}</Notice> : null}
              {confirming ? (
                <ConfirmPanel
                  title={t.resolveTitle}
                  description={t.resolveBody}
                  confirmLabel={t.resolve}
                  busy={action.pending}
                  onConfirm={() => void change("resolve")}
                  onCancel={() => { setConfirming(false); action.reset(); }}
                />
              ) : (
                <div className="flex flex-wrap gap-2">
                  {incident.status === "open" ? (
                    <button type="button" className={primaryButton} disabled={!canManage || action.pending} onClick={() => void change("acknowledge")}>
                      {action.pending ? common.working : t.acknowledge}
                    </button>
                  ) : null}
                  <button type="button" className={secondaryButton} disabled={!canManage || action.pending} onClick={() => setConfirming(true)}>
                    {t.resolve}
                  </button>
                </div>
              )}
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-navy">{t.history}</h3>
            {detail.data && detail.data.events.length > 0 ? (
              <ol className="flex flex-col divide-y divide-navy/10 text-sm">
                {detail.data.events.map((event, index) => {
                  const extra = eventDetail(t, event);
                  return (
                    <li key={`${event.at}-${event.kind}-${index}`} className="flex flex-col gap-0.5 py-1.5 sm:flex-row sm:items-baseline sm:gap-3">
                      <span className="text-xs text-navy/70 sm:w-44 sm:shrink-0">{when(event.at)}</span>
                      <span className="min-w-0 break-words text-navy">
                        {t.eventKinds[event.kind] ?? event.kind}
                        {extra ? <span className="text-navy/70"> · {extra}</span> : null}
                        {event.actor ? <span className="text-navy/70"> · {event.actor}</span> : null}
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-sm text-navy/70">{t.noHistory}</p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-navy">{t.incidentAlerts}</h3>
            {detail.data && detail.data.deliveries.length > 0 ? (
              <DataTable columns={deliveryColumns} rows={detail.data.deliveries} rowKey={(row) => row.id} caption={t.incidentAlerts} />
            ) : (
              <p className="text-sm text-navy/70">{t.incidentAlertsEmpty}</p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-navy">{t.incidentErrors}</h3>
            {detail.data && detail.data.errors.length > 0 ? (
              <DataTable columns={errorColumns} rows={detail.data.errors} rowKey={(row) => row.id} caption={t.incidentErrors} />
            ) : (
              <p className="text-sm text-navy/70">{t.incidentErrorsEmpty}</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function IncidentRow({
  incident,
  t,
  when,
  selected,
  resolved,
  disabled,
  pending,
  onToggle,
  onSelect,
}: {
  incident: Incident & { diagnosis?: Diagnosis };
  t: Copy;
  when: (iso: string) => string;
  selected: boolean;
  resolved: boolean;
  disabled: boolean;
  pending: boolean;
  onToggle: () => void;
  onSelect: () => void;
}) {
  const priority = priorityOf(incident);
  const count = incident.occurrenceCount ?? 1;
  const resolvedBy =
    incident.resolvedBy === "auto" ? ` · ${t.clearedOnItsOwn}` : incident.resolvedBy ? ` · ${incident.resolvedBy}` : "";
  return (
    <li
      data-incident={incident.id}
      data-priority={priority}
      data-resolved={resolved ? "true" : "false"}
      className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2"
    >
      {resolved ? (
        <span className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      ) : (
        <input
          type="checkbox"
          checked={pending}
          disabled={disabled}
          aria-label={t.markResolvedFor.replace("{title}", incident.title)}
          onChange={onToggle}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-navy disabled:cursor-not-allowed disabled:opacity-50"
        />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <button
            type="button"
            aria-expanded={selected}
            onClick={onSelect}
            className="break-words text-left text-sm font-semibold text-navy underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/60"
          >
            {incident.title}
          </button>
          <Badge tone={PRIORITY_TONE[priority]}>{levelLabel(t, priority)}</Badge>
          {!resolved ? <Badge tone={STATUS_TONE[incident.status] ?? "neutral"}>{t.statuses[incident.status] ?? incident.status}</Badge> : null}
          {incident.diagnosis ? <DiagnosisBadges t={t} diagnosis={incident.diagnosis} /> : null}
          {count > 1 ? <Badge tone="neutral">{t.occurrencesShort.replace("{n}", String(count))}</Badge> : null}
          {incident.reopenCount ? <Badge tone="warn">{t.reopenedShort.replace("{n}", String(incident.reopenCount))}</Badge> : null}
          {incident.simulated ? <Badge tone="info">{t.simulated}</Badge> : null}
          {pending ? <span role="status" className="text-xs text-navy/70">{t.resolvingNow}</span> : null}
        </div>
        <p className="mt-0.5 break-words text-xs text-navy/70">
          {t.serviceNames[incident.service] ?? incident.service}
          {" · "}
          {resolved && incident.resolvedAt
            ? `${t.resolvedAt} ${when(incident.resolvedAt)}${resolvedBy}`
            : `${t.lastSeen} ${when(incident.lastSeenAt ?? incident.createdAt)}`}
        </p>
        {!resolved && incident.diagnosis ? (
          <p className="mt-0.5 break-words text-xs text-navy/80" data-testid="incident-next-step">
            <span className="font-semibold">{t.nextStep}:</span> {diagnosisText(t, incident.diagnosis).actions[0]}
          </p>
        ) : null}
      </div>
    </li>
  );
}

export function SystemHealthConsole() {
  const locale = useLocaleTag();
  const t: Copy = locale === "fr" ? fr : en;
  const common = useCommon();
  const loadError = useLoadErrorText();
  const { can, known } = useAdminPermissions();

  const [businessId, setBusinessId] = useState("");
  const [status, setStatus] = useState("");
  const [service, setService] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  // The link in an alert email is /admin/system-health?incident=<id>; open that incident.
  // It only affects what renders once the data has loaded, so the server and the first
  // client render agree.
  const [selected, setSelected] = useState<string | null>(linkedIncident);
  const [priorityFilter, setPriorityFilter] = useState<DisplayPriority | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [tickError, setTickError] = useState(false);

  const url = `/api/admin/health${queryString({ businessId, status, service, from, to })}`;
  const { data, error, loading, refresh, updatedAt } = useAdminData<Response>(url, { autoRefreshMs: FULL_REFRESH_MS });
  // Live updates: a cheap revision check every 15 s (no provider calls); the
  // full view, which runs the provider checks, reloads only when it moved.
  const [live, setLive] = useState(true);
  useEffect(() => {
    let last: string | null = null;
    let stopped = false;
    const timer = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const answer = await adminFetch<{ revision: string }>("/api/admin/health/revision");
        if (stopped) return;
        setLive(true);
        if (last !== null && answer.revision !== last) refresh();
        last = answer.revision;
      } catch {
        if (!stopped) setLive(false);
      }
    }, REVISION_POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [refresh]);
  const filtered = Boolean(businessId || status || service || from || to);

  const when = (iso: string) => formatDateTime(iso, locale);
  const orgCell = (organizationId?: string) => <BusinessCell organizationId={organizationId} t={t} />;
  const plural = (count: number, one: string, many: string) => (count === 1 ? one : many.replace("{n}", String(count)));
  const canResolve = known && can("admin.manage");

  /** Ticking an incident resolves it on the server, so it stays resolved after a refresh. */
  async function resolveIncident(incident: Incident) {
    if (resolvingId) return;
    setResolvingId(incident.id);
    setTickError(false);
    try {
      await adminFetch(`/api/admin/incidents/${encodeURIComponent(incident.id)}/resolve`, { method: "POST", body: {} });
      setAnnouncement(t.resolvedAnnounce.replace("{title}", incident.title));
      if (selected === incident.id) setSelected(null);
      refresh();
    } catch {
      setTickError(true);
    } finally {
      setResolvingId(null);
    }
  }

  const errorColumns: Column<SystemError>[] = [
    { id: "when", header: t.when, primary: true, cell: (row) => when(row.createdAt) },
    { id: "service", header: t.service, cell: (row) => t.serviceNames[row.service] ?? row.service },
    { id: "operation", header: t.operation, cell: (row) => <code className="break-all text-xs">{row.operation}</code> },
    { id: "code", header: t.code, cell: (row) => <code className="break-all text-xs">{row.errorCode}</code> },
    { id: "severity", header: t.severity, cell: (row) => <Badge tone={SEVERITY_TONE[row.severity] ?? "neutral"}>{t.severities[row.severity] ?? row.severity}</Badge> },
    { id: "status", header: t.status, cell: (row) => <Badge tone={STATUS_TONE[row.status] ?? "neutral"}>{t.statuses[row.status] ?? row.status}</Badge> },
    { id: "business", header: t.business, cell: (row) => orgCell(row.organizationId) },
    {
      id: "detail",
      header: t.lastError,
      cell: (row) => (
        <>
          {row.detail ? <span className="block break-words">{row.detail}</span> : <span className="text-navy/70">—</span>}
          <span className="mt-1 block break-all text-xs text-navy/70">{t.request}: {row.requestId}</span>
          {row.simulated ? <Badge tone="info">{t.simulated}</Badge> : null}
        </>
      ),
    },
  ];

  const jobColumns: Column<FailedOperation>[] = [
    { id: "when", header: t.when, primary: true, cell: (row) => when(row.createdAt) },
    { id: "service", header: t.service, cell: (row) => t.serviceNames[row.service] ?? row.service },
    { id: "operation", header: t.operation, cell: (row) => <code className="break-all text-xs">{row.operation}</code> },
    { id: "status", header: t.status, cell: (row) => <Badge tone={STATUS_TONE[row.status] ?? "neutral"}>{t.statuses[row.status] ?? row.status}</Badge> },
    { id: "attempts", header: t.attempts, cell: (row) => row.attempts },
    { id: "retryable", header: t.retryable, cell: (row) => (row.retryable ? t.yes : t.no) },
    { id: "business", header: t.business, cell: (row) => orgCell(row.organizationId) },
    { id: "last", header: t.lastError, cell: (row) => <span className="break-words">{row.lastError ?? "—"}</span> },
  ];

  const deliveryColumnsFor = (withIncident: boolean): Column<AlertDelivery>[] => [
    { id: "when", header: t.when, primary: true, cell: (row) => when(row.createdAt) },
    { id: "kind", header: t.kind, cell: (row) => t.alertKinds[row.kind] ?? row.kind },
    { id: "priority", header: t.priority, cell: (row) => <Badge tone={PRIORITY_TONE[row.priority]}>{t.priorities[row.priority] ?? row.priority}</Badge> },
    { id: "status", header: t.status, cell: (row) => <Badge tone={DELIVERY_TONE[row.status] ?? "neutral"}>{t.alertStatuses[row.status] ?? row.status}</Badge> },
    { id: "attempts", header: t.attempts, cell: (row) => row.attempts },
    {
      id: "error",
      header: t.lastError,
      cell: (row) => (
        <>
          <span className="break-words">{row.lastError ? (t.alertErrors[row.lastError] ?? row.lastError) : "—"}</span>
          {row.status === "pending" ? <span className="mt-1 block text-xs text-navy/70">{t.nextAttempt}: {when(row.nextAttemptAt)}</span> : null}
        </>
      ),
    },
    ...(withIncident
      ? [{
          id: "incident",
          header: t.titleCol,
          cell: (row: AlertDelivery) =>
            row.incidentId ? (
              <button type="button" className="font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/60" onClick={() => setSelected(row.incidentId)}>
                {t.showIncident}
              </button>
            ) : (
              <span className="text-navy/70">—</span>
            ),
        }]
      : []),
  ];

  const section = (id: string, title: string, children: ReactNode) => (
    <section className={`${card} flex flex-col gap-3`} aria-labelledby={id}>
      <h2 id={id} className="font-semibold text-navy">{title}</h2>
      {children}
    </section>
  );

  const serviceRow = (row: VerifiedService) => (
    <li key={row.service} className="flex flex-col gap-1 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-medium text-navy">
          {t.serviceNames[row.service] ?? row.service}
          {row.required ? <span className="ml-2 text-xs font-normal text-navy/70">({t.required})</span> : null}
        </p>
        {row.detail ? <p className="break-words text-xs text-navy/70">{row.detail}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {row.state ? <span className="text-xs text-navy/70">{t.serviceState[row.state] ?? row.state}</span> : null}
        <Badge tone={HEALTH_TONE[row.status] ?? "neutral"}>{t.healthStatus[row.status] ?? row.status}</Badge>
        {row.verification ? (
          <Badge tone={SERVICE_VERIFICATION_TONE[row.verification] ?? "neutral"}>{t.serviceVerifications[row.verification]}</Badge>
        ) : null}
        <span className="text-xs text-navy/70">{when(row.checkedAt)}</span>
      </div>
    </li>
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t.title} intro={t.intro} onRefresh={refresh} loading={loading} updatedAt={updatedAt} />

      <FilterBar>
        <BusinessSelect id="hf-business" label={t.business} value={businessId} onChange={setBusinessId} />
        <Field label={t.statusFilter} htmlFor="hf-status">
          <select id="hf-status" value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
            <option value="">{t.anyStatus}</option>
            {["open", "investigating", "resolved"].map((value) => (
              <option key={value} value={value}>{t.statuses[value]}</option>
            ))}
          </select>
        </Field>
        <Field label={t.serviceFilter} htmlFor="hf-service">
          <select id="hf-service" value={service} onChange={(e) => setService(e.target.value)} className={inputClass}>
            <option value="">{t.anyService}</option>
            {SERVICES.map((value) => (
              <option key={value} value={value}>{t.serviceNames[value]}</option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={common.from} htmlFor="hf-from">
            <input id="hf-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
          </Field>
          <Field label={common.to} htmlFor="hf-to">
            <input id="hf-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
          </Field>
        </div>
        {filtered ? (
          <div className="sm:col-span-2 lg:col-span-4">
            <button type="button" className={secondaryButton} onClick={() => { setBusinessId(""); setStatus(""); setService(""); setFrom(""); setTo(""); }}>
              {common.clearFilters}
            </button>
          </div>
        ) : null}
      </FilterBar>

      <DataState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        onRetry={refresh}
        errorText={loadError(error, t.loadError)}
        skeleton={<SkeletonTiles count={4} />}
      >
        {data ? (
          <>
            {data.monitor.state === "never" ? <Notice tone="warn">{t.monitorNever}</Notice> : null}
            {data.monitor.state === "stale" ? (
              <Notice tone="bad">{t.monitorStale.replace("{ago}", ago(data.monitor.ageMs ?? 0))}</Notice>
            ) : null}
            {data.monitor.state === "running" ? (
              <p className="text-xs text-navy/70">{t.monitorRunning.replace("{ago}", ago(data.monitor.ageMs ?? 0))}</p>
            ) : null}
            <p className="text-xs text-navy/70" data-testid="live-status" data-live={live ? "on" : "off"}>{live ? t.liveOn : t.liveOff}</p>

            {section("areas-title", t.areasTitle, (
              <>
                <p className="text-sm text-navy/70">{t.areasIntro}</p>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {data.areas.map((area) => (
                    <li key={area.key} data-area={area.key} data-state={area.state} className="flex flex-col gap-2 rounded-xl border border-navy/10 bg-white px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium text-navy">{t.areaNames[area.key] ?? area.key}</p>
                        <Badge tone={AREA_TONE[area.state]}>{t.areaStates[area.state]}</Badge>
                      </div>
                      <p className="break-words text-xs text-navy/70">
                        {area.state === "unknown"
                          ? (area.reason ? t.areaReasons[area.reason] : null)
                          : area.activeIncidents > 0
                            ? area.highest === "warning"
                              ? plural(area.activeIncidents, t.warningsOne, t.warningsMany)
                              : plural(area.activeIncidents, t.incidentsOne, t.incidentsMany)
                            : area.state === "degraded"
                              ? t.areaDegraded
                              : t.areaHealthy}
                      </p>
                      {area.checkedAt ? <p className="text-xs text-navy/70">{t.checkedAt.replace("{time}", when(area.checkedAt))}</p> : null}
                    </li>
                  ))}
                </ul>
              </>
            ))}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Tile
                label={t.overall}
                value={t.overallStates[data.overall] ?? data.overall}
                tone={data.overall === "healthy" ? "good" : data.overall === "degraded" ? "warn" : "bad"}
                note={`${t.checked} ${when(data.generatedAt)}`}
              />
              <Tile
                label={t.database}
                value={t.healthStatus[data.database.status] ?? data.database.status}
                tone={data.database.status === "healthy" ? "good" : data.database.status === "unknown" ? "neutral" : "bad"}
                note={data.database.detail ?? (t.serviceState[data.database.state] ?? data.database.state)}
              />
              <Tile label={t.apiRequests} value={data.api.trafficAvailable ? data.api.requests : "—"} note={data.api.trafficAvailable ? undefined : t.noTraffic} />
              <Tile
                label={t.serverErrors}
                value={data.api.trafficAvailable ? data.api.serverErrors : "—"}
                tone={data.api.serverErrors > 0 ? "warn" : "neutral"}
                note={data.api.trafficAvailable ? `${t.errorRate}: ${(data.api.errorRate * 100).toFixed(1)}%` : t.noTraffic}
              />
              <Tile
                label={t.latency}
                value={data.api.trafficAvailable && data.api.latency.p95 ? `≈ ${data.api.latency.p95.estimateMs} ms` : "—"}
                note={latencyTileNote(data.api.latency, t, data.api.trafficAvailable)}
              />
              <Tile label={t.authFailures} value={data.api.trafficAvailable ? data.api.authErrors : "—"} note={t.authFailuresNote} />
              <Tile label={t.rateLimited} value={data.api.trafficAvailable ? data.api.rateLimited : "—"} note={t.rateLimitedNote} />
              <Tile label={t.openErrors} value={data.totals.openErrors} tone={data.totals.openErrors > 0 ? "warn" : "neutral"} />
              <Tile label={t.webhooks} value={data.totals.webhookFailures} tone={data.totals.webhookFailures > 0 ? "bad" : "neutral"} />
              <Tile
                label={t.failedJobs}
                value={data.totals.failedOperations}
                tone={data.totals.failedOperations > 0 ? "bad" : "neutral"}
                note={t.jobsLine
                  .replace("{pending}", String(data.jobs.pending))
                  .replace("{failed}", String(data.jobs.failed))
                  .replace("{dead}", String(data.jobs.dead))
                  .replace("{resolved}", String(data.jobs.resolved))}
              />
            </div>
            <p className="text-xs text-navy/70">
              {t.note}{" "}
              <Link href="/admin/monitoring" className="font-semibold underline">{t.jobsLink}</Link>
            </p>

            {section("alerts-title", t.alertsTitle, (
              <>
                <p className="text-sm text-navy/70">{t.alertsIntro}</p>
                {data.alerts.summary.exhausted > 0 ? <Notice tone="bad">{t.alertsFailedNotice}</Notice> : null}
                <div className="grid gap-3 sm:grid-cols-3">
                  <Tile label={t.alertsWaiting} value={data.alerts.summary.pending} tone={data.alerts.summary.pending > 0 ? "warn" : "neutral"} />
                  <Tile label={t.alertsGaveUp} value={data.alerts.summary.exhausted} tone={data.alerts.summary.exhausted > 0 ? "bad" : "neutral"} />
                  <Tile
                    label={t.alertsSent}
                    value={data.alerts.summary.sentLast24h}
                    note={data.alerts.summary.lastFailureAt ? t.alertsLastFailure.replace("{time}", when(data.alerts.summary.lastFailureAt)) : undefined}
                  />
                </div>
                {data.alerts.failed.length === 0
                  ? <p className="text-sm text-navy/70">{t.alertsEmpty}</p>
                  : <DataTable columns={deliveryColumnsFor(true)} rows={data.alerts.failed} rowKey={(row) => row.id} caption={t.alertsTitle} />}
              </>
            ))}

            {section("incidents-title", t.incidentsTitle, (
              <>
                <p className="text-sm text-navy/70">{t.incidentsIntro}</p>
                <div role="group" aria-label={t.remaining} className="flex flex-wrap items-center gap-2" data-testid="incident-counts">
                  <span className="text-xs font-semibold text-navy/70">{t.remaining}</span>
                  {DISPLAY_PRIORITIES.map((p) => {
                    const pressed = priorityFilter === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        data-priority={p}
                        aria-pressed={pressed}
                        aria-label={`${levelLabel(t, p)}: ${data.incidentCounts[p]}. ${t.filterPriority.replace("{priority}", levelLabel(t, p))}`}
                        onClick={() => setPriorityFilter(pressed ? null : p)}
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/60 ${
                          pressed ? "border-navy bg-navy text-white" : "border-navy/20 bg-white text-navy"
                        }`}
                      >
                        <span>{levelLabel(t, p)}</span>
                        <span>{data.incidentCounts[p]}</span>
                      </button>
                    );
                  })}
                  {priorityFilter ? (
                    <button type="button" className="text-xs font-semibold text-navy underline" onClick={() => setPriorityFilter(null)}>
                      {t.showAllPriorities}
                    </button>
                  ) : null}
                </div>
                {data.incidentScopes ? (
                  <p className="text-xs text-navy/70" data-testid="incident-scopes">
                    {t.scopeCounts
                      .replace("{platform}", String(data.incidentScopes.platform))
                      .replace("{business}", String(data.incidentScopes.business))}
                  </p>
                ) : null}
                {known && !canResolve ? <Notice tone="neutral">{t.cannotTick}</Notice> : null}
                {tickError ? <Notice tone="bad">{t.tickFailed}</Notice> : null}
                <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
                {(() => {
                  const active = data.incidents.filter((i) => !priorityFilter || priorityOf(i) === priorityFilter);
                  if (active.length === 0)
                    return (
                      <p className="text-sm text-navy/70">
                        {data.incidents.length === 0 && !filtered ? t.remainingNone : t.incidentsEmpty}
                      </p>
                    );
                  return (
                    <ul aria-label={t.incidentsTitle} className="divide-y divide-navy/10">
                      {active.map((incident) => (
                        <IncidentRow
                          key={incident.id}
                          incident={incident}
                          t={t}
                          when={when}
                          selected={selected === incident.id}
                          resolved={false}
                          disabled={!canResolve || resolvingId !== null}
                          pending={resolvingId === incident.id}
                          onToggle={() => void resolveIncident(incident)}
                          onSelect={() => setSelected(selected === incident.id ? null : incident.id)}
                        />
                      ))}
                    </ul>
                  );
                })()}

                <details className="rounded-xl border border-navy/10 bg-white px-4 py-2" data-testid="resolved-history">
                  <summary className="cursor-pointer text-sm font-semibold text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/60">
                    {t.resolvedHistory} ({data.incidentCounts.resolved})
                  </summary>
                  <p className="mt-2 text-xs text-navy/70">{t.resolvedHistoryIntro}</p>
                  {data.resolvedIncidents.length === 0 ? (
                    <p className="mt-2 text-sm text-navy/70">{t.resolvedHistoryEmpty}</p>
                  ) : (
                    <ul aria-label={t.resolvedHistory} className="mt-1 divide-y divide-navy/10">
                      {data.resolvedIncidents.map((incident) => (
                        <IncidentRow
                          key={incident.id}
                          incident={incident}
                          t={t}
                          when={when}
                          selected={selected === incident.id}
                          resolved
                          disabled
                          pending={false}
                          onToggle={() => undefined}
                          onSelect={() => setSelected(selected === incident.id ? null : incident.id)}
                        />
                      ))}
                    </ul>
                  )}
                </details>
              </>
            ))}

            {selected ? (
              <IncidentDetail
                key={selected}
                id={selected}
                t={t}
                locale={locale}
                canManage={known && can("admin.manage")}
                permissionKnown={known}
                errorColumns={errorColumns}
                deliveryColumns={deliveryColumnsFor(false)}
                onClose={() => setSelected(null)}
                onChanged={refresh}
              />
            ) : null}

            {section("services-title", t.servicesTitle, (
              <>
                <p className="text-sm text-navy/70">{t.servicesIntro}</p>
                <ul className="divide-y divide-navy/10">{data.services.map(serviceRow)}</ul>
              </>
            ))}

            {section("integrations-title", t.integrationsTitle, (
              <>
                <p className="text-sm text-navy/70">{t.integrationsIntro}</p>
                <ul className="divide-y divide-navy/10">
                  {data.integrations.map((integration) => (
                    <li key={integration.key} className="flex flex-col gap-1 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="font-medium text-navy">{t.integrationNames[integration.key] ?? integration.key}</p>
                        <p className="break-words text-xs text-navy/70">{integration.detail}</p>
                      </div>
                      {integration.deprecated ? (
                        <Badge tone="neutral">{t.deprecated}</Badge>
                      ) : integration.key === "cloudflare" ? (
                        <Badge tone="neutral">{t.notConnected}</Badge>
                      ) : (
                        <Badge tone={integration.configured ? "good" : "warn"}>{integration.configured ? t.configured : t.notConfigured}</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            ))}

            {section("errors-title", t.errorsTitle, data.errors.length === 0
              ? <p className="text-sm text-navy/70">{t.errorsEmpty}</p>
              : <DataTable columns={errorColumns} rows={data.errors} rowKey={(row) => row.id} caption={t.errorsTitle} />)}

            {section("webhooks-title", t.webhookTitle, data.webhookFailures.length === 0
              ? <p className="text-sm text-navy/70">{t.webhookEmpty}</p>
              : <DataTable columns={errorColumns} rows={data.webhookFailures} rowKey={(row) => row.id} caption={t.webhookTitle} />)}

            {section("jobs-title", t.jobsTitle, data.failedOperations.length === 0
              ? <p className="text-sm text-navy/70">{t.jobsEmpty}</p>
              : <DataTable columns={jobColumns} rows={data.failedOperations} rowKey={(row) => row.id} caption={t.jobsTitle} />)}

            {section("performance-title", t.perfTitle, (
              <PerformanceSection performance={data.performance} t={t} when={when} />
            ))}
          </>
        ) : null}
      </DataState>
    </div>
  );
}

function fill(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.split(`{${key}}`).join(String(value)), template);
}

/** A percentile as text that never overstates it: "≈ 4,450 ms (4,000–4,600)", "> 30,000 ms". */
function percentileText(estimate: PercentileEstimate | null, t: Copy): string {
  if (!estimate) return t.notEnough;
  if (estimate.upperMs === null) return `> ${estimate.lowerMs} ms`;
  if (estimate.lowerMs === 0) return `≤ ${estimate.upperMs} ms`;
  return `≈ ${estimate.estimateMs} ms (${estimate.lowerMs}–${estimate.upperMs})`;
}

function latencyTileNote(latency: LatencySummary, t: Copy, available: boolean): string {
  if (!available || !latency.p95) return t.noTraffic;
  if (!latency.reliable) return fill(t.latencyFew, { n: latency.samples });
  const p95 = latency.p95;
  if (p95.upperMs === null) return fill(t.latencyOpen, { low: p95.lowerMs, n: latency.samples });
  return fill(t.latencyNote, {
    low: p95.lowerMs,
    high: p95.upperMs,
    median: latency.p50?.estimateMs ?? 0,
    n: latency.samples,
  });
}

function PerformanceSection({
  performance,
  t,
  when,
}: {
  performance: PerformanceDiagnostics;
  t: Copy;
  when: (iso: string) => string;
}) {
  const threshold = performance.thresholdMs;
  const columns: Column<RouteDiagnostic>[] = [
    { id: "route", header: t.perfRoute, primary: true, cell: (row) => <code className="break-all text-xs">{row.route}</code> },
    { id: "requests", header: t.perfRequests, cell: (row) => row.requests },
    { id: "p95", header: t.perfP95, cell: (row) => percentileText(row.latency.p95, t) },
    { id: "p99", header: t.perfP99, cell: (row) => percentileText(row.latency.p99, t) },
    { id: "avg", header: t.perfAvg, cell: (row) => (row.latency.avgMs === null ? "—" : `${row.latency.avgMs} ms`) },
    { id: "max", header: t.perfMax, cell: (row) => (row.latency.maxMs === null ? "—" : `${row.latency.maxMs} ms`) },
    { id: "errors", header: t.perfErrors, cell: (row) => `${(row.errorRate * 100).toFixed(1)}%` },
    {
      id: "slow",
      header: fill(t.perfSlow, { threshold }),
      cell: (row) => (
        <Badge tone={row.overThreshold > 0 ? "bad" : row.slowRequests > 0 ? "warn" : "neutral"}>
          {row.slowRequests} / {row.overThreshold}
        </Badge>
      ),
    },
    {
      id: "db",
      header: t.perfDb,
      cell: (row) => fill(t.perfDbLine, { ms: row.db.avgMs, q: row.db.avgQueries, c: row.db.avgConnects }),
    },
    {
      id: "ext",
      header: t.perfExt,
      cell: (row) => fill(t.perfExtLine, { ms: row.external.avgMs, calls: row.external.calls, timeouts: row.external.timeouts }),
    },
    { id: "timeouts", header: t.perfTimeouts, cell: (row) => row.timeouts },
  ];
  const busyHours = performance.trend.filter((point) => point.slowRequests > 0).slice(-12);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-navy/70">{t.perfIntro}</p>
      <ul className="flex flex-col gap-1 text-sm text-navy">
        <li>
          {fill(t.perfApi, {
            n: performance.api.samples,
            p95: percentileText(performance.api.p95, t),
            avg: performance.api.avgMs === null ? "—" : `${performance.api.avgMs} ms`,
          })}
        </li>
        <li>{fill(t.perfPages, { n: performance.pages.samples, p95: percentileText(performance.pages.p95, t) })}</li>
      </ul>
      {performance.routesAvailable ? (
        <DataTable columns={columns} rows={performance.routes} rowKey={(row) => row.route} caption={t.perfTitle} />
      ) : (
        <p className="text-sm text-navy/70">{t.perfEmpty}</p>
      )}
      {busyHours.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-navy">{t.perfTrend}</h3>
          <ul className="flex flex-col gap-1 text-xs text-navy/80">
            {busyHours.map((point) => (
              <li key={point.hour}>
                {fill(t.perfTrendLine, {
                  hour: when(point.hour),
                  n: point.requests,
                  slow: point.slowRequests,
                  over: point.overThreshold,
                  threshold,
                  p95: percentileText(point.p95, t),
                })}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
