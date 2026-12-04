import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const output = process.env.R7_SCREENSHOTS;
const routes = [
  "", "unity-pixel-art-vfx/", "godot-pixel-art-vfx/", "phaser-pixel-art-vfx/", "pixel-art-explosion-sprites/",
  "effects/", "effects/fireball/", "vfx-generator/", "editor/", "free-assets/", "free-assets/props/",
  "free-assets/sounds/", "free-assets/icons/", ...["chest-wood", "barrel-wood", "gold-pile", "knight-shield",
    "potion-health", "torch-wall"].map(prop => `free-assets/${prop}/`),
  "free-resources/", "free-icons/", "game-feel/", "feel/", "feel/hit/", "feel/boss-hp/", "feel/jump/", "feel/move/",
  "feel/camera/", "feel/spring/", "camera-shake/", "weapon-switch/", "reload/", "typewriter/", "damage-numbers/",
  "dash-ghost/", "templates/", "templates/upgrade-draft/", "templates/gacha/", "templates/save-load/",
  "templates/settlement/", "tools/", "image-to-pixel-art/", "sprite-sheet/", "pixel-art-upscaler/",
  "normal-map/", "audio-envelope/", "audio-scenes/", "text-fit/", "about/", "credits/", "privacy/", "terms/", "contact/",
];

const focalGuides = [
  ["zh", "vfx-generator/", ".vfx-guide"], ["en", "vfx-generator/", ".vfx-guide"],
  ["zh", "image-to-pixel-art/", ".sheet-doc"], ["zh", "audio-envelope/", "[data-r3-tutorial]"],
  ["zh", "sprite-sheet/", ".sheet-doc"], ["zh", "damage-numbers/", "[data-motion-guide]"],
  ["zh", "templates/upgrade-draft/", "[data-r3-tutorial]"], ["zh", "effects/fireball/", "#engines"],
  ["zh", "free-assets/chest-wood/", "[data-prop-guide]"], ["zh", "", "#coverage"],
];

const pathFor = (lang, route) => `/${lang === "en" ? "" : `${lang}/`}${route}`;
const nameFor = (lang, route) => `${lang}-${route.slice(0, -1).replaceAll("/", "-") || "home"}`;
const scrollFullPage = async page => {
  // Traverse the document to trigger below-the-fold media before taking a full-page screenshot.
  await page.evaluate(async () => {
    for (let top = 0; top < document.documentElement.scrollHeight; top += innerHeight) {
      window.scrollTo({ top, behavior: "instant" });
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  });
};

async function capture(page, folder, file, fullPage = false) {
  if (!output) return;
  const dir = join(output, folder);
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, file + ".png"), fullPage, animations: "disabled" });
}

async function inspect(page, lang, route, viewport) {
  const errors = [];
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", error => errors.push(error.message));
  await page.setViewportSize(viewport);
  await page.addInitScript(() => {
    window.guideShifts = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.guideShifts.push(entry.value);
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  const url = pathFor(lang, route) + (route === "editor/" ? "?fx=fire/fireball" : "");
  expect((await page.goto(url)).status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
  await expect(page.locator("h1")).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  if (route === "effects/") await expect(page.locator("#grid .tile").first()).toBeVisible();
  if (route === "effects/fireball/") await expect(page.locator(".fxp-live")).toBeVisible();
  if (route.startsWith("free-assets/") && await page.locator("[data-game-views]").count()) {
    await expect(page.locator("[data-game-views]").first()).toBeVisible();
  }
  await page.waitForTimeout(250);
  return async () => {
    const layout = await page.evaluate(() => ({
      cls: window.guideShifts.reduce((total, shift) => total + shift, 0),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    expect.soft(layout, url).toEqual({ cls: 0, overflow: 0 });
    expect.soft(errors, url).toEqual([]);
  };
}

for (const route of routes) {
  test(`full page zh ${route || "home"}`, async ({ page }) => {
    const check = await inspect(page, "zh", route, { width: 1280, height: 900 });
    await scrollFullPage(page);
    await capture(page, "fullpage", nameFor("zh", route), true);
    await check();
  });
}

for (const route of ["", "effects/fireball/", "image-to-pixel-art/", "free-assets/chest-wood/"]) {
  test(`full page en ${route || "home"}`, async ({ page }) => {
    const check = await inspect(page, "en", route, { width: 1280, height: 900 });
    await scrollFullPage(page);
    await capture(page, "fullpage", nameFor("en", route), true);
    await check();
  });
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 1150, height: 820 }, { width: 390, height: 844 }]) {
  for (const [lang, route, selector] of focalGuides) {
    test(`guide ${viewport.width} ${lang} ${route || "home"}`, async ({ page }) => {
      const check = await inspect(page, lang, route, viewport);
      const guide = page.locator(selector);
      await expect(guide).toBeVisible();
      const grid = guide.locator(".guide-bento").first();
      const sizes = await grid.evaluate(el => ({
        columns: getComputedStyle(el).gridTemplateColumns.split(" ").length,
        expected: Number(el.dataset.guideColumns),
        heights: [...el.children].map(card => card.getBoundingClientRect().height),
        strayText: [...el.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim()),
      }));
      expect(sizes.columns).toBe(viewport.width === 390 ? 1 : sizes.expected);
      expect(sizes.strayText).toBe(false);
      if (viewport.width !== 390) expect(new Set(sizes.heights).size).toBe(1);
      if (route === "vfx-generator/") {
        await expect(grid.locator(":scope > .guide-card")).toHaveCount(4);
        const summary = guide.locator(".tpl-faq summary").first();
        await expect(summary.locator("..")).toHaveJSProperty("open", false);
        await summary.focus();
        await summary.press("Enter");
        await expect(summary.locator("..")).toHaveJSProperty("open", true);
        await summary.press("Enter");
        await expect(summary.locator("..")).toHaveJSProperty("open", false);
        await summary.blur();
      }
      const name = nameFor(lang, route);
      await guide.evaluate(el => {
        const header = document.querySelector(".head").getBoundingClientRect();
        const y = el.getBoundingClientRect().top + window.scrollY - Math.max(header.bottom, 0) - 16;
        window.scrollTo({ top: y, behavior: "instant" });
      });
      const folder = `guide-${viewport.width}x${viewport.height}`;
      await capture(page, folder, name);
      if (output) {
        // Crop from the whole page at its top. Locator screenshots can scroll
        // the top of a tall guide under the sticky site header.
        await scrollFullPage(page);
        const bounds = await guide.boundingBox();
        const full = await page.screenshot({ fullPage: true, animations: "disabled" });
        const left = Math.floor(bounds.x);
        const top = Math.floor(bounds.y);
        await sharp(full).extract({
          left, top, width: Math.ceil(bounds.x + bounds.width) - left, height: Math.ceil(bounds.y + bounds.height) - top,
        }).toFile(join(output, folder, `${name}-complete.png`));
      }
      await check();
      if (viewport.width === 390 || (viewport.width === 1440 && lang === "en")) {
        await scrollFullPage(page);
        await capture(page, viewport.width === 390 ? "fullpage/mobile" : "fullpage", name, true);
        await check();
      }
    });
  }
}
