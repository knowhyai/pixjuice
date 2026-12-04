// R8 action bars: the export toolbar, the template action bar and the prop closing cards are
// markup that the build stitches together, so their structure is checked here in Node. The
// measured layout — rows, dead space, overflow, CLS — lives in action-bars-r8.browser.spec.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { runnerImport } from "./r4b-helpers.mjs";
import { renderPixelReady } from "../scripts/lib/prop-ready.mjs";
import { renderPropPairs } from "../scripts/lib/prop-pairs.mjs";
import { dungeonProducts } from "../scripts/lib/asset-products.mjs";
import { fileSize } from "../scripts/lib/prop-cards.mjs";
import { escapeHtml, loadSiteTranslation } from "../scripts/lib/site-copy.mjs";
import { gameViewCopy } from "../src/data/game-view-copy.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const languages = ["en", "zh", "ja", "ko", "es"];
const source = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const builtPath = path => `${ROOT}dist/${path}`;
const built = path => readFileSync(builtPath(path), "utf8");

const { isPublicListing } = (await runnerImport("./src/lib/assets/manifest.ts")).module;
const manifest = JSON.parse(await readFile(new URL("../public/free-assets/manifest.json", import.meta.url), "utf8"));
const props = dungeonProducts(manifest.assets, isPublicListing);
const t = await loadSiteTranslation(languages);

// The build and the runtime both replace the whole inner content of a data-i18n element, so one
// that wraps other elements would lose them on the way to zh/ja/ko/es. Returns the keys at risk.
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
function i18nParents(html) {
  const stack = [];
  for (const [, closing, tag, attrs] of html.matchAll(/<(\/?)([a-zA-Z][^\s/>]*)([^>]*)>/g)) {
    if (closing) {
      assert.equal(stack.pop()?.tag, tag, `unbalanced <${tag}>`);
      continue;
    }
    for (const frame of stack) frame.children++;
    if (!VOID.has(tag) && !/\/\s*$/.test(attrs)) stack.push({ tag, children: 0, key: /\bdata-i18n="([^"]+)"/.exec(attrs)?.[1] });
  }
  return stack.filter(frame => frame.key && frame.children).map(frame => frame.key);
}

test("R8: the export panel is three labelled groups around the same exports, toggle and share button", () => {
  const html = source("vfx-generator/index.html");
  const panel = /<section class="vfx-panel vfx-export"[^>]*>([\s\S]*?)<\/section>/.exec(html)[1];
  const zones = [...panel.matchAll(/<div class="vfx-zone ([^"]+)" role="group" aria-labelledby="([^"]+)">/g)];
  assert.deepEqual(zones.map(([, name]) => name), ["vfx-zone-image", "vfx-zone-engine", "vfx-zone-share"]);
  for (const [, , id] of zones) assert.equal(html.split(`id="${id}"`).length - 1, 1, `${id} labels exactly one group`);
  // The five exports page.ts listens for, in reading order; the names are product names and stay as they are.
  assert.deepEqual([...panel.matchAll(/data-export="([^"]+)"/g)].map(match => match[1]), ["png", "gif", "godot", "unity", "phaser"]);
  assert.match(panel, /<label class="vfx-toggle"><input id="vfx-dark-gif" type="checkbox"> <span data-i18n="vfx\.darkGif">/);
  assert.equal(html.split('id="vfx-share"').length - 1, 1);
  assert.match(panel, /<button class="vfx-button vfx-share" type="button" id="vfx-share">[\s\S]*vfx-icon-link[\s\S]*vfx-icon-link[\s\S]*vfx-icon-check/);
  assert.match(panel, /<div class="vfx-export-status">\s*<span id="vfx-status" role="status"><\/span>/);
  assert.deepEqual(i18nParents(html), [], "translatable text sits on leaves only");
});

test("R8: the new toolbar labels exist in all five languages", () => {
  for (const key of ["vfx.zoneImage", "vfx.zoneEngine", "vfx.zoneShare", "vfx.cc0", "r2.allTemplates"]) {
    const values = languages.map(lang => t(lang, key));
    for (const [index, value] of values.entries()) assert.ok(value && value !== key, `${key} is translated in ${languages[index]}`);
    assert.equal(new Set(values).size, languages.length, `${key} says something different in each language`);
  }
});

test("R8: the built generator and template pages show the toolbar in the reader's language", { skip: !existsSync(builtPath("zh")) }, () => {
  const engines = { zh: "引擎资源包", ja: "エンジン用パック", ko: "엔진 팩", es: "Paquetes de motor" };
  for (const [lang, engine] of Object.entries(engines)) {
    const html = built(`${lang}/vfx-generator/index.html`);
    assert.ok(html.includes(`data-i18n="vfx.zoneEngine">${engine}</span>`), `${lang} zone label`);
    assert.ok(html.includes(`data-i18n="vfx.cc0">${t(lang, "vfx.cc0")}</span>`), `${lang} licence line`);
    assert.ok(html.includes(`data-i18n="vfx.zoneImage">${t(lang, "vfx.zoneImage")}</span>`), `${lang} image label`);
    assert.ok(html.includes(`data-i18n="vfx.zoneShare">${t(lang, "vfx.zoneShare")}</span>`), `${lang} share label`);
  }
  const templates = { zh: "全部游戏模板", ja: "すべてのゲームテンプレート", ko: "모든 게임 템플릿", es: "Todas las plantillas de juego" };
  for (const [lang, label] of Object.entries(templates)) {
    const html = built(`${lang}/templates/upgrade-draft/index.html`);
    assert.ok(html.includes(`<a class="site-action action-bar-more" href="/${lang}/templates/"><span data-i18n="r2.allTemplates">${label}</span>`), `${lang} way back`);
  }
  for (const lang of ["", "zh/", "ja/", "ko/", "es/"]) {
    const html = built(`${lang}vfx-generator/index.html`);
    assert.equal(html.split('class="vfx-zone ').length - 1, 3, `${lang} generator keeps its three zones`);
  }
});

test("R8: every prop closes on a quick-pack card whose readout comes from its own sheet", async () => {
  const archive = { href: "/downloads/props/unit-test.zip", bytes: 1234567 };
  for (const prop of props) for (const lang of languages) {
    const html = await renderPixelReady(prop, lang, key => t(lang, key), escapeHtml, archive);
    const label = `${prop.id} ${lang}`;
    const png = await readFile(`${ROOT}public/free-assets/${prop.sprites.pixel}`);
    const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    assert.equal(width % 64, 0, `${label}: ${width}px is a whole number of 64px frames`);
    assert.ok(html.includes(`<span class="prop-ready-spec">${width} × ${height} px · ${width / 64} × ${height / 64}</span>`), `${label} readout`);
    assert.deepEqual([...html.matchAll(/<a class="fa-file prop-ready-file" href="([^"]+)" download>/g)].map(match => match[1]),
      [`/free-assets/${prop.sprites.pixel}`, `/free-assets/${prop.icon}`, archive.href], `${label} quick grabs`);
    assert.ok(html.includes(`${escapeHtml(gameViewCopy[lang].pixel)} · 64px`), `${label} sheet name`);
    assert.ok(html.includes(`${escapeHtml(t(lang, "r2.inventoryPng"))} · 128px`), `${label} icon name`);
    // Sizes are the files' own: the chest is a product assembled from several listings and
    // has no byte counts in the manifest.
    for (const [file, part] of [[prop.sprites.pixel, "sheet"], [prop.icon, "icon"]]) {
      const { size } = await stat(`${ROOT}public/free-assets/${file}`);
      assert.ok(html.includes(`<span class="prop-bytes">${escapeHtml(fileSize(size, lang))}</span>`), `${label} ${part} size`);
    }
    assert.doesNotMatch(html, /class="prop-bytes"><\/span>/, `${label} no quick grab without a size`);
    assert.ok(html.includes(`>${escapeHtml(t(lang, "fa.downloadAll"))}</span>`), `${label} archive name`);
    assert.ok(html.includes(`>${escapeHtml(fileSize(archive.bytes, lang))}</span>`), `${label} archive size`);
    assert.ok(html.includes(`<p class="prop-ready-note">${escapeHtml(t(lang, "fa.licenseNotice"))}</p>`), `${label} licence`);
    assert.doesNotMatch(html, /data-bytes=/, `${label}: the byte readouts the R5 page counts stay at five`);
    assert.equal(html.split(' id="prop-ready-title"').length - 1, 1, `${label} heading id`);
    assert.match(html, /<section class="prop-ready" data-prop-ready aria-labelledby="prop-ready-title">/, `${label} heading link`);
    // and previews the very sheet it hands out, sized from the same header
    assert.ok(html.includes(`<img class="prop-ready-sheet" src="/free-assets/${prop.sprites.pixel}" width="${width}" height="${height}"`), `${label} preview`);
  }
});

test("R8: every pairing is a chip under a single heading", () => {
  for (const prop of props) for (const lang of languages) {
    const html = renderPropPairs(prop.id, lang, key => t(lang, key), escapeHtml);
    assert.equal(html.split("<h2>").length - 1, 1, `${prop.id} ${lang}: one pairings heading`);
    const chips = html.match(/<li><a href="[^"]+"><span>[^<]+<\/span><span class="prop-pair-arrow" aria-hidden="true">→<\/span><\/a><\/li>/g) ?? [];
    assert.ok(chips.length >= 2, `${prop.id} ${lang}: at least two pairings`);
    assert.equal(html.split("<li>").length - 1, chips.length, `${prop.id} ${lang}: nothing but chips in the list`);
    assert.doesNotMatch(html, /data-i18n=/, `${prop.id} ${lang}: copy is baked in, nothing left to replace`);
  }
});

test("R8: every built prop page closes on the two cards and every link in them resolves", { skip: !existsSync(builtPath("zh")) }, () => {
  const ids = [...new Set([...props.map(prop => prop.id), "chest-wood"])];
  for (const lang of languages) for (const id of ids) {
    const path = `${lang === "en" ? "" : lang + "/"}free-assets/${id}/`;
    const html = built(`${path}index.html`);
    const label = `${path}`;
    assert.equal(html.split('class="prop-duo"').length - 1, 1, `${label} one closing row`);
    const duo = /<div class="prop-duo">([\s\S]*?)<\/div><\/main>/.exec(html)?.[1];
    assert.ok(duo, `${label} the row closes the main column`);
    assert.match(duo, /^<section class="prop-ready"[\s\S]*<section class="prop-pairs"[\s\S]*<\/section>$/, `${label} quick grabs left, pairings right`);
    // The chest product page predates the R5 workbench and carries its readouts as spans.
    if (id !== "chest-wood") assert.equal((html.match(/data-bytes="/g) ?? []).length, 5, `${label} keeps the five byte readouts`);
    for (const [, href] of duo.matchAll(/href="([^"]+)"/g)) {
      const clean = href.split(/[?#]/)[0];
      assert.ok(href.startsWith("/"), `${label} ${href} is a root path`);
      assert.ok(existsSync(`${ROOT}dist${clean.endsWith("/") ? clean + "index.html" : clean}`), `${label} ${href} resolves`);
    }
  }
});

test("R8: the template action bar keeps its download and carries the licence and the way back", () => {
  const html = source("templates/upgrade-draft/index.html");
  const bar = /<div class="action-bar draft-bar">([\s\S]*?)<\/div>/.exec(html)?.[1];
  assert.ok(bar, "the bar under the demo frame exists");
  assert.match(bar, /<p class="action-bar-facts">\s*<span class="action-fact action-fact-license">CC0<\/span>/);
  assert.match(bar, /<span class="action-fact" data-i18n="r2\.singleFile">/);
  assert.match(bar, /<span class="action-fact" data-i18n="r2\.playable">/);
  assert.match(bar, /<a class="site-action site-action-primary action-bar-primary" data-draft-download download>/);
  assert.match(bar, /<a class="site-action action-bar-more" href="\/templates\/"><span data-i18n="r2\.allTemplates">/);
  assert.deepEqual(i18nParents(html), [], "translatable text sits on leaves only");
});

test("R8: the damage and dash code cards keep their tools and gain the way to the next lab", () => {
  for (const page of ["damage-numbers", "dash-ghost"]) {
    const html = source(`${page}/index.html`);
    const head = /<div class="lab-code-head">([\s\S]*?)<\/div>\s*<pre/.exec(html)?.[1];
    assert.ok(head, `${page}: the code card has a header row`);
    assert.match(head, /<h2 data-i18n="r2\.code">/);
    assert.match(head, /<select[^>]*\bdata-engine>/);
    assert.match(head, /<button type="button" class="btn" data-copy-code data-i18n="r2\.copy">/);
    assert.match(head, /<span data-copy-status role="status"><\/span>/);
    assert.match(head, /<a class="site-action lab-code-next" href="\/game-feel\/" data-i18n="r2\.feelH">Game Feel Lab<\/a>/);
    for (const selector of ["data-engine", "data-copy-code", "data-copy-status", "data-snippet"]) {
      assert.equal(html.split(selector).length - 1, 1, `${page}: one ${selector}`);
    }
    assert.doesNotMatch(html, /catalog-also/, `${page}: no orphaned link after the layout`);
    assert.deepEqual(i18nParents(html), [], `${page}: translatable text sits on leaves only`);
  }
});

// Found while measuring the audio envelope page: a wrapper had been given its slider's id, so
// getElementById answered with the wrapper and the slider lost its unit and its input listener.
const SKIPPED = ["node_modules", "dist", ".git", "public", "tests", "scripts", "src", "docs"];
async function pageSources(folder = "") {
  const pages = [];
  for (const entry of await readdir(join(ROOT, folder), { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIPPED.includes(entry.name)) pages.push(...await pageSources(join(folder, entry.name)));
    } else if (entry.name === "index.html") pages.push(join(folder, entry.name));
  }
  return pages;
}

test("R8: every source page gives each of its ids to one element", async () => {
  const pages = await pageSources();
  assert.ok(pages.length > 40, "the page sources were found");
  for (const path of pages) {
    const ids = [...readFileSync(join(ROOT, path), "utf8").matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
    const repeated = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    assert.deepEqual(repeated, [], `${path}: ids are unique`);
  }
});
