import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  testMatch: /roi-calculator\.spec\.ts/,
  workers: 2,
  webServer: {
    ...(Array.isArray(base.webServer) ? base.webServer[0] : base.webServer!),
    env: {
      ...(Array.isArray(base.webServer) ? base.webServer[0] : base.webServer)?.env,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
    },
  },
});
