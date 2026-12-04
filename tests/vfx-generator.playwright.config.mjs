import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default defineConfig({
  testMatch: "vfx-generator.browser.spec.mjs",
  workers: 1,
  outputDir: join(tmpdir(), "pixelartvfx-vfx-generator-playwright"),
  timeout: 50_000,
  use: {
    baseURL: process.env.TEST_URL || "http://127.0.0.1:4181",
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
  },
  projects: [
    { name: "1440x900", use: { viewport: { width: 1440, height: 900 } } },
    { name: "375x812", use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
  ],
});
