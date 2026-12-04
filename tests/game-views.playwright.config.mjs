import base from "./dungeon-props.playwright.config.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default {
  ...base,
  testMatch: "game-views.browser.spec.mjs",
  timeout: 65_000,
  outputDir: join(tmpdir(), "pixelartvfx-r5-playwright"),
};
