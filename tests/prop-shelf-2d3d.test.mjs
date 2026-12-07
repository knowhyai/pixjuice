import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { dungeonProducts } from "../scripts/lib/asset-products.mjs";
import { renderHome } from "../scripts/lib/home-page.mjs";
import { renderCatalog } from "../scripts/lib/r2-catalog.mjs";
import { readSfxLibrary } from "../scripts/lib/sfx-library.mjs";
import { escapeHtml, loadSiteTranslation, readDictionary } from "../scripts/lib/site-copy.mjs";
import { auditPropShelfBundle } from "../scripts/lib/prop-shelf-bundle.mjs";
import { soundCategories } from "../src/data/sfx-copy.mjs";
import { propShelfCopy } from "../src/data/prop-shelf-copy.mjs";
import { gameViews, viewFile, viewSizes } from "../src/lib/assets/game-views.mjs";

const languages = ["en", "zh", "ja", "ko", "es"];
const { isPublicListing } = await readDictionary("src/lib/assets/manifest.ts");
const { assets } = JSON.parse(await readFile("public/free-assets/manifest.json", "utf8"));
const products = dungeonProducts(assets, isPublicListing);
const translate = await loadSiteTranslation(languages);
const sfx = await readSfxLibrary();
const sfxPacks = new Map(soundCategories.map(category => [category, { href: `/sfx-library/packs/${category}-sfx.zip`, bytes: 1_000_000 }]));
const downloads = { props: new Map(products.map(({ id }) => [id, {
  poster: `/free-assets/downloads/${id}-preview.webp`, frame: `/free-assets/downloads/${id}-64px.png`,
  href: `/free-assets/downloads/${id}.zip`, bytes: 1_000_000,
}])) };

for (const lang of languages) {
  test(`${lang} renders the 2D/3D controls and the catalog mix on all three shelves`, async () => {
    const copy = (await import(`../src/data/home/${lang}.mjs`)).default;
    const options = { lang, esc: escapeHtml, products, downloads, sfx };
    const content = [
      renderHome({ ...options, copy, translate, tools: [], faqHeading: "" }),
      ...["assets", "props"].map(kind => renderCatalog(kind, { ...options, lookup: translate, sfxPacks })),
    ];
    for (const [index, html] of content.entries()) {
      const shown = index === 2 ? products.filter(item => item.category === "props") : products;
      assert.equal([...html.matchAll(/class="catalog-card prop-card"/g)].length, index === 2 ? 8 : 12);
      assert.deepEqual([...html.matchAll(/data-prop-mode="([^"]+)"/g)].map(([, mode]) => mode), ["2d", "3d"]);
      assert.match(html, /data-prop-view="iso-standard" aria-pressed="true"/);
      assert.match(html, /data-prop-size="256" aria-pressed="true"/);
      for (const { id } of gameViews) assert.ok(html.includes(`data-prop-view="${id}"`));
      for (const size of viewSizes) assert.ok(html.includes(`data-prop-size="${size}"`));
      const labels = propShelfCopy[lang];
      for (const value of [...labels.names, labels.sprite, labels.model, labels.semi, labels.pixel, labels.reset, labels.exit, labels.launch, labels.hint]) {
        assert.ok(html.includes(escapeHtml(value)), value);
      }
      for (const asset of shown) {
        assert.ok(html.includes(`data-shelf-model="/free-assets/${asset.glb.lod0}"`), asset.id);
        for (const images of Object.values(asset.game_views.presets)) {
          for (const size of viewSizes) assert.ok(html.includes(`/free-assets/${images[size]}`), images[size]);
        }
      }
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
      assert.equal(new Set(ids).size, ids.length);
      for (const [, id] of html.matchAll(/role="tab"[^>]*aria-controls="([^"]+)"/g)) assert.ok(ids.includes(id), id);
      assert.doesNotMatch(html, /knowhy\.net/i);
    }
  });
}

test("all 216 registered shelf PNGs and twelve LOD0 models exist", async () => {
  for (const asset of products) {
    const glb = await readFile(join("public/free-assets", asset.glb.lod0));
    assert.equal(glb.toString("ascii", 0, 4), "glTF", asset.id);
    for (const { id } of gameViews) {
      for (const size of viewSizes) {
        const filename = asset.game_views.presets[id][size];
        assert.ok(filename.endsWith(`/${viewFile(id, size)}`), filename);
        const { width, height, format, hasAlpha } = await sharp(join("public/free-assets", filename)).metadata();
        assert.deepEqual([width, height, format, hasAlpha], [size, size, "png", true], filename);
      }
    }
  }
});

test("bundle audit follows static imports and rejects eager Three.js or inline orbit code", () => {
  const chunk = (name, route, imports, dynamicImports, modules = {}) => ({
    type: "chunk", name, fileName: name + ".js", code: "export {}", isEntry: Boolean(route),
    facadeModuleId: route && "/project/" + route, imports, dynamicImports, modules,
  });
  const graph = {
    home: chunk("main", "index.html", ["shelf.js"], []),
    hub: chunk("assets", "free-assets/index.html", ["shelf.js"], []),
    props: chunk("asset-props", "free-assets/props/index.html", ["assets.js"], []),
    shelf: chunk("shelf", null, [], ["orbit.js"]),
    orbit: chunk("orbit", null, ["three.js"], [], { "/project/src/lib/assets/prop-orbit.ts": {} }),
    three: chunk("three", null, [], [], { "/project/node_modules/.pnpm/three@0.187.0/node_modules/three/build/three.module.js": {} }),
  };
  assert.equal(auditPropShelfBundle(graph).length, 3);
  graph.shelf.imports = ["three.js"];
  assert.throws(() => auditPropShelfBundle(graph), /index\.html statically imports 3D code from three.js/);
  graph.shelf.imports = ["orbit.js"];
  assert.throws(() => auditPropShelfBundle(graph), /index\.html statically imports 3D code from orbit.js/);
  graph.shelf.imports = graph.shelf.dynamicImports = [];
  assert.throws(() => auditPropShelfBundle(graph), /has no dynamic import/);
});
