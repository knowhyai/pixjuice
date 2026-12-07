import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Box3, Vector3 } from "three";
import sharp from "sharp";
import { unzipSync, strFromU8 } from "fflate";
import { defaultGameView, gameViews, viewFile, viewSizes } from "../src/lib/assets/game-views.mjs";
import { frameGameViews } from "../src/lib/assets/game-view-camera.mjs";
import { gameViewCopy } from "../src/data/game-view-copy.mjs";
import { matchesAssetFilters, propFormats } from "../src/lib/assets/prop-formats.mjs";
import { renderPropWorkbench } from "../scripts/lib/prop-workbench.mjs";
import { renderCatalog } from "../scripts/lib/r2-catalog.mjs";
import { fileSize } from "../scripts/lib/prop-cards.mjs";
import { escapeHtml } from "../scripts/lib/site-copy.mjs";

const manifest = JSON.parse(await readFile("public/free-assets/manifest.json", "utf8"));
const assets = manifest.assets.filter(asset => asset.game_views);
const locales = ["en", "zh", "ja", "ko", "es"];

test("six game cameras use the specified projection and signed angles and frame a tall asymmetric model", () => {
  assert.deepEqual(gameViews.map(({ id, projection, azimuth, elevation, fov }) => [id, projection, azimuth, elevation, fov ?? null]), [
    ["front-ortho", "orthographic", 0, 0, null], ["low-angle", "perspective", 0, -18, 42],
    ["topdown-30", "orthographic", 0, 30, null],
    ["iso-standard", "orthographic", 45, Math.atan(1 / Math.SQRT2) * 180 / Math.PI, null],
    ["iso-low-20", "orthographic", 45, 20, null], ["iso-high-60", "orthographic", 45, 60, null],
  ]);
  const bounds = new Box3(new Vector3(-1, 0, -3), new Vector3(2, 12, 1));
  const framing = frameGameViews(bounds);
  const views = gameViews.flatMap(view => [0, 90, 180, 270].map(offset => ({ ...view, azimuth: view.azimuth + offset })));
  for (const [index, view] of views.entries()) {
    const camera = framing.cameraFor(view);
    const position = camera.position.clone().sub(framing.center).normalize();
    assert.ok(Math.abs(Math.asin(position.y) * 180 / Math.PI - view.elevation) < 1e-8);
    assert.ok(Math.abs(Math.sin(view.azimuth * Math.PI / 180) * Math.cos(view.elevation * Math.PI / 180) - position.x) < 1e-8);
    assert.equal(camera.type, index >= 4 && index < 8 ? "PerspectiveCamera" : "OrthographicCamera");
    if (camera.isPerspectiveCamera) assert.equal(camera.fov, 42);
    for (const x of [-1, 2]) for (const y of [0, 12]) for (const z of [-3, 1]) {
      const projected = new Vector3(x, y, z).project(camera);
      assert.ok(Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1 && Math.abs(projected.z) < 1);
    }
  }
});

test("all twelve assets publish complete transparent PNGs, exact byte counts and CC0 six-view ZIPs", async () => {
  assert.deepEqual(assets.map(asset => asset.product_id ?? asset.id).sort(),
    ["barrel-wood", "blacksmith-forge-hut", "chest-wood", "dungeon-iron-sword", "dungeon-stone-arch", "gold-pile", "knight-shield", "potion-health", "potion-mana", "rune-altar-shrine", "stone-watchtower", "torch-wall"]);
  for (const asset of assets) {
    assert.equal(asset.assetKind, asset.category === "buildings" ? "building" : "prop");
    assert.deepEqual(Object.keys(asset.game_views.presets), gameViews.map(view => view.id));
    const zip = await readFile(`public/free-assets/${asset.game_views.zip}`);
    assert.equal(zip.length, asset.file_bytes[asset.game_views.zip]);
    assert.ok(zip.length <= 512 * 1024, asset.id);
    const entries = unzipSync(zip);
    assert.equal(Object.keys(entries).length, 19);
    const guide = strFromU8(entries["README-CC0.txt"]);
    assert.match(guide, /CC0 1\.0 Universal/);
    for (const { id } of gameViews) {
      assert.ok(guide.includes(id));
      for (const size of viewSizes) {
        const path = asset.game_views.presets[id][size];
        const file = await readFile(`public/free-assets/${path}`);
        assert.ok(file.length > 0);
        assert.equal(file.length, asset.file_bytes[path]);
        assert.deepEqual(entries[viewFile(id, size)], Uint8Array.from(file));
        const { width, height, hasAlpha, format } = await sharp(file).metadata();
        assert.deepEqual([width, height, hasAlpha, format], [size, size, true, "png"]);
        const { channels } = await sharp(file).stats();
        assert.equal(channels[3].min, 0);
        assert.ok(channels[3].max >= 128 && channels[3].mean > 5, path);
      }
    }
  }
});

test("five languages provide all controls, local presets and bilingual camera prompts in the static DOM", () => {
  assert.deepEqual(Object.keys(gameViewCopy), locales);
  for (const lang of locales) {
    const copy = gameViewCopy[lang];
    assert.deepEqual(Object.keys(copy), Object.keys(gameViewCopy.en));
    assert.equal(Object.values(copy).filter(item => typeof item === "string" && item.length > 0).length, Object.keys(copy).length - 1);
    assert.deepEqual(Object.keys(copy.presets), gameViews.map(view => view.id));
    for (const strings of Object.values(copy.presets)) {
      assert.equal(strings.length, 3);
      assert.ok(strings.every(str => str.trim().length > 0));
      if (lang !== "en") assert.ok(!Object.values(gameViewCopy.en.presets).some(entry => entry[2] === strings[2]));
    }
    for (const asset of assets) {
      const html = renderPropWorkbench(asset, lang, escapeHtml);
      assert.equal([...html.matchAll(/data-view="/g)].length, 6);
      assert.match(html, new RegExp(`data-view="${defaultGameView.id}"[^>]+aria-pressed="true"`));
      assert.match(html, /data-view-sheet="4".+data-view-sheet="8"/s);
      assert.ok(html.includes(`href="/free-assets/${asset.game_views.zip}" download data-view-zip`));
      assert.ok(html.includes(`href="/free-assets/${asset.glb.lod0}" download data-view-glb`), `${asset.id}/${lang} direct LOD0 link`);
      assert.ok(html.includes(`<span>${escapeHtml(copy.modelDownload)}</span><span class="prop-bytes">${fileSize(asset.file_bytes[asset.glb.lod0], lang)}</span>`));
      assert.ok(html.includes(escapeHtml(copy.png)) && html.includes(escapeHtml(copy.presets[defaultGameView.id][2])));
      assert.ok(html.includes('data-prompt="en" lang="en"') && html.includes('data-prompt="zh" lang="zh"'));
      assert.doesNotMatch(html, /undefined|knowhy\.net/);
    }
  }
});

test("delivery filters use real formats and intersect with category and available asset kinds", () => {
  const preview = { category: "props", formats: ["pixel", "glb"], kind: "prop" };
  const building = { category: "buildings", formats: ["views", "glb"], kind: "building" };
  const icon = { category: "icons", formats: [], kind: undefined };
  const matches = (category, format, kind) => [preview, building, icon].filter(asset =>
    matchesAssetFilters(asset, { category, format, kind }));
  assert.deepEqual(matches("all", "all", "all"), [preview, building, icon]);
  assert.deepEqual(matches("all", "pixel", "all"), [preview]);
  assert.deepEqual(matches("buildings", "glb", "building"), [building]);
  assert.deepEqual(matches("props", "views", "prop"), []);
  assert.deepEqual(matches("icons", "all", "all"), [icon]);
  for (const asset of assets) {
    const product = { ...asset, sprites: { ...asset.sprites, pixel: "example.png" } };
    assert.deepEqual(propFormats.filter(([, has]) => has(product)).map(([id]) => id), ["views", "pixel", "glb"]);
  }
  const prop = assets.find(asset => asset.id === "knight-shield");
  const options = {
    lang: "en", lookup: (_lang, key) => key, esc: escapeHtml,
    downloads: { props: new Map([[prop.id, { poster: "/sample.webp", frame: "/sample.png", href: "/pack.zip", bytes: 200 }]]) },
  };
  assert.doesNotMatch(renderCatalog("props", { ...options, products: [prop] }), /data-kind-filter=/);
  const addBuilding = renderCatalog("props", { ...options, products: [prop, { ...prop, assetKind: "building" }] });
  assert.match(addBuilding, /data-kind-filter="building"/);
  assert.match(addBuilding, /data-asset-kind="building"/);
});
