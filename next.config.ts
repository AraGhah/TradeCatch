import os from "os";
import path from "path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { loginConfirmationHeaders } from "./src/product/saas/auth/login-confirmation";
import {
  PASSWORD_LINK_PAGE_PATHS,
  passwordLinkPageHeaders,
} from "./src/product/saas/auth/password-link-headers";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const isDev = process.env.NODE_ENV === "development";

// Single document CSP for OpenNext Cloudflare. Do not use per-request nonces
// in middleware: asset/HTML nonce mismatch + 'strict-dynamic' blocks all JS.
// 'unsafe-inline' covers bootstrap + GA init inline scripts (no nonce path).
// Production script-src must NOT include 'unsafe-eval'.
const apiFallbackCsp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://challenges.cloudflare.com${isDev ? " 'unsafe-eval'" : ""}`,
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://www.google-analytics.com",
  "font-src 'self'",
  "media-src 'self' blob:",
  "connect-src 'self' https://www.google-analytics.com https://analytics.google.com https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com https://cal.com https://calendly.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  // On http://localhost this directive rewrites fetch() to https and the
  // browser throws TypeError: Failed to fetch. Production keeps it.
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: apiFallbackCsp },
  // HSTS on localhost sticks in the browser and forces https after one visit.
  ...(isDev
    ? []
    : [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]),
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    // The receptionist demo listens through the visitor's microphone, so
    // this origin may ask for it. No embedded frame may, and nothing else.
    value:
      "camera=(), microphone=(self), geolocation=(), browsing-topics=(), interest-cohort=()",
  },
];

// The dev server serves its scripts only to hostnames it knows. Without this, a
// phone opening http://<this computer's Wi-Fi address>:<port> gets the page but
// none of its JavaScript, so no button responds. Only this computer's own
// addresses are allowed, read at startup. Production ignores the setting.
const ownNetworkAddresses = isDev
  ? Object.values(os.networkInterfaces()).flatMap((addresses) =>
      (addresses ?? [])
        .filter(({ family, internal }) => family === "IPv4" && !internal)
        .map(({ address }) => address),
    )
  : [];

const nextConfig: NextConfig = {
  allowedDevOrigins: ownNetworkAddresses,
  // Purely a local-dev quality-of-life setting: hides the floating dev-tools
  // indicator badge. It never rendered in production (confirmed via a clean,
  // extension-free browser against the actual build output) — this only
  // stops it from being mistaken for a shipped UI element during development.
  devIndicators: false,
  turbopack: {
    root: path.join(__dirname),
  },
  // pg loads pg-cloudflare only under Cloudflare Workers; NFT traces the
  // default empty.js export, so esbuild then fails on workerd's dist/index.js.
  // See https://github.com/opennextjs/opennextjs-cloudflare/issues/1214
  outputFileTracingIncludes: {
    "/**": [
      "./node_modules/pg-cloudflare/dist/**",
      "./node_modules/pg-cloudflare/esm/**",
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        // OpenNext applies configured headers after Route Handler headers.
        // Keep the token-bearing document private at both layers.
        source: "/api/auth/callback",
        headers: Object.entries(loginConfirmationHeaders).map(
          ([key, value]) => ({ key, value }),
        ),
      },
      // The emailed password link opens this page. Listed after the catch-all
      // above, because the last matching rule wins for a repeated header key.
      ...PASSWORD_LINK_PAGE_PATHS.map((source) => ({
        source,
        headers: Object.entries(passwordLinkPageHeaders).map(
          ([key, value]) => ({ key, value }),
        ),
      })),
    ];
  },
  // The receptionist page used to live under a different path. Keep old links,
  // bookmarks and search results working.
  async redirects() {
    return [
      {
        source: "/ai-receptionist",
        destination: "/receptionist",
        permanent: true,
      },
      {
        source: "/fr/receptionniste-ia",
        destination: "/fr/receptionniste",
        permanent: true,
      },
    ];
  },
};

export default withNextIntl(nextConfig);

// Local Cloudflare bindings. Production builds must not start workerd here:
// it would keep `.open-next/assets` open and the deploy cannot replace that folder.
if (process.argv.includes("dev")) {
  import("@opennextjs/cloudflare").then((mod) =>
    mod.initOpenNextCloudflareForDev({
      configPath: path.join(__dirname, "wrangler.dev.jsonc"),
    }),
  );
}
