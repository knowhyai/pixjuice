import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default defineConfig({
  testMatch: "ui-kit.browser.spec.mjs",
  workers: 1,
  outputDir: join(tmpdir(), "pixelartvfx-uikit-playwright"),
  timeout: 60_000,
  use: { baseURL: process.env.TEST_URL || "http://127.0.0.1:4186", reducedMotion: "reduce" },
  projects: [
    { name: "chrome", use: { browserName: "chromium", channel: "chrome" } },
  ],
});
