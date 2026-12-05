import base from "./dungeon-props.playwright.config.mjs";
import { join } from "node:path";
import { tmpdir } from "node:os";

export default {
  ...base,
  testMatch: "prop-shelf-2d3d.browser.spec.mjs",
  outputDir: join(tmpdir(), "pixelartvfx-r10-playwright"),
  timeout: 90_000,
};
