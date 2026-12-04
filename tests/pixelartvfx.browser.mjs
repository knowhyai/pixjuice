// Run against npm run preview. Uses one Chromium instance and one context at a time.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.TEST_URL || "http://localhost:4173";
const out = process.env.SCREENSHOT_DIR;
if (out) await mkdir(out, { recursive: true });

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
const routes = [
  ["/", "home"],
  ["/game-feel/", "game-feel"],
  ["/effects/fireball/", "fireball"],
  ["/about/", "about"],
  ["/privacy/", "privacy"],
  ["/contact/", "contact"],
  ["/terms/", "terms"],
];

try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
    const mobile = viewport.width === 375;
    const device = mobile ? "mobile" : "desktop";
    const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, locale: "en-US" });
    const page = await context.newPage();
    const errors = [];
    const adRequests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("request", (request) => {
      if (request.url().includes("adsbygoogle.js")) adRequests.push(request.url());
    });
    await page.addInitScript(() => {
      window.layoutShift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.layoutShift += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    });

    async function screenshot(name) {
      if (out) await page.screenshot({ path: join(out, `${device}-${name}.png`) });
    }

    for (const [path, slug] of routes) {
      const response = await page.goto(base + path, { waitUntil: "networkidle" });
      const footer = page.locator("[data-site-footer]");
      assert.equal(response.status(), 200, path);
      assert.equal(await page.locator("h1").count(), 1, path);
      assert.equal(await page.locator("header.head h1").count(), 0, path);
      assert.equal(await page.locator("header .brand-name").innerText(), "PixelArtVFX", path);
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://pixelartvfx.com" + path);
      assert.equal(await footer.count(), 1, path);
      assert.equal(await page.locator('footer a[href^="http"], footer a[href^="//"]').count(), 0, path);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, path);
      assert.equal(await page.evaluate(() => window.layoutShift), 0, `${device} ${path} CLS`);
      await screenshot(slug);

      if (path === "/") {
        const menu = page.locator('[data-channel="tools"]');
        const mobileNavigation = page.locator(".nav-toggle");
        if (await mobileNavigation.isVisible()) await mobileNavigation.click();
        await menu.locator("summary").click();
        const box = await menu.locator(".tools-menu").boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height, `tools menu fits viewport: ${JSON.stringify(box)}`);
        assert.equal(await menu.locator("a[href^='http']").count(), 0);
        await page.locator("header .brand-name").click();
        await page.waitForLoadState("networkidle");
        await page.locator(".cmdk-trigger").click();
        await page.locator(".cmdk-panel").waitFor();
        await page.keyboard.press("Escape");
        await page.locator(".cmdk-panel").waitFor({ state: "hidden" });

        await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
        await footer.getByRole("link", { name: "Privacy Policy" }).waitFor();
        await screenshot("footer");
        await footer.getByRole("link", { name: "Game Feel Lab" }).click();
        await page.waitForURL("**/game-feel/");
      }
      if (path === "/game-feel/") {
        await page.locator('[data-gf-preset="heavy"]').click();
        assert.equal(await page.locator('[data-gf-preset="heavy"]').getAttribute("aria-pressed"), "true");
        await page.getByRole("button", { name: /trigger/i }).click();
        await page.waitForFunction(() => Number(document.querySelector("#gf-canvas").dataset.hits) > 0);
      }
      if (path === "/privacy/") {
        assert.equal(await page.getByRole("link", { name: "Google Ads Settings" }).count(), 1);
        assert.equal(await page.getByRole("link", { name: "aboutads.info" }).count(), 1);
      }
    }

    const adPreference = () => page.evaluate(() => localStorage.getItem("pixelartvfx_no_ads"));
    await page.goto(base + "/?noads=1");
    assert.equal(await adPreference(), "1");
    await page.goto(base + "/about/");
    assert.equal(await adPreference(), "1");
    await page.reload();
    assert.equal(await adPreference(), "1");
    await page.goto(base + "/?noads=0");
    assert.equal(await adPreference(), null);
    assert.deepEqual(adRequests, [], `${device} third-party ad requests`);
    assert.deepEqual(errors, [], `${device} console and runtime errors`);
    console.log(`${viewport.width}×${viewport.height}: ${routes.length} routes, zero layout shift, zero overflow, zero browser errors, zero AdSense requests.`);
    await context.close();
  }
  const localized = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "zh-CN" });
  const page = await localized.newPage();
  await page.goto(base + "/?noads=1", { waitUntil: "networkidle" });
  assert.equal(new URL(page.url()).pathname, "/zh/");
  assert.equal(await page.locator("html").getAttribute("lang"), "zh");
  assert.equal(await page.evaluate(() => localStorage.getItem("pixelartvfx_no_ads")), "1");
  for (const lang of ["ja", "ko", "es", "en"]) {
    await page.locator("#lang").selectOption(lang);
    const path = lang === "en" ? "/" : `/${lang}/`;
    await page.waitForURL(base + path + "?noads=1", { waitUntil: "networkidle" });
    assert.equal(await page.locator("html").getAttribute("lang"), lang);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
  }
  await localized.close();
  console.log("Locale picker opened all five static homepage routes and preserved the noads preference.");
} finally {
  await browser.close();
}
