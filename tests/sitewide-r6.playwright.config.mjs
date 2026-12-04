import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default defineConfig({
  testMatch: "sitewide-r6.browser.spec.mjs",
  workers: 1,
  outputDir: join(tmpdir(), "pixjuice-r6-playwright"),
  timeout: 45_000,
  use: {
    baseURL: process.env.TEST_URL || "http://127.0.0.1:4196",
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
    reducedMotion: "reduce",
  },
});
