// R8 action bars: the generator's export toolbar, the template download bar, the lab code cards
// and the prop closing cards each read as one balanced row — a control on the left edge, a
// control on the right edge, nothing stranded — and none of them spends layout shift or loses a
// control that earlier rounds reach through the DOM.
import { expect, test } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { readDictionary } from "../scripts/lib/site-copy.mjs";

const output = process.env.R8_SCREENSHOTS;
const viewports = [{ width: 1440, height: 900 }, { width: 1150, height: 820 }, { width: 390, height: 844 }];
const [desktop, tablet, mobile] = viewports;
// Between the one-row toolbar and the stacked one the zones go two by two; nothing in the
// screenshot set lands there, so it gets its own pass.
const middle = { width: 1000, height: 800 };
const props = ["chest-wood", "barrel-wood", "gold-pile", "torch-wall", "potion-health", "knight-shield"];
const pathFor = (lang, route) => `/${lang === "en" ? "" : `${lang}/`}${route}`;
const folderFor = viewport => `after-${viewport.width}x${viewport.height}`;
const nameFor = (lang, route) => `${lang}-${route.slice(0, -1).replaceAll("/", "-") || "home"}`;

let copy;
const label = async (lang, key) => {
  copy ??= (await readDictionary("src/vfx-gen/copy.ts")).vfxText;
  return copy(lang, key);
};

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

// Crop from a whole-page capture taken at the top: a locator screenshot can scroll a tall
// section under the sticky site header.
async function captureCrop(page, target, folder, file) {
  if (!output) return;
  await scrollFullPage(page);
  const bounds = await target.boundingBox();
  const full = await page.screenshot({ fullPage: true, animations: "disabled" });
  const left = Math.floor(bounds.x);
  const top = Math.floor(bounds.y);
  const dir = join(output, folder);
  await mkdir(dir, { recursive: true });
  await sharp(full).extract({
    left, top, width: Math.ceil(bounds.x + bounds.width) - left, height: Math.ceil(bounds.y + bounds.height) - top,
  }).toFile(join(dir, file + ".png"));
}

// One element as it stands on screen; the caller scrolls it clear of the sticky header first.
async function captureElement(target, folder, file) {
  if (!output) return;
  const dir = join(output, folder);
  await mkdir(dir, { recursive: true });
  await target.screenshot({ path: join(dir, file + ".png"), animations: "disabled" });
}

const bringIntoView = (locator, block = "center") =>
  locator.evaluate((el, where) => el.scrollIntoView({ block: where, behavior: "instant" }), block);
// Scroll so an element sits just under the sticky site header, clear of it in a viewport shot.
const pinBelowHeader = locator => locator.evaluate(el => {
  const header = document.querySelector(".head")?.getBoundingClientRect().height ?? 0;
  window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - header - 12, behavior: "instant" });
});

async function inspect(page, lang, route, viewport) {
  const errors = [];
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", error => errors.push(error.message));
  await page.setViewportSize(viewport);
  await page.addInitScript(() => {
    window.barShifts = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.barShifts.push(entry.value);
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  const url = pathFor(lang, route);
  expect((await page.goto(url)).status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
  await expect(page.locator("h1")).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  return async () => {
    const layout = await page.evaluate(() => ({
      cls: window.barShifts.reduce((total, shift) => total + shift, 0),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      footers: document.querySelectorAll("footer").length,
    }));
    expect.soft(layout, url).toEqual({ cls: 0, overflow: 0, footers: 1 });
    expect.soft(errors, url).toEqual([]);
  };
}

// Geometry: a box with the distance from each side to its content, so a row's first and last
// children can be checked against its inner edges whatever the padding is.
const rect = locator => locator.evaluate(el => {
  const { x, y, width, height, right, bottom } = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  return { x, y, width, height, right, bottom,
    insetL: parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
    insetR: parseFloat(style.borderRightWidth) + parseFloat(style.paddingRight),
    insetT: parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop) };
});
const near = (actual, expected, message, tolerance = 1.5) =>
  expect(Math.abs(actual - expected), message).toBeLessThanOrEqual(tolerance);
const centered = (inner, outer, message) => near(inner.y + inner.height / 2, outer.y + outer.height / 2, message, 2);
// The row's first control sits on its left inner edge and its last on its right one.
const hugsEdges = (row, first, last, message) => {
  near(first.x, row.x + row.insetL, `${message}: first control on the left edge`);
  near(last.right, row.right - row.insetR, `${message}: last control on the right edge`);
};
// How many lines an element's own content is broken into.
const lines = locator => locator.evaluate(el => {
  const range = document.createRange();
  range.selectNodeContents(el);
  const tops = [...range.getClientRects()].filter(box => box.width > 0).map(box => Math.round(box.top / 4));
  return new Set(tops).size;
});
const shortUrl = url => url.split("/").filter(Boolean).slice(-2).join("/");

// ---- generator export toolbar ----------------------------------------------------------------

const zoneChecks = async (page, lang, viewport) => {
  const panel = page.locator(".vfx-export");
  const body = panel.locator(".vfx-export-body");
  const zones = panel.locator(".vfx-zone");
  await expect(zones).toHaveCount(3);
  expect((await panel.locator(".vfx-zone-label").allTextContents()).map(text => text.trim())).toEqual(
    await Promise.all(["zoneImage", "zoneEngine", "zoneShare"].map(key => label(lang, key))));
  await expect(panel.locator(".vfx-status-idle")).toHaveText(await label(lang, "cc0"));
  const [bodyBox, zoneBoxes] = await Promise.all([rect(body), Promise.all([0, 1, 2].map(index => rect(zones.nth(index))))]);
  if (viewport.width >= 1024) {
    // one row: the image, engine and share zones run from the panel's left edge to its right edge
    for (const zone of zoneBoxes) near(zone.y, bodyBox.y, "every zone starts the row");
    near(zoneBoxes[0].x, bodyBox.x, "the image zone opens the row");
    near(zoneBoxes[2].right, bodyBox.right, "the share zone closes the row");
    near((await rect(panel.locator("#vfx-sheet-spec"))).right, zoneBoxes[2].right - zoneBoxes[2].insetR, "the readout ends over the share controls");
    near((await rect(panel.locator(".vfx-pane-head h2"))).x, zoneBoxes[0].x + zoneBoxes[0].insetL, "the heading starts over the image controls");
  } else if (viewport.width >= 880) {
    // two by two: share moves under image and the status strip under engine
    near(zoneBoxes[1].y, zoneBoxes[0].y, "image and engine share the first row");
    near(zoneBoxes[1].right, bodyBox.right, "engine closes the first row");
    near(zoneBoxes[2].x, bodyBox.x, "share opens the second row");
    expect(zoneBoxes[2].y).toBeGreaterThanOrEqual(zoneBoxes[0].bottom - 1);
    near((await rect(panel.locator(".vfx-export-status"))).right, bodyBox.right, "the status strip closes the second row");
  } else {
    // stacked: every zone spans the panel
    for (const [index, zone] of zoneBoxes.entries()) {
      near(zone.x, bodyBox.x, `zone ${index + 1} opens the panel`);
      near(zone.right, bodyBox.right, `zone ${index + 1} closes the panel`);
      if (index) expect(zone.y).toBeGreaterThanOrEqual(zoneBoxes[index - 1].bottom - 1);
    }
  }
  // Each zone is filled from its own left edge to its right edge, at every width.
  const firsts = ['[data-export="png"]', '[data-export="godot"]', "#vfx-share"];
  const lasts = [".vfx-toggle", '[data-export="phaser"]', "#vfx-share"];
  for (const index of [0, 1, 2]) {
    const zone = zones.nth(index);
    hugsEdges(await rect(zone), await rect(zone.locator(firsts[index])), await rect(zone.locator(lasts[index])),
      `zone ${index + 1} at ${viewport.width}`);
  }
  // No label wraps and nothing is clipped.
  const controls = panel.locator("[data-export], #vfx-share span, .vfx-toggle span");
  for (const control of await controls.all()) {
    const text = (await control.textContent()).trim();
    expect(await lines(control), `${lang} ${viewport.width}: "${text}" stays on one line`).toBe(1);
  }
  for (const zone of await zones.all()) {
    expect(await zone.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `${lang} ${viewport.width}: a zone is clipped`).toBe(true);
  }
  expect(await panel.locator("#vfx-sheet-spec").evaluate(el => getComputedStyle(el).fontVariantNumeric)).toBe("tabular-nums");
  return { panel, body, panelBox: await rect(panel), bodyBox };
};

for (const viewport of [...viewports, middle]) for (const lang of ["zh", "en"]) {
  test(`export toolbar ${viewport.width} ${lang}`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const check = await inspect(page, lang, "vfx-generator/", viewport);
    const { panel, body, bodyBox } = await zoneChecks(page, lang, viewport);

    // The resting toolbar, before anything is pressed.
    const name = nameFor(lang, "vfx-generator/");
    const folder = folderFor(viewport);
    await captureCrop(page, panel, folder, `${name}-export`);
    if (viewports.includes(viewport)) {
      await bringIntoView(panel);
      await capture(page, folder, `${name}-export-context`);
      await check();
      await scrollFullPage(page);
      await capture(page, folder, `${name}-full`, true);
      await check();
    }

    // Sharing answers on the button and in the status strip, and moves nothing.
    const share = page.locator("#vfx-share");
    const status = page.locator("#vfx-status");
    await expect(status).toBeEmpty();
    await share.click();
    await expect(share).toHaveAttribute("data-copied", "");
    await expect(status).toHaveAttribute("data-tone", "ok");
    await expect(status).toHaveText(await label(lang, "copied"));
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
    await expect(panel.locator(".vfx-status-idle")).toBeHidden();
    near((await rect(body)).height, bodyBox.height, "the status line keeps the panel's height");
    if (viewports.includes(viewport)) {
      // the feedback on the trigger and in the strip, caught while it shows
      await bringIntoView(panel);
      await captureElement(panel, folder, `${name}-export-copied`);
    }
    await expect(share).not.toHaveAttribute("data-copied", "", { timeout: 5000 });

    // So does a real export.
    const [png] = await Promise.all([page.waitForEvent("download"), page.locator('[data-export="png"]').click()]);
    expect(png.suggestedFilename()).toMatch(/\.png$/);
    await expect(status).toHaveAttribute("data-tone", "ok");
    near((await rect(body)).height, bodyBox.height, "the export message keeps the panel's height");

    // The dark-background pill is a label for its checkbox and shows the checked state —
    // and keeps showing it while the pointer rests on it.
    const toggle = page.locator(".vfx-toggle");
    const checkbox = page.locator("#vfx-dark-gif");
    const token = name => page.evaluate(variable => {
      const probe = document.createElement("span");
      probe.style.color = `var(${variable})`;
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    }, name);
    const colors = () => toggle.evaluate(el => [getComputedStyle(el).borderTopColor, getComputedStyle(el).color]);
    const [line, dim, text, accent] = await Promise.all(["--line", "--dim", "--text", "--acc2"].map(token));
    const resting = await colors();
    expect(resting).toEqual([line, dim]);
    await toggle.click();
    await expect(checkbox).toBeChecked();
    await expect(toggle).toHaveCSS("border-top-color", accent);
    await expect(toggle).toHaveCSS("color", accent);
    await page.mouse.move(0, 0);
    await expect(toggle).toHaveCSS("color", accent);
    await toggle.click();
    await expect(checkbox).not.toBeChecked();
    await expect(toggle).toHaveCSS("border-top-color", accent);
    await expect(toggle).toHaveCSS("color", text);
    await page.mouse.move(0, 0);
    await expect(toggle).toHaveCSS("border-top-color", resting[0]);
    await expect(toggle).toHaveCSS("color", resting[1]);
    await check();
  });
}

for (const viewport of [desktop, mobile]) {
  test(`export toolbar ${viewport.width} keeps every language on one line`, async ({ page }) => {
    for (const lang of ["en", "zh", "ja", "ko", "es"]) {
      const check = await inspect(page, lang, "vfx-generator/", viewport);
      await zoneChecks(page, lang, viewport);
      await check();
    }
  });
}

// ---- template action bar ----------------------------------------------------------------------

const actionRuns = [["zh", desktop], ["zh", tablet], ["zh", mobile], ["en", desktop], ["en", mobile]];
for (const [lang, viewport] of actionRuns) {
  test(`template action bar ${viewport.width} ${lang}`, async ({ page }) => {
    const check = await inspect(page, lang, "templates/upgrade-draft/", viewport);
    const bar = page.locator(".action-bar.draft-bar");
    const download = bar.locator("[data-draft-download]");
    const more = bar.locator(".action-bar-more");
    await expect(download).toHaveAttribute("href", new RegExp(`upgrade-draft\\.${lang}\\.html$`));
    await expect(bar.locator(".action-fact")).toHaveCount(3);
    await expect(bar.locator(".action-fact-license")).toHaveText("CC0");
    const [barBox, factsBox, downloadBox, moreBox] = await Promise.all([
      rect(bar), rect(bar.locator(".action-bar-facts")), rect(download), rect(more)]);
    hugsEdges(barBox, factsBox, moreBox, `action bar at ${viewport.width}`);
    if (viewport.width >= 640) {
      for (const box of [factsBox, downloadBox, moreBox]) centered(box, barBox, "licence, download and way back share a row");
      expect(downloadBox.x).toBeGreaterThan(factsBox.right);
      expect(moreBox.x).toBeGreaterThan(downloadBox.right);
    } else {
      // two rows: the licence chips, then the download on the left and the way back on the right
      expect(downloadBox.y).toBeGreaterThanOrEqual(factsBox.bottom - 1);
      centered(downloadBox, moreBox, "download and way back share the second row");
      near(downloadBox.x, barBox.x + barBox.insetL, "the download starts on the left edge");
      near(moreBox.right, barBox.right - barBox.insetR, "the way back ends on the right edge");
    }
    // The download still delivers the single-file demo in the reader's language.
    const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
    expect(file.suggestedFilename()).toBe(`upgrade-draft.${lang}.html`);
    await expect(more).toHaveAttribute("href", pathFor(lang, "templates/"));

    const name = nameFor(lang, "templates/upgrade-draft/");
    const folder = folderFor(viewport);
    await captureCrop(page, bar, folder, `${name}-bar`);
    await bringIntoView(bar, "end");
    await capture(page, folder, `${name}-bar-context`);
    await check();
    await scrollFullPage(page);
    await capture(page, folder, `${name}-full`, true);
    await check();
    // and the way back leads to the template index
    await more.click();
    await expect(page).toHaveURL(new RegExp(`${pathFor(lang, "templates/")}$`));
    await expect(page.locator("h1")).toHaveCount(1);
  });
}

// ---- prop closing cards -----------------------------------------------------------------------

const propRuns = [
  [desktop, "zh", props], [tablet, "zh", ["chest-wood", "knight-shield"]], [mobile, "zh", ["chest-wood", "knight-shield"]],
  [desktop, "en", ["chest-wood", "knight-shield"]], [mobile, "en", ["chest-wood"]],
];
for (const [viewport, lang, ids] of propRuns) for (const prop of ids) {
  test(`prop closing cards ${viewport.width} ${lang} ${prop}`, async ({ page }) => {
    const check = await inspect(page, lang, `free-assets/${prop}/`, viewport);
    const duo = page.locator(".prop-duo");
    const ready = duo.locator("[data-prop-ready]");
    const pairs = duo.locator("[data-prop-pairs]");
    await expect(duo.locator(":scope > *")).toHaveCount(2);
    await expect(pairs.locator("h2")).toHaveCount(1);
    // the six-view workbench above is untouched and still answers
    const workbench = page.locator("[data-workbench]");
    await expect(workbench).toHaveCount(1);
    await expect(workbench.locator(".game-view-tile")).toHaveCount(6);
    await expect(workbench.locator("[data-view-mode]")).toHaveCount(2);
    await workbench.locator(".game-view-tile").nth(1).click();
    await expect(workbench.locator(".game-view-tile").nth(1)).toHaveAttribute("aria-pressed", "true");
    await expect(workbench.locator(".game-view-tile").nth(0)).toHaveAttribute("aria-pressed", "false");
    await workbench.locator('.game-view-tile[aria-pressed="true"]').click();
    expect((await rect(workbench)).bottom).toBeLessThanOrEqual((await rect(duo)).y);
    if (prop !== "chest-wood") await expect(page.locator("a[data-bytes]")).toHaveCount(5);
    const [duoBox, readyBox, pairsBox] = await Promise.all([rect(duo), rect(ready), rect(pairs)]);
    if (viewport.width > 860) {
      centered(readyBox, pairsBox, "quick grabs and pairings share a row");
      near(readyBox.height, pairsBox.height, "and a height");
      near(readyBox.x, duoBox.x, "quick grabs open the row");
      near(pairsBox.right, duoBox.right, "pairings close the row");
      expect(pairsBox.x).toBeGreaterThan(readyBox.right);
    } else {
      for (const box of [readyBox, pairsBox]) {
        near(box.x, duoBox.x, "a stacked card opens the row");
        near(box.right, duoBox.right, "a stacked card closes the row");
      }
      expect(pairsBox.y).toBeGreaterThanOrEqual(readyBox.bottom - 1);
    }
    // Three quick grabs fill their card from edge to edge, each with a name and a size.
    const tiles = ready.locator(".prop-ready-file");
    await expect(tiles).toHaveCount(3);
    hugsEdges(await rect(ready), await rect(tiles.first()), await rect(tiles.last()), `quick grabs at ${viewport.width}`);
    for (const tile of await tiles.all()) {
      await expect(tile).toHaveAttribute("download", "");
      await expect(tile.locator(".name")).not.toBeEmpty();
      await expect(tile.locator(".prop-bytes")).not.toBeEmpty();
      expect((await tile.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
    // The readout is the sheet's own size, read from its PNG header.
    const sheet = await tiles.first().getAttribute("href");
    const png = await readFile(`public${sheet}`);
    const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    expect(height, `${prop}: one row of 64px frames`).toBe(64);
    expect(width % 64, `${prop}: whole frames`).toBe(0);
    await expect(ready.locator(".prop-ready-spec")).toHaveText(`${width} × ${height} px · ${width / 64} × ${height / 64}`);
    // The card shows the sheet it hands out, at the size the readout names.
    const preview = ready.locator("img.prop-ready-sheet");
    await preview.scrollIntoViewIfNeeded();
    await expect.poll(() => preview.evaluate(el => el.naturalWidth)).toBe(width);
    expect(await preview.evaluate(el => el.naturalHeight)).toBe(height);
    expect(await preview.getAttribute("src")).toBe(sheet);
    expect(await ready.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `${prop}: the preview stays inside its card`).toBe(true);

    // The pairings are chips under their one heading, filling their card.
    const chips = pairs.locator("ul > li > a");
    expect(await chips.count()).toBeGreaterThanOrEqual(2);
    hugsEdges(await rect(pairs), await rect(chips.first()), await rect(chips.last()), `pairings at ${viewport.width}`);
    for (const chip of await chips.all()) {
      await expect(chip.locator(".prop-pair-arrow")).toHaveAttribute("aria-hidden", "true");
      expect((await chip.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
    // Every link in the row answers 200 directly: no redirect on the way.
    const hrefs = await duo.locator("a").evaluateAll(links => [...new Set(links.map(a => a.getAttribute("href")))]);
    for (const href of hrefs) {
      const response = await page.request.get(new URL(href, page.url()).href, { maxRedirects: 0 });
      expect(response.status(), `${prop}: ${shortUrl(href)}`).toBe(200);
    }

    const name = nameFor(lang, `free-assets/${prop}/`);
    const folder = folderFor(viewport);
    await captureCrop(page, duo, folder, `${name}-cards`);
    await bringIntoView(duo, "end");
    await capture(page, folder, `${name}-lower`);
    await check();
    if (["chest-wood", "knight-shield"].includes(prop)) {
      await scrollFullPage(page);
      await capture(page, folder, `${name}-full`, true);
      await check();
    }
  });
}

// ---- lab code cards ---------------------------------------------------------------------------

for (const [route, viewport] of [["damage-numbers/", desktop], ["dash-ghost/", desktop], ["damage-numbers/", mobile]]) {
  test(`lab code card ${viewport.width} zh ${route}`, async ({ page }) => {
    const check = await inspect(page, "zh", route, viewport);
    const card = page.locator(".lab-code");
    const head = card.locator(".lab-code-head");
    const next = head.locator(".lab-code-next");
    await expect(head.locator("[data-engine] option")).toHaveCount(3);
    await expect(card.locator("[data-snippet]")).not.toBeEmpty();
    await expect(page.locator("main > .catalog-cta")).toHaveCount(0);
    const [headBox, titleBox, actionsBox, nextBox] = await Promise.all([
      rect(head), rect(head.locator("h2")), rect(head.locator(".lab-actions")), rect(next)]);
    near(titleBox.x, headBox.x + headBox.insetL, "the title starts the row");
    near(nextBox.right, headBox.right - headBox.insetR, "the next lab ends the row");
    if (viewport.width > 700) {
      for (const box of [titleBox, actionsBox, nextBox]) centered(box, headBox, "title, tools and next lab share a row");
      expect(nextBox.x).toBeGreaterThan(actionsBox.right);
    } else {
      expect(nextBox.y).toBeGreaterThanOrEqual(actionsBox.bottom - 1);
      near(nextBox.x, headBox.x + headBox.insetL, "the next lab starts the second row");
    }
    await expect(next).toHaveAttribute("href", pathFor("zh", "game-feel/"));

    const name = nameFor("zh", route);
    const folder = folderFor(viewport);
    await captureCrop(page, card, folder, `${name}-code`);
    await bringIntoView(card, "end");
    await capture(page, folder, `${name}-code-context`);
    await check();
    if (viewport === desktop) {
      await scrollFullPage(page);
      await capture(page, folder, `${name}-full`, true);
      await check();
    }

    // Copying confirms inside the row without moving it.
    const height = (await rect(head)).height;
    await head.locator("[data-copy-code]").click();
    await expect(head.locator("[data-copy-status]")).not.toBeEmpty();
    near((await rect(head)).height, height, "the confirmation keeps the row's height");
    // And the engine menu still swaps the snippet.
    const snippet = card.locator("[data-snippet]");
    const first = await snippet.textContent();
    await head.locator("[data-engine]").selectOption("unity");
    await expect(snippet).not.toHaveText(first ?? "");
    await check();
  });
}

// ---- weapon-switch disclosure ----------------------------------------------------------------

for (const viewport of [desktop, mobile]) {
  test(`weapon-switch disclosure ${viewport.width} zh`, async ({ page }) => {
    const check = await inspect(page, "zh", "weapon-switch/", viewport);
    const details = page.locator(".swap-advanced");
    const summary = details.locator(":scope > summary");
    await expect(summary).not.toBeEmpty();
    const [panelBox, summaryBox] = await Promise.all([rect(details), rect(summary)]);
    near(summaryBox.x, panelBox.x + panelBox.insetL, "the disclosure starts its panel");
    near(summaryBox.right, panelBox.right - panelBox.insetR, "and spans it to the far edge");
    expect(summaryBox.height).toBeGreaterThanOrEqual(44);
    const chevron = () => summary.evaluate(el => ({
      content: getComputedStyle(el, "::after").content,
      turn: getComputedStyle(el, "::after").transform,
      marker: getComputedStyle(el).listStyleType,
    }));
    const closed = await chevron();
    expect(closed.content, "the disclosure carries a chevron").not.toBe("none");
    expect(closed.marker, "and no list marker").toBe("none");
    await summary.click();
    await expect(details).toHaveJSProperty("open", true);
    await expect(page.locator("#swap-advanced-fields")).toBeVisible();
    expect((await chevron()).turn, "the chevron turns when open").not.toBe(closed.turn);

    const name = nameFor("zh", "weapon-switch/");
    const folder = folderFor(viewport);
    await bringIntoView(details, "end");
    await capture(page, folder, `${name}-disclosure`);
    await check();
    await summary.press("Enter");
    await expect(details).toHaveJSProperty("open", false);
    await expect(page.locator("#swap-advanced-fields")).toBeHidden();
    if (viewport === desktop) {
      await scrollFullPage(page);
      await capture(page, folder, `${name}-full`, true);
      await check();
    }
  });
}

// ---- text-fit export header and hookup notes --------------------------------------------------

for (const viewport of [desktop, mobile]) {
  test(`text-fit export header and hookup notes ${viewport.width} zh`, async ({ page }) => {
    const check = await inspect(page, "zh", "text-fit/", viewport);
    await expect(page.locator("#tf-mode option")).not.toHaveCount(0);
    const header = page.locator(".tf-export-header");
    const [headerBox, titleBox, modeBox, selectBox] = await Promise.all([
      rect(header), rect(header.locator("h2")), rect(header.locator("label")), rect(header.locator("select"))]);
    hugsEdges(headerBox, titleBox, modeBox, `export header at ${viewport.width}`);
    near(selectBox.right, headerBox.right - headerBox.insetR, "the mode menu ends on the right edge");
    if (viewport.width > 690) centered(titleBox, modeBox, "heading and mode menu share a row");
    else expect(modeBox.y).toBeGreaterThanOrEqual(titleBox.bottom - 1);
    const hookup = page.locator(".tf-hookup");
    const [hookupBox, textBox, listBox] = await Promise.all([rect(hookup), rect(hookup.locator("p")), rect(hookup.locator("ul"))]);
    near(textBox.x, hookupBox.x + hookupBox.insetL, "the intro starts on the left");
    if (viewport.width > 690) {
      // two columns: the intro keeps the left, the link groups line up on the right
      expect(listBox.x).toBeGreaterThan(textBox.right);
      near(listBox.right, hookupBox.right - hookupBox.insetR, "the link groups end on the right");
      // the list's own margin is gone; only the first item's 6px remains
      near(listBox.y, hookupBox.y + hookupBox.insetT, "and start at the top of the section", 8);
    } else {
      near(listBox.x, hookupBox.x + hookupBox.insetL, "the link groups stack under the intro");
      expect(listBox.y).toBeGreaterThanOrEqual(textBox.bottom - 1);
    }

    const name = nameFor("zh", "text-fit/");
    const folder = folderFor(viewport);
    await captureCrop(page, header, folder, `${name}-export-header`);
    await pinBelowHeader(header);
    await capture(page, folder, `${name}-export-header-context`);
    await captureCrop(page, hookup, folder, `${name}-hookup`);
    await bringIntoView(hookup, "end");
    await capture(page, folder, `${name}-hookup-context`);
    await check();
    await scrollFullPage(page);
    await capture(page, folder, `${name}-full`, true);
    await check();
  });
}

// ---- template heroes --------------------------------------------------------------------------

// The actions take their row, so the badges close it at the right edge; on wide screens the
// lede opens that row, below 1080px it takes the row of its own and the actions open this one.
const heroChecks = async (page, viewport) => {
  const hero = page.locator(".tpl-demo-hero");
  await expect(hero).toHaveCount(1);
  const [heroBox, ledeBox, actionsBox, badgesBox] = await Promise.all([
    rect(hero), rect(hero.locator(".lede")), rect(hero.locator(".tpl-hero-actions")), rect(hero.locator(".tpl-badges"))]);
  near(badgesBox.right, heroBox.right - heroBox.insetR, `the badges close the hero row at ${viewport.width}`);
  centered(actionsBox, badgesBox, "actions and badges share a row");
  expect(badgesBox.x - actionsBox.right, "no gap opens between the actions and the badges").toBeLessThanOrEqual(14);
  const sharesRow = Math.abs(ledeBox.y + ledeBox.height / 2 - (badgesBox.y + badgesBox.height / 2)) < ledeBox.height;
  const opener = sharesRow ? ledeBox : actionsBox;
  near(opener.x, heroBox.x + heroBox.insetL, "the row opens on the left edge");
  if (sharesRow) expect(actionsBox.x).toBeGreaterThanOrEqual(ledeBox.right - 1);
};

test("gacha hero and developer disclosure 1440 zh", async ({ page }) => {
  const check = await inspect(page, "zh", "templates/gacha/", desktop);
  await heroChecks(page, desktop);
  await expect(page.locator(".tpl-demo-hero .tpl-hero-actions a").first()).toHaveAttribute("href", "/downloads/gacha.html");
  await expect(page.locator(".tpl-demo-hero .tpl-hero-actions a").first()).toHaveAttribute("download", "");
  const lab = page.locator("#gx-developer .gx-lab");
  const summary = lab.locator(":scope > summary");
  await expect(summary).not.toBeEmpty();
  expect(await summary.evaluate(el => getComputedStyle(el, "::after").content), "the disclosure carries a chevron").not.toBe("none");
  await summary.click();
  await expect(lab).toHaveJSProperty("open", true);

  const name = nameFor("zh", "templates/gacha/");
  const folder = folderFor(desktop);
  await captureCrop(page, page.locator(".tpl-demo-hero"), folder, `${name}-hero`);
  await bringIntoView(lab, "center");
  await capture(page, folder, `${name}-developer`);
  await check();
  await scrollFullPage(page);
  await capture(page, folder, `${name}-full`, true);
  await check();
  await summary.press("Enter");
  await expect(lab).toHaveJSProperty("open", false);
});

test("save-load and settlement heroes 1440 zh", async ({ page }) => {
  for (const route of ["templates/save-load/", "templates/settlement/"]) {
    const check = await inspect(page, "zh", route, desktop);
    await heroChecks(page, desktop);
    const name = nameFor("zh", route);
    const folder = folderFor(desktop);
    await captureCrop(page, page.locator(".tpl-demo-hero"), folder, `${name}-hero`);
    await check();
    await scrollFullPage(page);
    await capture(page, folder, `${name}-full`, true);
    await check();
  }
});

// ---- found along the way ----------------------------------------------------------------------

test("audio envelope gain slider reads as a percentage and follows input 1440 zh", async ({ page }) => {
  const check = await inspect(page, "zh", "audio-envelope/", desktop);
  const gain = page.locator("#lab-gain");
  const readout = page.locator("output[for=lab-gain]");
  await expect(gain).toHaveJSProperty("tagName", "INPUT");
  await expect(readout).toHaveText("16%");
  await expect(gain).toHaveAttribute("aria-valuetext", "16%");
  await gain.fill("0.3");
  await expect(readout).toHaveText("30%");
  await expect(gain).toHaveAttribute("aria-valuetext", "30%");
  await check();
});
