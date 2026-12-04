import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default defineConfig({
  testMatch: "sfx-library.browser.spec.mjs",
  workers: 1,
  outputDir: join(tmpdir(), "pixelartvfx-r4d-playwright"),
  timeout: 60_000,
  use: { baseURL: process.env.TEST_URL || "http://127.0.0.1:4189", reducedMotion: "reduce" },
  projects: [
    { name: "chrome", use: { browserName: "chromium", channel: "chrome" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
});
