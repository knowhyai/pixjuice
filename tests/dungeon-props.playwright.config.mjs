import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default defineConfig({
  testMatch: "dungeon-props.browser.spec.mjs",
  workers: 1,
  outputDir: join(tmpdir(), "pixelartvfx-dungeon-playwright"),
  timeout: 45_000,
  use: {
    baseURL: process.env.TEST_URL || "http://127.0.0.1:4179",
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  },
});
