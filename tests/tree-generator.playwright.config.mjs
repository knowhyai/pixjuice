import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default defineConfig({
  testMatch: "tree-generator.browser.spec.mjs",
  workers: 1,
  timeout: 100_000,
  outputDir: process.env.TREE_TEST_TMP || join(tmpdir(), "pixelartvfx-r9-playwright"),
  use: {
    baseURL: process.env.TEST_URL || "http://127.0.0.1:4199",
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
    launchOptions: { args: ["--enable-unsafe-swiftshader", "--enable-unsafe-webgpu"] },
    reducedMotion: "reduce",
  },
});
