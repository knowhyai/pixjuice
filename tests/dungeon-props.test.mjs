import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { test } from "node:test";
import sharp from "sharp";
import { dungeonProps, MAX_PROP_BYTES } from "../src/data/dungeon-props.mjs";
import { propCopy } from "../src/data/dungeon-prop-copy.mjs";
import { SITE_URL } from "../src/lib/site-origin.mjs";

const stripBrand = /knowhy|pixjuice\.pages\.dev/i;
const manifest = JSON.parse(await readFile("public/free-assets/manifest.json", "utf8"));

for (const { id, name, assetKind, model, source } of dungeonProps) {
  const asset = manifest.assets.find(asset => asset.id === id);
  test(`${id} ships a budgeted PBR GLB and five correctly sized PNGs`, async () => {
    assert.ok(asset && !asset.placeholder);
    assert.deepEqual(asset.name, name);
    assert.equal(asset.category, assetKind === "building" ? "buildings" : "props");
    const glb = await readFile(`public/free-assets/${asset.glb.lod0}`);
    assert.ok(glb.byteLength > 0 && glb.byteLength <= (model.maxBytes ?? MAX_PROP_BYTES));
    assert.equal(glb.toString("ascii", 0, 4), "glTF");
    assert.equal(glb.readUInt32LE(4), 2);
    assert.equal(glb.readUInt32LE(8), glb.byteLength);
    const data = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
    const primitive = data.meshes[0].primitives[0];
    const triangles = data.accessors[primitive.indices].count / 3;
    assert.equal(asset.polycount_lod0, triangles);
    assert.ok(triangles >= (source === "tripo-h3.5" ? 10_000 : 6_000) && triangles <= 15_000);
    assert.deepEqual(data.extensionsRequired ?? [], []);
    const position = data.accessors[primitive.attributes.POSITION];
    const uv = data.accessors[primitive.attributes.TEXCOORD_0];
    assert.equal(uv.componentType, 5123);
    assert.equal(uv.normalized, true);
    assert.equal(position.min[1], 0, "Y-up base rests on the floor");
    for (const axis of [0, 2]) assert.ok(Math.abs(position.min[axis] + position.max[axis]) < 1e-6);
    const longest = Math.max(...position.max.map((value, axis) => value - position.min[axis]));
    assert.ok(Math.abs(longest - model.size) < 1e-6);
    if (id === "dungeon-iron-sword") assert.equal(position.max[1], longest);
    const material = data.materials[primitive.material];
    assert.ok(material.pbrMetallicRoughness.baseColorTexture && material.pbrMetallicRoughness.metallicRoughnessTexture && material.normalTexture);
    for (const image of data.images) {
      assert.ok(["image/jpeg", "image/png"].includes(image.mimeType));
      const view = data.bufferViews[image.bufferView];
      const offset = 28 + glb.readUInt32LE(12) + (view.byteOffset ?? 0);
      const { width, height } = await sharp(glb.subarray(offset, offset + view.byteLength)).metadata();
      assert.ok(width <= 1024 && height <= 1024);
      if (source === "tripo-h3.5") assert.equal(Math.max(width, height), 1024);
    }
    for (const [path, cellWidth, height, columns, transparent] of [
      [asset.thumb, 800, 450, 1, false], [asset.sprites.idle, 256, 256, 1, true],
      [asset.sprites.turntable, 128, 128, 8, true], [asset.sprites.pixel, 64, 64, 8, true],
      [asset.icon, 128, 128, 1, true],
    ]) {
      const image = sharp(`public/free-assets/${path}`);
      const meta = await image.metadata();
      assert.equal(meta.format, "png");
      assert.equal(meta.width, cellWidth * columns);
      assert.equal(meta.height, height);
      if (!transparent) continue;
      assert.ok(meta.hasAlpha);
      if (path === asset.sprites.pixel) assert.ok(meta.isPalette);
      const pixels = await image.ensureAlpha().raw().toBuffer();
      for (let frame = 0; frame < columns; frame++) {
        const alpha = [];
        for (let y = 0; y < height; y++) {
          for (let x = frame * cellWidth; x < (frame + 1) * cellWidth; x++) alpha.push(pixels[(y * meta.width + x) * 4 + 3]);
        }
        assert.ok(alpha.includes(0) && alpha.includes(255), `${path} frame ${frame} has art and clear pixels`);
        if (path === asset.sprites.pixel) assert.ok(alpha.every(a => a === 0 || a === 255), "pixel silhouette has hard edges");
      }
    }
    for (const [path, bytes] of Object.entries(asset.file_bytes)) {
      assert.equal((await stat(`public/free-assets/${path}`)).size, bytes, path);
      if (path.endsWith(".txt")) assert.doesNotMatch(await readFile(`public/free-assets/${path}`, "utf8"), stripBrand);
    }
    const copy = propCopy.en;
    assert.ok([copy.order, copy.notes[id], ...copy.engines].join(" ").split(/\s+/).length >= 300);
  });
}

test("five localized pages per prop are crawlable and linked in the build", { skip: !existsSync("dist/sitemap.xml") }, async () => {
  const sitemap = await readFile("dist/sitemap.xml", "utf8");
  const llms = await readFile("dist/llms.txt", "utf8");
  for (const { id, name } of dungeonProps) {
    for (const [lang, label] of Object.entries(name)) {
      const path = `/${lang === "en" ? "" : lang + "/"}free-assets/${id}/`;
      const url = SITE_URL + path;
      const html = await readFile(`dist${path}index.html`, "utf8");
      assert.ok(sitemap.includes(`<loc>${url}</loc>`), url);
      assert.ok(llms.includes(`[${label}](${url})`), url);
      assert.ok(html.includes(`<html lang="${lang}">`) && html.includes(`href="${url}"`));
      assert.ok(html.includes(`<h1 data-asset-heading>${label.replaceAll("&", "&amp;")}</h1>`));
      assert.ok(html.includes(propCopy[lang].guide));
      assert.equal((html.match(/data-bytes="/g) ?? []).length, 5);
      const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)/)[1]);
      assert.ok(schema.some(node => node["@type"] === "BreadcrumbList" && node.itemListElement.at(-1).item === url));
      assert.ok(schema.some(node => node["@type"] === "FAQPage" && node.inLanguage === lang));
      assert.doesNotMatch(html, /<meta[^>]+name="robots"[^>]+noindex/);
      assert.doesNotMatch(html, stripBrand);
    }
  }
  for (const id of ["floor-stone", "wall-stone"]) {
    assert.doesNotMatch(sitemap + llms, new RegExp(`free-assets/${id}/`));
    assert.ok(!existsSync(`dist/free-assets/${id}/index.html`));
  }
});
