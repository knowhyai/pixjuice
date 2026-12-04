import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default defineConfig({
  testMatch: "action-bars-r8.browser.spec.mjs",
  workers: 1,
  timeout: 90_000,
  outputDir: join(tmpdir(), "pixjuice-r8-playwright"),
  use: {
    baseURL: process.env.TEST_URL || "http://127.0.0.1:4198",
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
    reducedMotion: "reduce",
  },
});
