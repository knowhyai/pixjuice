import base from "./dungeon-props.playwright.config.mjs";
import { join } from "node:path";
import { tmpdir } from "node:os";

// R11 hover previews: one worker and one browser at a time (the base config pins both).
export default {
  ...base,
  testMatch: "hover-previews-r11.browser.spec.mjs",
  outputDir: join(tmpdir(), "pixelartvfx-r11-playwright"),
  timeout: 300_000,
};
