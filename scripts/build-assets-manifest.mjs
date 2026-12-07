#!/usr/bin/env node
// Builds public/free-assets/ — the data behind the /scene/ builder sample.
//
//   node scripts/build-assets-manifest.mjs [--assets-dir /workspace/pixjuice-assets] [--out public/free-assets]
//
// From /workspace/pixjuice-assets/chest-wood it copies, per curated (style, palette, variant):
// LOD0/LOD1 GLB, the 128px 1-direction sprite sheets and a preview thumbnail — every file
// must stay under Cloudflare Pages' 25MB cap. FBX files are huge (8.5MB each, textures
// embedded), so by default only the flagship chest ships its FBX pair; the scene ZIP
// fetches whatever the manifest lists. --props-only refreshes the dungeon props
// from the optimized files already in public/free-assets, without chest sources.

import { cp, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { dungeonProps, MAX_PROP_BYTES } from "../src/data/dungeon-props.mjs";
import { gameViews, viewFile, viewSizes } from "../src/lib/assets/game-views.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const MAX_FILE = 25 * 1024 * 1024; // Cloudflare Pages per-file hard cap

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const ASSETS = flag("--assets-dir", "/workspace/pixjuice-assets");
const OUT = resolve(ROOT, flag("--out", "public/free-assets"));
const propsOnly = args.includes("--props-only");
const previous = await readFile(join(OUT, "manifest.json"), "utf8").then(JSON.parse).catch(error => {
  if (!propsOnly && error.code === "ENOENT") return { assets: [] };
  throw error;
});
const CHEST_ROOT = join(ASSETS, "chest-wood");

// [style, palette, variant, withFbx] — the flagship wood chest carries the FBX pair.
const CHESTS = [
  ["realistic", "wood", "intact", true],
  ["realistic", "gold", "intact", false],
  ["realistic", "blue", "intact", false],
  ["realistic", "red", "damaged", false],
  ["stylized", "wood", "intact", false],
  ["stylized", "gold", "intact", false],
  ["clean-low-poly", "wood", "intact", false],
  ["clean-low-poly", "gold", "intact", false],
  ["pixel-art", "wood", "intact", false],
  ["pixel-art", "gold", "intact", false],
];

const SPRITE_CLIPS = ["idle", "open", "close", "locked_shake", "open_burst"];
const copied = [];
let total = 0;

async function copy(srcAbs, relDest) {
  const size = (await stat(srcAbs)).size;
  if (size >= MAX_FILE) {
    console.warn(`  ! skip (>${MAX_FILE >> 20}MB): ${srcAbs}`);
    return null;
  }
  const dest = join(OUT, relDest);
  await mkdir(dirname(dest), { recursive: true });
  await cp(srcAbs, dest);
  copied.push(relDest);
  total += size;
  return relDest;
}

function fmt(n) {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${(n / 1024).toFixed(0)}KB`;
}

// ---- curate the chest entries -----------------------------------------------------------

async function buildChestEntry([style, palette, variant, withFbx]) {
  const srcDir = join(CHEST_ROOT, style, "models", palette, variant);
  const meta = JSON.parse(await readFile(join(srcDir, "meta.json"), "utf8"));
  const base = `chest-wood/${style}/${palette}/${variant}`;

  let parts_meta;
  if (Array.isArray(meta.parts) && meta.parts.length && meta.product_id === 'chest-wood') {
    // Publish only an explicit delivered parts manifest; old metadata remains untouched.
    for (const part of meta.parts) for (const key of ['glb', 'thumb']) {
      const path = part[key];
      if (typeof path !== 'string' || !/^parts\/[a-zA-Z0-9_./-]+$/.test(path) || path.split('/').includes('..')) throw Error('Invalid part path');
      if (!await copy(join(srcDir, path), `${base}/${path}`)) throw Error('Part exceeds file limit');
    }
    parts_meta = await copy(join(srcDir, 'meta.json'), `${base}/meta.json`);
  }
  const glb = {
    lod0: await copy(join(srcDir, "chest_LOD0.glb"), `${base}/chest_LOD0.glb`),
    lod1: null,
  };
  const sprites = {};
  for (const clip of SPRITE_CLIPS) {
    const src = join(CHEST_ROOT, style, "sprites", palette, variant, "128px", "1dir", `${clip}.png`);
    sprites[clip] = await copy(src, `${base}/sprites/${clip}.png`);
  }
  const thumb = await copy(
    join(CHEST_ROOT, style, "previews", `${palette}_${variant}_open.png`),
    `${base}/thumb.png`,
  );
  const fbx = [];
  if (withFbx) {
    for (const lod of ["LOD0"]) {
      const rel = await copy(join(srcDir, "fbx", `chest_${lod}.fbx`), `${base}/fbx/chest_${lod}.fbx`);
      if (rel) fbx.push(rel);
    }
  }
  const license = `chest-wood/${style}/LICENSE.txt`;
  await mkdir(dirname(join(OUT, license)), {recursive:true});
  await writeFile(join(OUT, license), `PixelArtVFX Free Assets — Wooden Chest #1
CC0 1.0 Universal

To the extent possible under law, PixelArtVFX has waived all copyright and
related or neighboring rights to this work worldwide under CC0 1.0 Universal.
You may copy, modify, distribute and sell this work, including for commercial
purposes, without asking permission or providing attribution.
This work is provided without warranty. No trademark or patent rights are waived.
https://creativecommons.org/publicdomain/zero/1.0/
`);

  return {
    id: meta.id,
    parts_meta,
    product_id: "chest-wood",
    hidden: previous.assets.find(a=>a.id===meta.id)?.hidden ?? false,
    product_hidden: false,
    state: variant,
    name: { en: meta.name.en.replace(/Realistic/g, "Semi-Realistic"), zh: meta.name.zh?.replace(/写实/g, "半写实") },
    category: "props",
    style_tier: style,
    palette,
    tags: meta.tags.map(t => t === "realistic" ? "semi-realistic" : t).filter((t) => !t.startsWith("pixjuice-")).slice(0, 12),
    placeholder: false,
    animations: meta.animations ?? [],
    glb,
    fbx,
    sprites,
    thumb,
    license: { id: "CC0 1.0", file: license, commercial_use: true },
    dimensions_m: meta.dimensions_m ?? null,
    polycount_lod0: meta.polycount_lod0 ?? null,
  };
}

async function gameViewMetadata(base, kind = "prop") {
  if (!["prop", "building", "character"].includes(kind)) throw Error(`Unknown asset kind: ${kind}`);
  const game_views = {
    presets: Object.fromEntries(gameViews.map(view => [
      view.id, Object.fromEntries(viewSizes.map(size => [size, `${base}/${viewFile(view.id, size)}`])),
    ])),
    zip: `${base}/views-6pack.zip`,
  };
  const files = [...Object.values(game_views.presets).flatMap(Object.values), game_views.zip];
  const file_bytes = Object.fromEntries(await Promise.all(files.map(async file => {
    const { size } = await stat(join(OUT, file));
    if (!size) throw Error(`Empty game view file: ${file}`);
    return [file, size];
  })));
  return { assetKind: kind, game_views, file_bytes };
}

async function buildDungeonProp({ id, palette, name, summary, tags, assetKind, model, source }) {
  const base = `${id}/realistic`;
  const glb = { lod0: `${base}/${id}_LOD0.glb`, lod1: null };
  const sprites = {
    idle: `${base}/sprites/idle.png`,
    turntable: `${base}/sprites/turntable-8dir.png`,
    pixel: `${base}/sprites/pixel-sheet.png`,
  };
  const icon = `${base}/icon.png`, thumb = `${base}/thumb.png`;
  const license = { id: "CC0 1.0", file: `${base}/LICENSE.txt`, commercial_use: true };
  const views = await gameViewMetadata(base, assetKind);
  const file_bytes = Object.fromEntries(await Promise.all(
    [glb.lod0, ...Object.values(sprites), icon, thumb, license.file].map(async path => [
      path, (await stat(join(OUT, path))).size,
    ])
  ));
  if (file_bytes[glb.lod0] > (model?.maxBytes ?? MAX_PROP_BYTES)) throw Error(`GLB exceeds limit: ${glb.lod0}`);
  const bytes = await readFile(join(OUT, glb.lod0));
  const data = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
  const polycount_lod0 = data.meshes.flatMap(mesh => mesh.primitives)
    .reduce((total, primitive) => total + data.accessors[primitive.indices].count / 3, 0);
  return {
    id, name, summary, category: assetKind === "building" ? "buildings" : "props", style_tier: "realistic", palette, tags,
    placeholder: false, animations: [], glb, fbx: [], sprites, icon, thumb, license, source,
    ...views, file_bytes: { ...file_bytes, ...views.file_bytes }, polycount_lod0,
  };
}

await mkdir(OUT, { recursive: true });
const existing = previous.assets.filter(a => !a.placeholder && !dungeonProps.some(prop => prop.id === a.id));
let entries = existing;
if (!propsOnly) {
  entries = existing.filter(a => a.product_id !== "chest-wood");
  for (const variant of CHESTS) {
    const entry = await buildChestEntry(variant);
    if (entry.glb.lod0) entries.push(entry);
  }
}
const props = [];
for (const prop of dungeonProps) props.push(await buildDungeonProp(prop));

const chest = entries.find(a => a.id === "chest-wood-realistic-wood-intact");
const chestCatalogThumb = "chest-wood/realistic/catalog-thumb.png";
if (chest && await stat(join(OUT, chestCatalogThumb)).then(file => file.isFile(), () => false)) {
  chest.catalog_thumb = chestCatalogThumb;
}
if (chest) {
  Object.assign(chest, await gameViewMetadata("chest-wood/realistic"));
  chest.file_bytes[chest.glb.lod0] = (await stat(join(OUT, chest.glb.lod0))).size;
}

const manifest = {
  version: 1,
  categories: ["props", "buildings", "characters", "vehicles", "environment"],
  generated: new Date().toISOString().slice(0, 10),
  base: "/free-assets/",
  note: "Downloadable CC0 dungeon props, medieval buildings, and wooden chest variants.",
  assets: [...entries, ...props],
};
await writeFile(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`manifest.json: ${manifest.assets.length} entries, ${copied.length} files copied (${fmt(total)})`);
