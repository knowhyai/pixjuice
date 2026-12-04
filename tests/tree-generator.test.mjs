import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { SPECIES_NAMES } from "@casmo/tree.js/species";
import { STYLE_NAMES } from "@casmo/tree.js";
import { renderTreePage } from "../scripts/lib/tree-page.mjs";
import { readDictionary } from "../scripts/lib/site-copy.mjs";
import { textureDir, treeTextureFiles } from "../scripts/lib/tree-textures.mjs";
import { decodeSettings, defaults, encodeSettings, species, styles } from "../src/tree-gen/settings.mjs";
import { treeCopy, treeLabels } from "../src/tree-gen/copy.mjs";
import { treeGuides } from "../src/tree-gen/guides.mjs";
import { SITE_URL } from "../src/lib/site-origin.mjs";

const locales = Object.keys(treeCopy);
const built = existsSync("dist/tree-generator/index.html");
const { vfxText } = await readDictionary("src/vfx-gen/copy.ts");
const dictionaries = Object.fromEntries(await Promise.all(locales.map(async lang => [
  lang, (await readDictionary(`src/lib/locales/${lang}.ts`)).default,
])));
const t = (lang, key) => key.startsWith("vfx.") ? vfxText(lang, key.slice(4)) :
  key.split(".").reduce((value, part) => value?.[part], dictionaries[lang]);
const source = path => readFileSync(path, "utf8");
const prefixes = locales.map(lang => lang === "en" ? "" : lang + "/");

test("tree generator round-trips share state and rejects unknown or out-of-range values", () => {
  assert.deepEqual(decodeSettings(""), defaults);
  const params = {
    ...defaults, species: "willow", seed: 4294967295, growth: 0.15, season: 0.92, mode: "3d",
    view: "iso-low-20", projection: "perspective", rotation: 3, azimuth: 128.42, elevation: -37.5, zoom: 2.231,
    style: "enchanted", pixel: "128", bare: true,
  };
  assert.deepEqual(decodeSettings(encodeSettings(params)), params);
  assert.deepEqual(decodeSettings("?style=bad&view=bad&species=bad&mode=bad&pixel=-1&projection=bad&seed=&growth=NaN&season=Inf"), defaults);
  assert.equal(decodeSettings("?growth=-9&seed=9007199254740999").growth, 0.15);
  assert.equal(decodeSettings("?growth=-9&seed=9007199254740999").seed, 4294967295);
  assert.equal(decodeSettings("?season=1.2").season, 1);
});

test("all upstream species and styles are available alongside a custom Weeping willow", () => {
  assert.deepEqual([...styles].sort(), [...STYLE_NAMES].sort());
  assert.deepEqual(species.filter(id => id !== "willow"), [...SPECIES_NAMES].sort());
  assert.equal(species.length, 29);
  for (const locale of locales) {
    for (const id of [...species, ...styles]) assert.ok(treeLabels[locale][id], locale + "/" + id);
  }
});

test("five localized static tree pages have unique IDs and complete export, guide and FAQ markup", () => {
  for (const lang of locales) {
    assert.equal(Object.keys(treeCopy[lang]).length, Object.keys(treeCopy.en).length);
    const paths = ["vfx.export", "vfx.zoneShare", "vfx.share", "nav.treeGenerator", "home.toolTreeD", "credits.treeLicense"];
    for (const key of paths) assert.ok(t(lang, key) && t(lang, key) !== key, lang + "/" + key);
    const page = renderTreePage(lang, key => t(lang, key), "FAQ");
    assert.ok(page.includes(treeCopy[lang].title));
    const ids = [...page.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
    assert.equal(ids.length, new Set(ids).size);
    assert.deepEqual([...page.matchAll(/class="vfx-zone vfx-zone-(\w+)"/g)].map(([, id]) => id), ["image", "engine", "share"]);
    assert.deepEqual([...page.matchAll(/data-tree-export="(\w+)"/g)].map(([, id]) => id), ["png", "strip", "zip", "glb"]);
    assert.match(page, /id="tree-share"/);
    assert.equal([...page.matchAll(/class="guide-card"/g)].length, 4);
    assert.equal([...page.matchAll(/<details class="guide-disclosure"/g)].length, 4);
    assert.doesNotMatch(page, /undefined|knowhy\.net|vfx\.zoneShare|vfx\.export/);
  }
});

test("credits contain the upstream MIT attribution", () => {
  assert.match(source("credits/index.html"), /https:\/\/github\.com\/Casmo\/tree\.js[^>]+>@casmo\/tree\.js<\/a> · Mathieu de Ruiter · MIT License/);
  assert.match(source("credits/index.html"), /\/licenses\/tree-js-LICENSE\.txt/);
});

test("every upstream painterly, enchanted and realistic PNG is bundled byte for byte", async () => {
  const files = await treeTextureFiles();
  for (const [style, total] of [["painterly", 11], ["enchanted", 7], ["realistic", 16]]) {
    assert.equal(files.filter(file => file.startsWith(style + "/")).length, total);
  }
  for (const file of files) {
    const original = await readFile(join(textureDir, file));
    assert.equal(original.subarray(1, 4).toString(), "PNG");
    if (built) assert.deepEqual(await readFile(join("dist/vendor/tree-js-textures", file)), original);
  }
  if (built) assert.match(source("dist/licenses/tree-js-LICENSE.txt"), /^MIT License\n\nCopyright/);
});

test("built HTML, sitemap and catalog carry all five localized tree entries", { skip: !built }, () => {
  const sitemap = source("dist/sitemap.xml");
  for (const [index, prefix] of prefixes.entries()) {
    const page = source(`dist/${prefix}tree-generator/index.html`);
    const loc = SITE_URL + "/" + prefix + "tree-generator/";
    assert.ok(sitemap.includes(`<loc>${loc}</loc>`), loc);
    assert.ok(page.includes(`<link rel="canonical" href="${loc}">`));
    for (const target of prefixes) assert.ok(page.includes(SITE_URL + "/" + target + "tree-generator/"));
    const schema = JSON.parse(/<script type="application\/ld\+json">([^<]+)<\/script>/.exec(page)[1]);
    assert.deepEqual(schema.find(entry => entry["@type"] === "FAQPage").mainEntity.map(question => [
      question.name, question.acceptedAnswer.text,
    ]), treeGuides[locales[index]].faq);
    const ids = [...page.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
    assert.equal(ids.length, new Set(ids).size);
    const tools = source(`dist/${prefix}tools/index.html`);
    assert.ok(tools.includes(`class="catalog-card" href="/${prefix}tree-generator/"`));
    assert.ok(tools.includes('/previews/r2/tree-generator.webp'));
    const nav = page.match(/<details class="tools" data-channel="tools">[\s\S]*?<\/details>/)[0];
    assert.ok(nav.includes(`href="/${prefix}tree-generator/" aria-current="page" class="cur">${treeCopy[locales[index]].title}</a>`));
    const credits = source(`dist/${prefix}credits/index.html`);
    assert.match(credits, /@casmo\/tree\.js<\/a> · Mathieu de Ruiter · MIT License/);
    for (const html of [page, tools, credits]) assert.doesNotMatch(html, /href="[^"]*knowhy\.net/);
    assert.doesNotMatch(source(`dist/${prefix}index.html`), /(?:src|href)="\/assets\/treeGenerator-/);
  }
});
