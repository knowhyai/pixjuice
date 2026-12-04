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
  ["zh", "sprite-sheet/", ".sheet-doc"], ["zh", "normal-map/", ".sheet-doc"],
  ["zh", "pixel-art-upscaler/", ".sheet-doc"], ["zh", "damage-numbers/", "[data-motion-guide]"],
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
      footers: document.querySelectorAll("footer").length,
    }));
    expect.soft(layout, url).toEqual({ cls: 0, overflow: 0, footers: 1 });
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

for (const route of ["", "effects/fireball/", "image-to-pixel-art/", "free-assets/chest-wood/", "sprite-sheet/", "normal-map/"]) {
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
      // bullets are whole sentences: no dangling dash, no bold function word
      const bullets = await guide.locator(".guide-list > li").allTextContents();
      for (const bullet of bullets) expect(bullet.trim(), `${route}: ${bullet}`).not.toMatch(/[—–-]$/);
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

// ---- R7 polish: the four defects the screenshot review found --------------------------------

test("polish: each pixel tool page carries its own FAQ only, mirrored by its JSON-LD", async ({ page }) => {
  for (const lang of ["zh", "en", "ja", "ko", "es"]) {
    for (const route of ["image-to-pixel-art/", "sprite-sheet/", "pixel-art-upscaler/", "normal-map/"]) {
      const check = await inspect(page, lang, route, { width: 1280, height: 900 });
      await expect(page.locator("section.tpl-faq"), route).toHaveCount(0);
      const shown = await page.locator(".sheet-doc details.faq > summary").allTextContents();
      expect(shown, route).toHaveLength(5);
      const ld = await page.evaluate(() =>
        JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)
          .filter(node => node["@type"] === "FAQPage").flatMap(node => node.mainEntity.map(question => question.name)));
      expect(ld, route).toEqual(shown.map(question => question.trim()));
      await check();
    }
  }
});

test("polish: engine code sits in one full-width tabbed panel that copies the visible snippet", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const tabs = ["Godot 4 · GDScript", "Phaser 3 · JS", "Unity · C#"];
  for (const lang of ["zh", "en"]) {
    for (const width of [1440, 1150, 390]) {
      const check = await inspect(page, lang, "effects/fireball/", { width, height: 900 });
      const panel = page.locator(".engine-tabs");
      await expect(panel).toBeVisible();
      // the notes stay in the three narrow cards; the code is no longer squeezed in there
      await expect(page.locator("#engines .guide-card pre")).toHaveCount(0);
      await expect(panel.getByRole("tab")).toHaveCount(3);
      await expect(panel.locator("[data-copy-code]")).toHaveCount(1);
      const [panelBox, cardsBox] = await Promise.all([panel.boundingBox(), page.locator("#engines .guide-bento").boundingBox()]);
      expect(Math.round(panelBox.width)).toBe(Math.round(cardsBox.width));
      expect(Math.round(panelBox.x)).toBe(Math.round(cardsBox.x));
      const height = (await panel.locator(".engine-panels").boundingBox()).height;
      await panel.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      for (const [index, name] of tabs.entries()) {
        const tab = panel.getByRole("tab", { name });
        if (index) await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        await expect(panel.getByRole("tab", { selected: true })).toHaveCount(1);
        // zero jump: every snippet holds the same cell
        expect((await panel.locator(".engine-panels").boundingBox()).height).toBe(height);
        const code = page.locator(".engine-panels > pre:not([data-off])");
        await expect(code).toHaveAttribute("id", ["fxp-code-godot", "fxp-code-phaser", "fxp-code-unity"][index]);
        await expect(page.locator(".engine-panels > pre[data-off]")).toHaveCount(2);
        // the snippet reads in full on desktop and tablets
        if (width >= 1150) expect(await code.evaluate(el => el.scrollWidth <= el.clientWidth), `${name} at ${width}`).toBe(true);
        await panel.locator("[data-copy-code]").click();
        await expect(panel.locator("[data-copy-code]")).toHaveAttribute("data-copy-success", "");
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await code.locator("code").textContent());
      }
      // the keyboard walks the tabs: arrows, Home and End
      const active = () => panel.locator('.engine-tab[aria-selected="true"]').textContent();
      await panel.getByRole("tab", { name: tabs[2] }).focus();
      await page.keyboard.press("ArrowRight");
      expect(await active()).toBe(tabs[0]);
      await page.keyboard.press("End");
      expect(await active()).toBe(tabs[2]);
      await page.keyboard.press("ArrowLeft");
      expect(await active()).toBe(tabs[1]);
      await page.keyboard.press("Home");
      expect(await active()).toBe(tabs[0]);
      await check();
    }
  }
});

test("polish: without JavaScript every engine snippet stays readable under the tabs", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(pathFor("zh", "effects/fireball/"));
  const sheets = page.locator(".engine-panels > pre");
  await expect(sheets).toHaveCount(3);
  for (const sheet of await sheets.all()) await expect(sheet).toBeVisible();
  expect(await page.locator("footer").count()).toBe(1);
  await context.close();
});

test("polish: cards that would be left alone share their row instead of stretching", async ({ page }) => {
  // seven sources: three across, then two rows of two
  const check = await inspect(page, "zh", "free-resources/", { width: 1280, height: 900 });
  const boxes = await page.locator(".resource-card").evaluateAll(cards => cards.map(card => {
    const { x, y, width } = card.getBoundingClientRect();
    return { x: Math.round(x), y: Math.round(y), width: Math.round(width) };
  }));
  expect(boxes).toHaveLength(7);
  expect(boxes.slice(0, 3).every(box => box.width === boxes[0].width)).toBe(true);
  expect(boxes.slice(3).every(box => box.width === boxes[3].width)).toBe(true);
  expect(boxes[3].width).toBeGreaterThan(boxes[0].width);
  expect(boxes[3].y).toBe(boxes[4].y);
  expect(boxes[5].y).toBe(boxes[6].y);
  await check();
  // sound scenes: a pair splits the row, four go two by two, and none ends with a lone card
  const scenes = await inspect(page, "zh", "audio-scenes/", { width: 1280, height: 900 });
  await expect(page.locator(".audio-card").first()).toBeVisible();
  const rows = await page.locator(".audio-grid").evaluateAll(grids => grids.map(grid =>
    [...grid.children].map(card => Math.round(card.getBoundingClientRect().width))));
  expect(rows.length).toBeGreaterThan(0);
  for (const widths of rows) {
    expect(widths.length, widths.join()).toBeGreaterThan(0);
    expect(new Set(widths).size, widths.join()).toBe(1);
    const perRow = widths[0] > 400 ? 2 : 3;
    expect(widths.length % perRow, widths.join()).not.toBe(1);
  }
  await scenes();
});
