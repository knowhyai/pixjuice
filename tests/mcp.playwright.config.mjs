import base from "./dungeon-props.playwright.config.mjs";

export default {
  ...base,
  testMatch: "mcp.browser.spec.mjs",
  use: { ...base.use, baseURL: process.env.TEST_URL || "http://127.0.0.1:4186" },
};
