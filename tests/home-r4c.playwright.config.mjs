import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default defineConfig({
  testMatch: "home-r4c.browser.spec.mjs",
  workers: 1,
  outputDir: join(tmpdir(), "pixelartvfx-r4c-playwright"),
  timeout: 65_000,
  use: {
    baseURL: process.env.TEST_URL || "http://127.0.0.1:4179",
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
  },
});
