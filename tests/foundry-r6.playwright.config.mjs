import base from "./home-r4c.playwright.config.mjs";

export default {
  ...base,
  testMatch: "foundry-r6.browser.spec.mjs",
};
