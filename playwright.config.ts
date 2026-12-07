import { defineConfig } from "@playwright/test";
import path from "node:path";
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 120000,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:3000", headless: true },
  webServer: {
    command: "node --import tsx scripts/dev.ts",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      RANKFACTORY_DATA: path.resolve("data/browser-tests"),
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
