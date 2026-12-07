import { defineConfig } from "@playwright/test";
import path from "node:path";
export default defineConfig({
  testDir: "./tests/auth-browser",
  timeout: 60000,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:3002", headless: true },
  webServer: [
    {
      command: "node --import tsx tests/fixtures/auth-server.ts",
      url: "http://127.0.0.1:54329/health",
      timeout: 30000,
    },
    {
      command: "node --import tsx scripts/dev.ts",
      url: "http://127.0.0.1:3002",
      timeout: 120000,
      env: {
        PORT: "3002",
        AUTH_MODE: "supabase",
        APP_ORIGIN: "http://127.0.0.1:3002",
        SUPABASE_URL: "http://127.0.0.1:54329",
        SUPABASE_PUBLISHABLE_KEY: "fixture-publishable-key",
        RANKFACTORY_DATA: path.resolve("data/auth-browser"),
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  ],
});
