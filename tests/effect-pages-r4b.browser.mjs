// R4-B browser verification: the 244 effect landing pages (with and without JavaScript) and the
// library's batch export. Start `vite preview` first.
//   PLAYWRIGHT_MODULE   a Playwright install (bare name or path to its index.js)
//   PLAYWRIGHT_CHANNEL  browser channel, e.g. "chrome" to use the system Chrome
//   TEST_URL            default http://127.0.0.1:4173 · SCREENSHOT_DIR · ARTIFACT_DIR (the ZIPs)
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { PAL } from "pixelfx";
import { pngChunks } from "./png-chunks.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").then((m) => (m.chromium ? m : m.default));
const { chromium } = pw;
const site = process.env.TEST_URL || "http://127.0.0.1:4173";
const screenshots = process.env.SCREENSHOT_DIR;
const artifacts = process.env.ARTIFACT_DIR;
if (screenshots) await mkdir(screenshots, { recursive: true });
if (artifacts) await mkdir(artifacts, {recursive: true});
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
const decode = (bytes) => new TextDecoder().decode(bytes);

try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const mobile = viewport.width < 500;
    const label = `${viewport.width}x${viewport.height}`;
    const errors = { console: [], page: [] };
    const context = await browser.newContext({
      viewport, isMobile: mobile, hasTouch: mobile, acceptDownloads: true, locale: "en-US", reducedMotion: "reduce",
    });
    context.on("page", (p) => {
      p.on("console", (m) => { if (m.type() === "error") errors.console.push(m.text()); });
      p.on("pageerror", (err) => errors.page.push(err.message));
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    let assertions = 0;
    async function check(name, body) {
      await body();
      assertions++;
      console.log(`PASS ${label} ${name}`);
    }
    const press = (selector) => (mobile ? page.locator(selector).first().tap() : page.locator(selector).first().click());
    const text = (selector) => page.locator(selector).innerText();
    async function open(path, selector) {
      const response = await page.goto(site + path);
      assert.equal(response.status(), 200, path);
      if (selector) await page.locator(selector).first().waitFor();
    }
    async function noOverflow(name) {
      const [width, inner] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      check(`${name} has no horizontal overflow`, () => assert.ok(width <= inner, `${width}px > ${inner}px`));
    }
    async function shot(name, options = {}) {
      if (!screenshots) return;
      if (options.fullPage) {
        // walk the page once so lazy preview cards below the fold are loaded before the capture
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 700) {
            scrollTo(0, y);
            await new Promise((resolve) => setTimeout(resolve, 80));
          }
          scrollTo(0, 0);
          await Promise.all([...document.images].filter((img) => !img.complete).map((img) => img.decode().catch(() => {})));
        });
      }
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.screenshot({ path: join(screenshots, `${label}-${name}.png`), ...options });
    }
    const jsonLd = () => page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => JSON.parse(s.textContent)).map((x) => x["@type"]));

    // ---- landing page, JavaScript on: the live preview replaces the still only once it has a frame
    await open("/effects/fireball/", "canvas.fxp-live:not([hidden])");
    await check("landing: live canvas replaced the still", async () => {
      assert.equal(await page.locator("canvas.fxp-live:not([hidden])").count(), 1);
      assert.equal(await page.locator(".fxp-still").isHidden(), true);
    });
    await check("landing: one H1, breadcrumb category, caption with real numbers", async () => {
      assert.equal(await page.locator("h1").count(), 1);
      assert.equal(await page.locator("h1").innerText(), "Fireball — Free Pixel Art Effect & Sprite Sheet");
      assert.match(await text(".fxp-crumbs"), /Home\s+Effects\s+Fire\s+Fireball/);
      assert.match(await text(".fxp-caption"), /Playing live · 136 × 56 px · 36 frames · 30 fps · seamless loop/);
      assert.equal(await page.locator('nav.nav a[href="/effects/"]').getAttribute("aria-current"), "page");
    });
    await check("landing: spec card states the module's facts", async () => {
      const spec = await text(".fxp-spec");
      for (const fact of ["136 × 56 px", "36", "30 fps (33 ms per frame)", "1.2 s per cycle", "544 × 504 px transparent PNG", "4 × 9 cells of 136 × 56 px", "none — the grid is full", "(112, 28) px from the top-left corner", "Fire"])
        assert.ok(spec.includes(fact), `spec card lacks "${fact}"`);
      assert.equal(await page.locator(".fxp-ramp li").count(), 9);
      assert.equal(await page.locator(".fxp-ramp li").first().innerText(), "#4a1712");
      for (const tag of ["fire", "fireball", "projectile", "loop"]) assert.ok((await text(".fxp-tags")).includes(tag));
    });
    await check("landing: CTA opens the editor, quick looks carry R3 look links", async () => {
      assert.equal(await page.locator(".fxp-cta").getAttribute("href"), "/editor/?fx=fire%2Ffireball");
      const looks = await page.locator(".fxp-look-links a").evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute("href")]));
      assert.deepEqual(looks[0], ["Default colors", "/editor/?fx=fire%2Ffireball"]);
      assert.ok(looks.some(([t, h]) => t === "ice" && h === "/editor/?fx=fire%2Ffireball&pal=ice"));
      assert.ok(looks.some(([t, h]) => t === "toxic" && h === "/editor/?fx=fire%2Ffireball&pal=poison"));
      assert.ok(looks.length >= 4);
    });
    await check("landing: engine guide carries the real grid in all three engines", async () => {
      const guide = await text(".fxp-engines");
      for (const fact of ["Godot 4", "Phaser 3", "Unity", "36 AtlasTexture frames", "generateFrameNames", "end: 35", "frameRate: 30", "repeat: -1", "Grid By Cell Size: 136 x 56  (4 columns x 9 rows)", "Pivot: 0.824, 0.500"])
        assert.ok(guide.includes(fact), `guide lacks "${fact}"`);
    });
    await check("landing: FAQ answers carry the numbers, license is MIT", async () => {
      const faq = await page.locator(".fxp-faq").textContent(); // the answers sit inside closed <details>
      assert.equal(await page.locator(".fxp-faq details").count(), 5);
      for (const fact of ["36 frames at 30 fps", "1.2 s", "544 × 504 px", "MIT", "27 preset ramps"]) assert.ok(faq.includes(fact), `FAQ lacks "${fact}"`);
      assert.equal(await page.locator('.fxp-license a[href$="/licenses/pixelfx-LICENSE.txt"]').count(), 1);
    });
    await check("landing: related links stay in the category and lead to real pages", async () => {
      const hrefs = await page.locator(".fxp-related .fxp-card").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      assert.equal(hrefs.length, 6);
      for (const href of hrefs) assert.match(href, /^\/effects\/[a-z0-9-]+\/$/);
      assert.match(await page.locator(".fxp-more a").first().getAttribute("href"), /^\/effects\/#fire$/);
      for (const src of await page.locator(".fxp-related img").evaluateAll((imgs) => imgs.map((i) => i.getAttribute("src"))))
        assert.equal((await context.request.get(site + src)).status(), 200);
    });
    await check("landing: head metadata, canonical, hreflang and JSON-LD", async () => {
      assert.equal(await page.title(), "Fireball — Free Pixel Art Fire Effect & Sprite Sheet | PixJuice");
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://pixjuice.knowhy.net/effects/fireball/");
      assert.equal(await page.locator('link[rel="canonical"]').count(), 1);
      const alternates = await page.locator("link[hreflang]").evaluateAll((ls) => ls.map((l) => [l.getAttribute("hreflang"), l.getAttribute("href")]));
      assert.deepEqual(alternates, [
        ["en", "https://pixjuice.knowhy.net/effects/fireball/"],
        ["zh", "https://pixjuice.knowhy.net/zh/effects/fireball/"],
        ["x-default", "https://pixjuice.knowhy.net/effects/fireball/"],
      ]);
      assert.equal(await page.locator('meta[property="og:image"]').getAttribute("content"), "https://pixjuice.knowhy.net/previews/fx/fireball.png");
      assert.equal(await page.locator('meta[name="twitter:card"]').getAttribute("content"), "summary_large_image");
      assert.equal((await page.locator('meta[name="description"]').getAttribute("content")).includes("{"), false);
      assert.deepEqual(await jsonLd(), ["CreativeWork", "BreadcrumbList", "FAQPage"]);
      const faq = await page.evaluate(() => JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent).find((x) => x["@type"] === "FAQPage").mainEntity);
      assert.equal(faq.length, 5);
      assert.ok(faq[0].acceptedAnswer.text.includes("36 frames at 30 fps"));
    });
    await noOverflow("landing");
    await shot("landing-top");
    await shot("landing-full", { fullPage: true });

    // ---- the Chinese edition
    await open("/zh/effects/fireball/", "canvas.fxp-live:not([hidden])");
    await check("zh landing: Chinese copy, its own canonical, same hreflang cluster", async () => {
      assert.equal(await page.locator("html").getAttribute("lang"), "zh");
      assert.equal(await page.locator("h1").innerText(), "火球 — 免费像素特效与精灵图");
      assert.match(await text(".fxp-caption"), /实时播放中 · 136 × 56 px · 36 帧 · 30 fps · 无缝循环/);
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://pixjuice.knowhy.net/zh/effects/fireball/");
      assert.equal(await page.locator(".fxp-cta").getAttribute("href"), "/zh/editor/?fx=fire%2Ffireball");
      assert.match(await text(".fxp-looks"), /编辑器快捷外观/);
      assert.match(await text(".fxp-crumbs"), /火焰/);
      assert.equal((await text(".fxp-guide")).includes("Godot 4"), true);
      assert.equal(await page.locator(".fxp-faq details").count(), 5);
      assert.deepEqual(await jsonLd(), ["CreativeWork", "BreadcrumbList", "FAQPage"]);
      assert.equal(await page.locator('nav.nav a[href="/zh/effects/"]').getAttribute("aria-current"), "page");
    });
    await noOverflow("zh landing");
    await shot("zh-landing-top");
    await shot("zh-landing-full", { fullPage: true });

    // ---- language picker: zh swaps to the twin page; a language without a landing page opens the localized editor
    await open("/effects/fireball/", "canvas.fxp-live:not([hidden])");
    await page.locator("select#lang").selectOption("zh");
    await page.waitForURL("**/zh/effects/fireball/");
    await check("language pick: 简体中文 opens the Chinese edition", () => assert.match(page.url(), /\/zh\/effects\/fireball\/$/));
    await page.locator("select#lang").selectOption("ja");
    await page.waitForURL("**/ja/editor/?fx=fire%2Ffireball");
    await check("language pick: 日本語 opens the same effect in the Japanese editor", () => assert.match(page.url(), /\/ja\/editor\/\?fx=fire%2Ffireball$/));

    // ---- no JavaScript at all: the static markup is the whole page
    const staticCtx = await browser.newContext({ viewport, javaScriptEnabled: false });
    const plain = await staticCtx.newPage();
    for (const [path, words, minimum] of [["/effects/fireball/", "words", 300], ["/zh/effects/fireball/", "han", 600]]) {
      const res = await plain.goto(site + path);
      assert.equal(res.status(), 200, path);
      await plain.locator(".fxp-still").evaluate((img) => img.decode());
      if (screenshots) await plain.screenshot({ path: join(screenshots, `${label}-nojs-${words === "han" ? "zh-" : ""}landing-full.png`), fullPage: true });
      await check(`no-JS ${path}: the preview still loads and the body carries ≥${minimum} ${words}`, async () => {
        const body = await plain.locator("body").innerText();
        const count = words === "words" ? body.split(/\s+/).filter(Boolean).length : (body.match(/[\u4e00-\u9fff]/g) ?? []).length;
        assert.ok(count >= minimum, `${count} ${words}`);
        assert.equal(await plain.locator("h1").count(), 1);
        const still = await plain.locator(".fxp-still").evaluate((img) => [img.complete, img.naturalWidth, img.naturalHeight]);
        assert.deepEqual(still.slice(0, 2), [true, 1200]);
        assert.equal(await plain.locator("canvas.fxp-live").count(), 0);
        assert.ok(await plain.locator(".fxp-cta").count() === 1);
        assert.ok(await plain.locator(".fxp-faq details").count() === 5);
        assert.ok(await plain.locator(".fxp-related .fxp-card").count() === 6);
        assert.ok(await plain.locator(".fxp-spec dt").count() >= 10);
        assert.ok(await plain.locator(".fxp-engines pre").count() === 3);
      });
    }
    const missing = await plain.goto(site + "/effects/not-an-effect/");
    await check("unknown effect slug is a 404", () => assert.equal(missing.status(), 404));
    await staticCtx.close();

    // ---- the library: Specs links, and batch export
    await open("/effects/", ".tile");
    await page.waitForTimeout(300);
    await check("library: every card links to its landing page in the active language", async () => {
      assert.equal(await page.locator(".tile-specs").count(), 244);
      assert.equal(await page.locator('.tile-specs[href="/effects/fireball/"]').count(), 1);
      assert.equal(await page.locator('.tile-specs').first().innerText(), "Specs");
      assert.equal(await page.locator(".tile-specs[lang]").count(), 0, "same language as the page: no lang attribute");
      assert.equal(await page.locator("#batch-bar").isHidden(), true);
      assert.equal(await page.locator(".tile-check").first().isVisible(), false);
    });
    // the localized libraries link their cards to an edition that exists (zh → zh, others → en)
    for (const [lang, label, href, attr] of [["zh", "规格", "/zh/effects/arrow-shot/", null], ["ja", "スペック", "/effects/arrow-shot/", "en"], ["es", "Ficha", "/effects/arrow-shot/", "en"]]) {
      await open(`/${lang}/effects/`, ".tile-specs");
      await check(`library ${lang}: Specs links point at an existing edition`, async () => {
        assert.equal(await page.locator(".tile-specs").first().innerText(), label);
        assert.equal(await page.locator(".tile-specs").first().getAttribute("href"), href);
        assert.equal(await page.locator(".tile-specs").first().getAttribute("lang"), attr);
        const prefix = href.slice(0, href.indexOf("effects/") + "effects/".length);
        assert.equal(await page.locator(`.tile-specs:not([href^="${prefix}"])`).count(), 0, "every card links to an edition that exists");
        assert.equal((await context.request.get(site + href)).status(), 200);
      });
    }
    await open("/effects/", ".tile-specs");
    const tile = (name) => page.locator("figure.tile").filter({ has: page.locator("b", { hasText: new RegExp(`^${name}$`) }) });
    await press(".tile-specs"); // the first card's link
    await page.waitForURL("**/effects/arrow-shot/");
    await check("library: the Specs link opens the landing page (not the editor)", () => assert.match(page.url(), /\/effects\/arrow-shot\/$/));

    await open("/effects/", ".tile");
    await press("#batch-toggle");
    await check("batch: the mode shows a tick on every tile and the selection bar", async () => {
      assert.equal(await page.locator("body").evaluate((b) => b.classList.contains("batch-on")), true);
      assert.equal(await page.locator("#batch-toggle").getAttribute("aria-pressed"), "true");
      assert.match(await text("#batch-count"), /^0 \/ 24 selected$/);
      assert.equal(await page.locator("#batch-open").isDisabled(), true);
      assert.equal(await tile("Fireball").locator(".tile-check").isVisible(), true);
    });
    for (const name of ["Fireball", "Campfire", "Torch"]) await tile(name).locator(".tile-check").check({ force: true });
    await check("batch: three effects ticked, export enabled", async () => {
      assert.match(await text("#batch-count"), /^3 \/ 24 selected$/);
      assert.equal(await page.locator("#batch-open").isDisabled(), false);
      assert.equal(await tile("Fireball").evaluate((f) => f.classList.contains("selected")), true);
      assert.equal(await tile("Candle").evaluate((f) => f.classList.contains("selected")), false);
    });
    // a tile click in batch mode toggles instead of opening the editor
    await tile("Candle").locator(".stage").click({ position: { x: 40, y: 60 } });
    await check("batch: clicking a tile in batch mode toggles it", async () => {
      assert.match(await text("#batch-count"), /^4 \/ 24 selected$/);
      assert.match(page.url(), /\/effects\//);
    });
    await tile("Candle").locator(".stage").click({ position: { x: 40, y: 60 } });
    await page.waitForTimeout(150);
    await shot("batch-selection");

    await press("#batch-open");
    await page.locator("#batch-dialog[open]").waitFor();
    await check("batch dialog: summary, three palette modes, fixed PNG row", async () => {
      assert.match(await text("#batch-summary"), /^3 effects/);
      assert.equal(await page.locator('#batch-dialog input[name="batch-pal"]').count(), 3);
      assert.equal(await page.locator("#batch-fmt-png").isDisabled(), true);
      assert.equal(await page.locator("#batch-fmt-png").isChecked(), true);
      assert.equal(await page.locator("#batch-preset option").count(), 27);
      assert.equal(await page.locator("#batch-personal").isDisabled(), true);
      assert.equal(await page.locator("#batch-personal").isHidden(), true);
      assert.equal(await page.locator("#batch-pal-empty").isHidden(), false);
      assert.equal(await page.locator("#batch-move-note").isHidden(), true);
    });
    await page.locator('#batch-dialog input[value="preset"]').check();
    await page.locator("#batch-preset").selectOption("ice");
    await page.locator("#batch-fmt-godot").check();
    await check("batch dialog: the chosen ramp shows as swatches, Godot 4 ticked", async () => {
      assert.equal(await page.locator("#batch-swatches i").count(), PAL.ice.length);
      assert.equal(await page.locator("#batch-swatches i").first().evaluate((i) => getComputedStyle(i).backgroundColor), "rgb(12, 20, 48)");
      assert.equal(await page.locator("#batch-fmt-aseprite").isChecked(), true);
      assert.equal(await page.locator("#batch-fmt-godot").isChecked(), true);
      assert.equal(await page.locator("#batch-fmt-phaser").isChecked(), false);
    });
    await noOverflow("batch dialog");
    await shot("batch-dialog");

    // every progress line the dialog prints while the export runs
    await page.evaluate(() => {
      window.__progress = [];
      new MutationObserver(() => document.querySelector("#batch-progress-text").textContent && window.__progress.push(document.querySelector("#batch-progress-text").textContent))
        .observe(document.querySelector("#batch-progress-text"), { childList: true, characterData: true, subtree: true });
    });
    const download = page.waitForEvent("download");
    await press("#batch-run");
    await page.waitForFunction(() => !document.querySelector("#batch-run").disabled, null, { timeout: 60000 });
    const file = await download;
    const zipPath = join(artifacts ?? "/tmp", `${label}-${file.suggestedFilename()}`);
    await file.saveAs(zipPath);
    const progress = await page.evaluate(() => window.__progress);
    await check("batch export: progress shows i / N with the current effect and frame", async () => {
      assert.ok(progress.some((l) => /^1 \/ 3 · Rendering Fireball · frame \d+ \/ 36$/.test(l)), progress.join(" | "));
      assert.ok(progress.some((l) => /^2 \/ 3 · Encoding Campfire/.test(l)), progress.join(" | "));
      assert.ok(progress.some((l) => /^3 \/ 3 · Packing the ZIP/.test(l)), progress.join(" | "));
    });
    await check("batch export: the dialog reports the download", async () => {
      assert.match(await text("#batch-status"), /^Downloaded pixjuice-batch-ice-3fx\.zip \([\d.]+ MB\) — 3 effects\.$/);
      assert.equal(await page.locator("#batch-status").evaluate((e) => e.classList.contains("ok")), true);
      assert.equal(file.suggestedFilename(), "pixjuice-batch-ice-3fx.zip");
    });
    const files = unzipSync(new Uint8Array(await readFile(zipPath)));
    await check("batch ZIP: manifest, license, README and one folder per effect with the ticked formats", async () => {
      assert.deepEqual(Object.keys(files).sort(), [
        "README.txt", "LICENSE.txt", "manifest.json",
        "campfire/pixjuice-fire-campfire.json", "campfire/pixjuice-fire-campfire.png", "campfire/pixjuice-fire-campfire.tres",
        "fireball/pixjuice-fire-fireball.json", "fireball/pixjuice-fire-fireball.png", "fireball/pixjuice-fire-fireball.tres",
        "torch/pixjuice-fire-torch.json", "torch/pixjuice-fire-torch.png", "torch/pixjuice-fire-torch.tres",
      ].sort());
      assert.ok(decode(files["LICENSE.txt"]).startsWith("MIT License\n\nCopyright (c) 2026 Patch"));
      assert.ok(decode(files["README.txt"]).includes("Palette: ice"));
      const manifest = JSON.parse(decode(files["manifest.json"]));
      assert.equal(manifest.manifest, "pixjuice-batch");
      assert.deepEqual(manifest.palette, { mode: "preset", name: "ice", ramp: PAL.ice });
      assert.deepEqual(manifest.formats, ["png", "aseprite", "godot"]);
      assert.deepEqual(manifest.effects.map((e) => e.id), ["fire/fireball", "fire/campfire", "fire/torch"]);
      const fb = manifest.effects[0];
      assert.deepEqual([fb.frames, fb.fps, fb.loop, fb.frame, fb.sheet], [36, 30, true, { width: 136, height: 56 }, { columns: 4, rows: 9, width: 544, height: 504, unusedCells: 0 }]);
      assert.deepEqual(fb.palette, { applied: PAL.ice, recolored: true, default: (await import("pixelfx/fx/fire/fireball")).meta.options.palette });
      assert.deepEqual(fb.pivot, [112, 28]);
      const png = pngChunks(Buffer.from(files["fireball/pixjuice-fire-fireball.png"]));
      assert.deepEqual([png[0].data.readUInt32BE(0), png[0].data.readUInt32BE(4)], [544, 504]);
      const ase = JSON.parse(decode(files["fireball/pixjuice-fire-fireball.json"]));
      assert.equal(ase.frames.length, 36);
      assert.deepEqual(ase.meta.pixjuice.palette, PAL.ice);
      const tres = decode(files["fireball/pixjuice-fire-fireball.tres"]);
      assert.match(tres, /path="pixjuice-fire-fireball\.png"/);
      assert.equal((tres.match(/AtlasTexture/g) ?? []).length, 36);
      assert.match(tres, /"loop": true,/);
    });
    await shot("batch-done");
    await press("#batch-cancel");
    await check("batch dialog closes", async () => assert.equal(await page.locator("#batch-dialog[open]").count(), 0));

    // ---- limit: selecting everything stops at 24 and says how many were left out
    await press("#batch-select-filtered");
    await check("batch: the limit holds at 24 and the note counts the rest", async () => {
      assert.match(await text("#batch-count"), /^24 \/ 24 selected$/);
      assert.equal(await text("#batch-note"), "One ZIP holds up to 24 effects — 220 more were not added.");
      assert.equal(await page.locator(".tile.selected").count(), 24);
    });
    await press("#batch-clear");
    await check("batch: clear empties the selection", async () => {
      assert.match(await text("#batch-count"), /^0 \/ 24 selected$/);
      assert.equal(await page.locator(".tile.selected").count(), 0);
      assert.equal(await text("#batch-note"), "");
    });

    // ---- cancel: a long export stops on request and downloads nothing
    for (const name of ["Nuke", "Level up", "Fireball throw", "Big explosion"]) await tile(name).locator(".tile-check").check({ force: true });
    await press("#batch-open");
    await page.locator("#batch-dialog[open]").waitFor();
    await press("#batch-run");
    await page.waitForFunction(() => document.querySelector("#batch-cancel").textContent === "Cancel export", null, { timeout: 10000 });
    const unexpected = page.waitForEvent("download", { timeout: 3000 }).then(() => true, () => false);
    await press("#batch-cancel");
    await page.waitForFunction(() => /Cancelled/.test(document.querySelector("#batch-status").textContent), null, { timeout: 30000 });
    await check("batch cancel: nothing downloaded, the dialog says so, controls come back", async () => {
      assert.equal(await unexpected, false);
      assert.match(await text("#batch-status"), /^Cancelled — nothing was downloaded\.$/);
      assert.equal(await page.locator("#batch-run").isDisabled(), false);
      assert.equal(await page.locator("#batch-cancel").innerText(), "Close");
      assert.equal(await page.locator("#batch-move-note").isHidden(), false);
      assert.match(await text("#batch-move-note"), /^1 of the selected are moves that keep their own colors/);
    });
    await shot("batch-cancelled");
    await press("#batch-cancel");
    await press("#batch-toggle");
    await check("batch: leaving the mode hides the ticks", async () => {
      assert.equal(await page.locator("#batch-toggle").getAttribute("aria-pressed"), "false");
      assert.equal(await page.locator(".tile-check").first().isVisible(), false);
      assert.equal(await page.locator("#batch-bar").isHidden(), true);
    });

    await check(`${label}: 0 console errors, 0 page errors`, () => assert.deepEqual(errors, { console: [], page: [] }));
    console.log(`${label}: ${assertions} named checks passed`);
    await context.close();
  }
} finally {
  await browser.close();
}
