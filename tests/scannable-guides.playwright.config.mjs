import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default defineConfig({
  testMatch: "scannable-guides.browser.spec.mjs",
  workers: 1,
  timeout: 60_000,
  outputDir: join(tmpdir(), "pixjuice-r7-playwright"),
  use: {
    baseURL: process.env.TEST_URL || "http://127.0.0.1:4197",
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
    reducedMotion: "reduce",
  },
});
