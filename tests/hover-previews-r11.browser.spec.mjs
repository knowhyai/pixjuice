// R11 hover previews in a real browser, run serially (--workers=1, see the config next to this file).
//
// What every card has to prove: a glance — two frames 350 ms apart — always catches it moving; the
// moment the pointer leaves, the preview engine schedules no animation frame at all; nothing shifts
// the layout, nothing overflows, nothing logs an error. Pages are measured at 1440 and 390.
//
//   R11_SCREENSHOTS=<dir> npx playwright test -c tests/hover-previews-r11.playwright.config.mjs --workers=1
import { test, expect } from "@playwright/test";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const SHOTS = process.env.R11_SCREENSHOTS;
/** The share of a card's pixels that must differ between two frames 350 ms apart. */
const MOVING = 0.0015;
/** Where each required screenshot is taken: page → preview id → file name. */
const PORTRAITS = {
  "/zh/": { "feel:hit-sandbox": "zh-1440-home-s4-hover" },
  "/zh/game-feel/": { "feel:hit-sandbox": "zh-1440-game-feel-hover-hitfeel", "feel:damage-numbers": "zh-1440-game-feel-hover-dmg", "feel:boss-hp": "zh-1440-game-feel-hover-bossbar" },
  "/zh/templates/": { "template:gacha": "zh-1440-templates-hover" },
  "/zh/tools/": { "tool:image-to-pixel-art": "zh-1440-tools-hover" },
  "/zh/game-feel/ (390)": { "feel:hit-sandbox": "zh-390-game-feel-hover" },
};

/** The chunks a hover loads, read from the build so content hashes never matter. */
async function hoverChunks() {
  const assets = "dist/assets";
  const entryName = (await readdir(assets)).find(name => /^hover-preview-.*\.js$/.test(name));
  const entry = await readFile(join(assets, entryName), "utf8");
  const engineName = /assets\/(engine-[^"']+\.js)/.exec(entry)?.[1];
  const engine = await readFile(join(assets, engineName), "utf8");
  const list = JSON.parse(/\w\.f\|\|\(\w\.f=(\[[^\]]*\])\)/.exec(engine)[1]).map(name => name.replace(/^assets\//, ""));
  const kinds = {};
  for (const [, kind, file, indices] of engine.matchAll(/(\w+):\(\)=>\w+\(\(\)=>import\("\.\/([^"]+)"\),\w+\(\[([\d,]*)\]\)\)/g)) {
    kinds[kind] = { scene: file, deps: indices.split(",").filter(Boolean).map(index => list[Number(index)]).filter(name => name.endsWith(".js")) };
  }
  if (!engineName || Object.keys(kinds).length !== 5) throw new Error(`the hover chunks could not be read from the build (engine ${engineName}, kinds ${Object.keys(kinds)})`);
  // Everything the engine reaches belongs to the hover feature, except two chunks the site already
  // ships on its own pages: its controls and the pixelfx core.
  const own = new Set([engineName]);
  for (const { scene, deps } of Object.values(kinds)) for (const name of [scene, ...deps]) if (!/^(site-controls|pixelfx)-/.test(name)) own.add(name);
  return { entry: entryName, engine: engineName, kinds, lazy: own };
}

/** Errors, failed requests, every script asked for, and — from before the page loads — the page's
 *  animation frames split by who scheduled them, its layout shifts and its overflow. */
async function watch(page, chunks) {
  const errors = [], scripts = new Set();
  page.on("pageerror", error => errors.push(`pageerror: ${error.message}`));
  page.on("console", message => { if (message.type() === "error") errors.push(`console.error: ${message.text()}`); });
  page.on("response", response => { if (response.status() >= 400) errors.push(`http ${response.status()}: ${response.url()}`); });
  page.on("request", request => { const name = /\/assets\/([^/?]+\.js)/.exec(request.url())?.[1]; if (name) scripts.add(name); });
  await page.addInitScript(({ engine }) => {
    const raf = window.requestAnimationFrame.bind(window);
    const engineUrl = "/assets/" + engine + ":";
    const state = window.__r11 = { hover: 0, other: 0, cls: 0, raf };
    window.requestAnimationFrame = callback => {
      // who asked for this frame is only known now, while the engine's own chunk is on the stack
      const here = (new Error().stack || "").includes(engineUrl);
      return raf(time => { state[here ? "hover" : "other"]++; callback(time); });
    };
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) state.cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  }, { engine: chunks.engine });
  return { errors, scripts };
}

const metrics = page => page.evaluate(() => ({ cls: window.__r11.cls, overflow: document.documentElement.scrollWidth - innerWidth }));
/** Frames per second scheduled by `who` ("hover" for the preview engine, "other" for the page), over `ms`. */
const framesPerSecond = (page, who, ms = 1000) => page.evaluate(([key, span]) => new Promise(resolve => {
  const start = performance.now(), before = window.__r11[key];
  const poll = () => { if (performance.now() - start < span) window.__r11.raf(poll); else resolve((window.__r11[key] - before) * (1000 / span)); };
  window.__r11.raf(poll);
}), [who, ms]);

const pixels = async locator => sharp(await locator.screenshot()).removeAlpha().raw().toBuffer();
/** The share of pixels that differ between two buffers of the same size. */
function changed(a, b) {
  let count = 0;
  for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) > 12 || Math.abs(a[i + 1] - b[i + 1]) > 12 || Math.abs(a[i + 2] - b[i + 2]) > 12) count++;
  return count / (a.length / 3);
}

async function hoverCard(page, card) {
  await card.evaluate(element => element.scrollIntoView({ block: "center" }));
  const stage = card.locator("[data-hover-stage]").first();
  const box = await stage.boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  return stage;
}

/** Bring a card into view and film its static picture, before anything is hovered. */
async function approach(page, card) {
  await card.evaluate(element => element.scrollIntoView({ block: "center" }));
  await page.mouse.move(2, 2);
  const stage = card.locator("[data-hover-stage]").first();
  await page.waitForTimeout(250);
  return { stage, still: await pixels(stage) };
}

/** Two frames of the card's stage, 350 ms apart at the very least: the second capture is asked
 *  for 350 ms after the first returns, so the time a capture itself takes is added on top. */
async function glance(stage) {
  const before = await pixels(stage), started = Date.now();
  await stage.page().waitForTimeout(350);
  const after = await pixels(stage);
  return { changed: changed(before, after), gap: Date.now() - started };
}

async function leave(page, card) {
  await page.mouse.move(2, 2);
  const canvas = card.locator("canvas.hover-preview");
  await expect(canvas).not.toHaveClass(/is-on/);
  await expect(canvas).toHaveCSS("opacity", "0");
  await expect(card).toHaveAttribute("data-hover-state", "off");
  expect(await framesPerSecond(page, "hover", 500), "no animation frame is scheduled once the card is left").toBe(0);
}

async function capture(page, name) {
  if (!SHOTS || !name) return;
  await mkdir(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

/** Film a hovered card for longer than any scene's loop and keep its most colourful moment — the
 *  spark, the gold number, the reveal — as the screenshot. Colour is counted rather than light
 *  because the flash frame of an impact is nearly white; each frame is measured in the card's own
 *  box, and the frame that is measured is the frame that is saved. */
async function portrait(page, stage, name) {
  if (!SHOTS || !name) return;
  const box = await stage.boundingBox(), ratio = await page.evaluate(() => devicePixelRatio);
  const region = { left: Math.round(box.x * ratio), top: Math.round(box.y * ratio), width: Math.round(box.width * ratio), height: Math.round(box.height * ratio) };
  let best = null, bestColour = -1, frames = 0;
  const started = Date.now();
  while (frames < 4 || (Date.now() - started < 3400 && frames < 64)) {
    const shot = await page.screenshot();
    const { data } = await sharp(shot).extract(region).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let colour = 0;
    for (let i = 0; i < data.length; i += 3) colour += Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 90;
    frames++;
    if (colour > bestColour) { best = shot; bestColour = colour; }
  }
  await mkdir(SHOTS, { recursive: true });
  await writeFile(join(SHOTS, `${name}.png`), best);
  // eslint-disable-next-line no-console
  console.log(`    ${name}.png: the most colourful of ${frames} frames taken over ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

const hoverScripts = (scripts, chunks) => [...scripts].filter(name => chunks.lazy.has(name));
/** The engine and the scene chunks of the kinds on a page — and no other kind's. */
function expectLazyChunks(scripts, chunks, kinds) {
  const loaded = hoverScripts(scripts, chunks);
  const wanted = new Set([chunks.engine]);
  for (const kind of kinds) {
    const { scene, deps } = chunks.kinds[kind];
    for (const name of [scene, ...deps]) if (chunks.lazy.has(name)) wanted.add(name);
  }
  expect(loaded.filter(name => !wanted.has(name)), "no scene chunk of a kind the page does not show").toEqual([]);
  for (const name of wanted) expect(loaded, `${name} loads on hover`).toContain(name);
}

/** Hover every marked card on a page: each moves under a glance, one at a time, and each stops. */
async function sweep(page, path, expected, { limit = Infinity, portraits = {} } = {}) {
  const cards = page.locator("[data-hover-preview]");
  await expect(cards).toHaveCount(expected);
  const idle = await metrics(page);
  expect(idle, "at rest: no layout shift, no horizontal overflow").toEqual({ cls: 0, overflow: 0 });
  const rows = [];
  for (const [index, mark] of (await cards.all()).entries()) {
    if (index >= limit) break;
    await page.mouse.move(2, 2);
    const id = await mark.getAttribute("data-hover-preview");
    // the card is the marked element, or the link or article around it (a recipe card's mark sits
    // on its media box, because the card's own markup is pinned by earlier tests)
    await mark.evaluate((element, n) => (element.closest("a, article") ?? element).setAttribute("data-r11-sweep", String(n)), index);
    const card = page.locator(`[data-r11-sweep="${index}"]`);
    const { stage, still } = await approach(page, card);
    const canvas = card.locator("canvas.hover-preview");
    // canvases are made on first engagement and kept for the next hover
    if (index === 0) expect(await canvas.count(), "no canvas exists before the first card is engaged").toBe(0);
    const box = await stage.boundingBox();
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await expect(canvas).toHaveClass(/is-on/, { timeout: 10_000 });
    await expect(canvas).toHaveCSS("opacity", "1");
    await expect(card).toHaveAttribute("data-hover-state", "on");
    await expect(page.locator("canvas.hover-preview.is-on")).toHaveCount(1);
    // before the hover, and 350 ms into it: the card is no longer showing its still
    const first = await pixels(stage);
    const replaced = changed(still, first);
    const { changed: share, gap } = await glance(stage);
    const live = await framesPerSecond(page, "hover", 400);
    await portrait(page, stage, portraits[id]);
    await leave(page, card);
    expect(replaced, `${id}: the hover replaces the still with the preview`).toBeGreaterThan(0.02);
    expect(gap).toBeGreaterThanOrEqual(350);
    expect(share, `${id}: two frames ${gap} ms apart differ`).toBeGreaterThanOrEqual(MOVING);
    expect(live, `${id}: the engine schedules frames while hovered`).toBeGreaterThan(15);
    rows.push({ id, replaced: +replaced.toFixed(4), share: +share.toFixed(4), gap, live: Math.round(live) });
  }
  const settled = await metrics(page);
  expect(settled, "after the sweep: still no layout shift, no horizontal overflow").toEqual({ cls: 0, overflow: 0 });
  // eslint-disable-next-line no-console
  const least = key => Math.min(...rows.map(row => row[key]));
  console.log(`    ${path}: ${rows.length} cards; still to preview ${ (least("replaced") * 100).toFixed(1)}%; two frames 350 ms apart ${(least("share") * 100).toFixed(2)}% at least (gaps ${least("gap")} to ${Math.max(...rows.map(row => row.gap))} ms); frames from the hover engine 0/s once each card is left`);
  return rows;
}

const desktop = { viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" };

for (const [path, expected, limit] of [
  ["/zh/", 15, Infinity], ["/zh/feel/", 7, Infinity], ["/zh/game-feel/", 16, Infinity],
  ["/zh/templates/", 4, Infinity], ["/zh/tools/", 9, Infinity], ["/game-feel/", 16, Infinity],
  ["/ja/tools/", 9, 2], ["/ko/templates/", 4, 1], ["/es/game-feel/", 16, 2],
]) {
  test(`1440 ${path}: every card moves on hover and stops on leave`, async ({ page }) => {
    await page.setViewportSize(desktop.viewport);
    const chunks = await hoverChunks();
    const { errors, scripts } = await watch(page, chunks);
    await page.goto(path);
    const rows = await sweep(page, path, expected, { limit, portraits: PORTRAITS[path] });
    // only the kinds that were actually hovered can have been fetched
    expectLazyChunks(scripts, chunks, [...new Set(rows.map(row => row.id.split(":")[0]))]);
    // the small entry is the one hover script a page carries up front
    expect(scripts.has(chunks.entry), "the small entry ships with the page").toBe(true);
    expect(errors).toEqual([]);
  });
}

test("1440 /zh/effects/crit-hit/: the related-effect cards play their own effects", async ({ page }) => {
  await page.setViewportSize(desktop.viewport);
  const chunks = await hoverChunks();
  const { errors, scripts } = await watch(page, chunks);
  await page.goto("/zh/effects/crit-hit/");
  await expect(page.locator(".fxp-live")).toHaveCount(1); // the page's own player is untouched
  await sweep(page, "/zh/effects/crit-hit/", 6);
  expectLazyChunks(scripts, chunks, ["effect"]);
  expect(errors).toEqual([]);
});

test("1440 guide: the featured effect cards play their effects", async ({ page }) => {
  await page.setViewportSize(desktop.viewport);
  const chunks = await hoverChunks();
  const { errors, scripts } = await watch(page, chunks);
  const path = `/zh/${(await import("../scripts/lib/r3-guides.mjs")).guidePaths[0]}`;
  await page.goto(path);
  await sweep(page, path, 6);
  expectLazyChunks(scripts, chunks, ["fx"]);
  expect(errors).toEqual([]);
});

test("1440 home S2: the effect tiles keep their own hover previews, and never start the engine", async ({ page }) => {
  await page.setViewportSize(desktop.viewport);
  const chunks = await hoverChunks();
  const { errors, scripts } = await watch(page, chunks);
  await page.goto("/zh/");
  const tile = page.locator("[data-shelf-preview]").first();
  await tile.evaluate(element => element.scrollIntoView({ block: "center" }));
  const box = await tile.boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await expect(tile.locator("img[data-motion]")).toHaveAttribute("src", /-motion\.webp$/, { timeout: 10_000 });
  await page.waitForTimeout(400);
  expect(await page.locator("canvas.hover-preview").count(), "an effect tile is not an R11 canvas").toBe(0);
  expect(await framesPerSecond(page, "hover", 500), "the preview engine is never started by a tile").toBe(0);
  await page.mouse.move(2, 2);
  await expect(tile.locator("img[data-motion]")).not.toHaveAttribute("src", /./);
  expect(hoverScripts(scripts, chunks)).toEqual([]);
  expect(await metrics(page)).toEqual({ cls: 0, overflow: 0 });
  expect(errors).toEqual([]);
});

test.describe("reduced motion", () => {
  test.use({ ...desktop, reducedMotion: "reduce" });
  test("hover answers with the outline and the status dot, and starts nothing", async ({ page }) => {
    const chunks = await hoverChunks();
    const { errors, scripts } = await watch(page, chunks);
    await page.goto("/zh/tools/");
    const card = page.locator("[data-hover-preview]").nth(2);
    await hoverCard(page, card);
    await expect(card).toHaveAttribute("data-hover-state", "on");
    await expect(card).toHaveCSS("outline-style", "solid");
    await expect(card).toHaveCSS("outline-color", "rgb(76, 215, 255)");
    const dot = await card.locator("[data-hover-stage]").evaluate(stage => {
      const style = getComputedStyle(stage, "::after");
      return [style.content, style.width, style.height, style.borderRadius];
    });
    expect(dot).toEqual(['""', "6px", "6px", "50%"]);
    await page.waitForTimeout(900);
    expect(await page.locator("canvas.hover-preview").count(), "no canvas is made").toBe(0);
    expect(hoverScripts(scripts, chunks), "no engine is fetched").toEqual([]);
    expect(await framesPerSecond(page, "hover", 500)).toBe(0);
    await page.mouse.move(2, 2);
    await expect(card).toHaveAttribute("data-hover-state", "off");
    await expect(card).toHaveCSS("outline-style", "none");
    expect(await metrics(page)).toEqual({ cls: 0, overflow: 0 });
    expect(errors).toEqual([]);
  });
});

test("keyboard focus starts a preview, and moving focus on stops it", async ({ page }) => {
  await page.setViewportSize(desktop.viewport);
  const chunks = await hoverChunks();
  const { errors } = await watch(page, chunks);
  await page.goto("/zh/tools/");
  const focusCard = async from => {
    for (let presses = 0; presses < 160; presses++) {
      await page.keyboard.press("Tab");
      const id = await page.evaluate(() => document.activeElement?.closest("[data-hover-preview]")?.dataset.hoverPreview ?? null);
      if (id && id !== from) return id;
    }
    throw new Error("Tab never reached a hover card");
  };
  const first = await focusCard(null);
  const card = page.locator(`[data-hover-preview="${first}"]`);
  await card.evaluate(element => element.scrollIntoView({ block: "center" }));
  await expect(card.locator("canvas.hover-preview.is-on")).toHaveCount(1, { timeout: 10_000 });
  await expect(card.locator("canvas.hover-preview")).toHaveCSS("opacity", "1");
  const { changed: share, gap } = await glance(card.locator("[data-hover-stage]").first());
  expect(share, `focused ${first}: two frames ${gap} ms apart differ`).toBeGreaterThanOrEqual(MOVING);
  const next = await focusCard(first);
  await expect(card).toHaveAttribute("data-hover-state", "off");
  await expect(page.locator(`[data-hover-preview="${next}"] canvas.hover-preview.is-on`)).toHaveCount(1, { timeout: 10_000 });
  await expect(page.locator("canvas.hover-preview.is-on")).toHaveCount(1);
  // focus leaves the cards altogether
  for (let presses = 0; presses < 160 && await page.evaluate(() => !!document.activeElement?.closest("[data-hover-preview]")); presses++) await page.keyboard.press("Tab");
  await expect(page.locator("canvas.hover-preview.is-on")).toHaveCount(0);
  expect(await framesPerSecond(page, "hover", 500)).toBe(0);
  expect(await metrics(page)).toEqual({ cls: 0, overflow: 0 });
  expect(errors).toEqual([]);
});

test("a hidden tab pauses the loop and a visible one resumes it; a resize keeps a text scene fitted", async ({ page }) => {
  await page.setViewportSize(desktop.viewport);
  const chunks = await hoverChunks();
  const { errors } = await watch(page, chunks);
  await page.goto("/zh/tools/");
  const card = page.locator('[data-hover-preview="tool:text-fit"]');
  const stage = await hoverCard(page, card);
  const canvas = card.locator("canvas.hover-preview");
  await expect(canvas).toHaveClass(/is-on/, { timeout: 10_000 });
  await expect(canvas).toHaveCSS("opacity", "1");
  await expect(canvas).toHaveClass(/hover-preview-ui/);
  const setHidden = hidden => page.evaluate(value => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (value ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await setHidden(true);
  expect(await framesPerSecond(page, "hover", 500), "hidden: the loop is cancelled at once").toBe(0);
  await setHidden(false);
  expect(await framesPerSecond(page, "hover", 500), "visible: the loop resumes").toBeGreaterThan(15);
  // the canvas is sized to the card, so a text scene restarts when the card changes width
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.waitForTimeout(350);
  await expect(canvas).toHaveClass(/is-on/);
  await expect(canvas).toHaveCSS("opacity", "1");
  const cardWidth = await stage.evaluate(element => element.clientWidth);
  expect(await canvas.evaluate(element => element.width), "the backing store follows the card's new width").toBe(cardWidth);
  const { changed: share, gap } = await glance(stage);
  expect(share, `after the resize: two frames ${gap} ms apart differ`).toBeGreaterThanOrEqual(MOVING);
  await page.setViewportSize(desktop.viewport);
  await page.mouse.move(2, 2);
  await expect(canvas).toHaveCSS("opacity", "0");
  expect(await framesPerSecond(page, "hover", 500)).toBe(0);
  expect(errors).toEqual([]);
});

test.describe("390 touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "no-preference" });
  test("a tap is a tap: it opens the link and starts no preview", async ({ page }) => {
    const chunks = await hoverChunks();
    const { errors, scripts } = await watch(page, chunks);
    await page.goto("/zh/game-feel/");
    const card = page.locator("[data-hover-preview]").first();
    const href = await card.getAttribute("href");
    await card.evaluate(element => element.scrollIntoView({ block: "center" }));
    const box = await (await card.locator("[data-hover-stage]").first().boundingBox());
    // first with the navigation held back, to see what a tap does on its own
    await page.evaluate(() => document.addEventListener("click", event => event.preventDefault(), { capture: true, once: true }));
    await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.waitForTimeout(900);
    expect(await page.locator("canvas.hover-preview").count(), "no canvas is made for a tap").toBe(0);
    expect(await card.getAttribute("data-hover-state")).not.toBe("on");
    expect(hoverScripts(scripts, chunks), "no engine is fetched for a tap").toEqual([]);
    expect(await framesPerSecond(page, "hover", 400)).toBe(0);
    // and then for real: the card is still a link
    const again = await (await card.locator("[data-hover-stage]").first().boundingBox());
    await page.touchscreen.tap(again.x + again.width * 0.5, again.y + again.height * 0.5);
    await page.waitForURL(url => url.pathname === new URL(href, page.url()).pathname, { timeout: 15_000 });
    expect(await page.locator("canvas.hover-preview").count(), "the tap's focus starts nothing on the next page either").toBe(0);
    expect(errors).toEqual([]);
  });

  test("the page holds still: no layout shift, no horizontal overflow", async ({ page }) => {
    const chunks = await hoverChunks();
    const { errors } = await watch(page, chunks);
    await page.goto("/zh/game-feel/");
    await expect(page.locator("[data-hover-preview]")).toHaveCount(16);
    // the first screen, as a phone shows it on arrival: the title and the first card, nothing touched
    await page.waitForTimeout(300);
    await capture(page, "zh-390-game-feel");
    expect(await metrics(page)).toEqual({ cls: 0, overflow: 0 });
    expect(await framesPerSecond(page, "hover", 400), "nothing is hovered on a touch screen").toBe(0);
    expect(errors).toEqual([]);
  });
});

test("390 with a mouse: a narrow card still plays, and the page holds still", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const chunks = await hoverChunks();
  const { errors, scripts } = await watch(page, chunks);
  await page.goto("/zh/game-feel/");
  await sweep(page, "/zh/game-feel/ (390)", 16, { limit: 4, portraits: PORTRAITS["/zh/game-feel/ (390)"] });
  expectLazyChunks(scripts, chunks, ["feel"]);
  expect(errors).toEqual([]);
});
