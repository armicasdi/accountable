import { defineConfig } from "@playwright/test";

const webPort = "5178";
const apiPort = "8008";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 45_000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { channel: "chrome", baseURL: `http://127.0.0.1:${webPort}`, viewport: { width: 1440, height: 900 }, trace: "retain-on-failure" },
  webServer: {
    command: "node scripts/run.mjs e2e",
    url: `http://127.0.0.1:${webPort}/api/health`,
    env: { ACCOUNTABLE_WEB_PORT: webPort, ACCOUNTABLE_API_PORT: apiPort },
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
    reuseExistingServer: false,
  },
});
