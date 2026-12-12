import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { unzipSync } from "fflate";
import sharp from "sharp";
import { buildPaletteLut, hexToRgb, UI_KIT_CATEGORIES, UI_KIT_PALETTES } from "../src/data/ui-kit-palettes.mjs";

const ROOT = join(process.cwd(), "public/ui-kit");
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MASTER_RGB_SET = new Set(
  Object.values(UI_KIT_PALETTES[0].colors).map(hex => {
    const [r, g, b] = hexToRgb(hex);
    return (r << 16) | (g << 8) | b;
  }),
);

test("Dark Fantasy Pixel UI Kit manifest has 36 sprites across 6 categories with valid 9-slice metadata", async () => {
  const manifest = JSON.parse(await readFile(join(ROOT, "manifest.json"), "utf8"));
  assert.equal(manifest.license, "CC0-1.0");
  assert.equal(manifest.count, 36);
  assert.equal(manifest.items.length, 36);
  assert.deepEqual(manifest.categories, UI_KIT_CATEGORIES);
  assert.equal(manifest.palettes.length, 5);

  const countsByCategory = new Map();
  const seenIds = new Set();
  for (const item of manifest.items) {
    assert.ok(!seenIds.has(item.id), `duplicate id: ${item.id}`);
    seenIds.add(item.id);
    assert.ok(UI_KIT_CATEGORIES.includes(item.category), `invalid category: ${item.category}`);
    countsByCategory.set(item.category, (countsByCategory.get(item.category) ?? 0) + 1);
    assert.ok(Number.isInteger(item.width) && item.width >= 12 && item.width % 4 === 0, `${item.id} width`);
    assert.ok(Number.isInteger(item.height) && item.height >= 12 && item.height % 4 === 0, `${item.id} height`);
    assert.equal(typeof item.sliceable, "boolean", `${item.id} sliceable`);
    const { left, right, top, bottom } = item.margin;
    for (const v of [left, right, top, bottom]) assert.ok(Number.isInteger(v) && v >= 2, `${item.id} margin`);
    assert.ok(left + right < item.width, `${item.id} horizontal margins exceed width`);
    assert.ok(top + bottom < item.height, `${item.id} vertical margins exceed height`);
    assert.ok(Array.isArray(item.tags) && item.tags.length >= 4, `${item.id} tags`);
  }
  for (const cat of UI_KIT_CATEGORIES) {
    assert.equal(countsByCategory.get(cat), 6, `category ${cat} should have exactly 6 items`);
  }
});

test("all 36 UI Kit PNGs pass signature, alpha, pixel-grid, multi-color, and lossless master-palette checks", async () => {
  const manifest = JSON.parse(await readFile(join(ROOT, "manifest.json"), "utf8"));
  for (const item of manifest.items) {
    const filePath = join(process.cwd(), "public", item.file);
    const bytes = await readFile(filePath);
    assert.equal(bytes.length, item.bytes, `${item.id} byte length`);
    assert.ok(bytes.subarray(0, 8).equals(PNG_SIG), `${item.id} PNG signature`);

    const img = sharp(bytes);
    const meta = await img.metadata();
    assert.equal(meta.format, "png", `${item.id} format`);
    assert.equal(meta.width, item.width, `${item.id} width`);
    assert.equal(meta.height, item.height, `${item.id} height`);
    assert.equal(meta.hasAlpha, true, `${item.id} hasAlpha`);

    const { data } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let opaque = 0;
    let transparent = 0;
    const distinctColors = new Set();
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a === 0) {
        transparent++;
      } else {
        opaque++;
        const rgb = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
        assert.ok(MASTER_RGB_SET.has(rgb), `${item.id} pixel color #${rgb.toString(16).padStart(6, "0")} not in master palette`);
        distinctColors.add(rgb);
      }
    }
    assert.ok(opaque > 0, `${item.id} must not be completely transparent`);
    assert.ok(transparent > 0, `${item.id} must contain transparent pixels`);
    assert.ok(distinctColors.size >= 4, `${item.id} must not be flat monochrome (${distinctColors.size} colors)`);
  }

  // Verify preview card PNG as well
  const previewBytes = await readFile(join(ROOT, "preview-card.png"));
  assert.ok(previewBytes.subarray(0, 8).equals(PNG_SIG));
  const previewMeta = await sharp(previewBytes).metadata();
  assert.deepEqual([previewMeta.width, previewMeta.height], [640, 360]);
});

test("all 5 live recolor palettes map every master color cleanly and ZIP passes CRC under 2 MB", async () => {
  for (const palette of UI_KIT_PALETTES) {
    const lut = buildPaletteLut(palette.id);
    assert.equal(lut.size, MASTER_RGB_SET.size, `${palette.id} LUT size`);
  }
  const manifest = JSON.parse(await readFile(join(ROOT, "manifest.json"), "utf8"));
  const zipBytes = await readFile(join(process.cwd(), "public", manifest.bundle));
  assert.ok(zipBytes.length > 5000 && zipBytes.length < 2_000_000, `ZIP size out of budget: ${zipBytes.length}`);

  const unzipped = unzipSync(new Uint8Array(zipBytes));
  assert.ok(unzipped["LICENSE.txt"], "ZIP includes LICENSE.txt");
  assert.ok(unzipped["README.txt"], "ZIP includes README.txt");
  assert.ok(unzipped["manifest.json"], "ZIP includes manifest.json");
  for (const item of manifest.items) {
    const rel = `${item.category}/${item.id}.png`;
    assert.ok(unzipped[rel], `ZIP includes ${rel}`);
    const disk = await readFile(join(process.cwd(), "public", item.file));
    assert.equal(Buffer.compare(Buffer.from(unzipped[rel]), disk), 0, `ZIP byte equality for ${rel}`);
  }
});
