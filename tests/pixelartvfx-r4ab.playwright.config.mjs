import base from "./dungeon-props.playwright.config.mjs";

export default {
  ...base,
  testMatch: ["pixelartvfx-r4ab.browser.spec.mjs", "dungeon-props.browser.spec.mjs"],
  timeout: 90_000,
};
