// R4-B: the batch export core — ZIP structure, the unified recolor, the limit, progress and cancel.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { unzipSync } from "fflate";
import { effects as mods } from "pixelfx/fx/index";
import { PAL } from "pixelfx";
import { crc32 } from "node:zlib";
import { load, runnerImport, useCanvasMocks, zipEntries } from "./r4b-helpers.mjs";

// exports.ts imports the ESM build of gifenc; Vite needs the alias to load it in Node (as editor-r4a.test.mjs does)
const config = { resolve: { alias: { gifenc: fileURLToPath(import.meta.resolve("gifenc/dist/gifenc.esm.js")) } } };
const { BATCH_LIMIT, BatchCancelled, addToSelection, batchFilename, batchStyle, buildBatchZip, entryManifest, isRecolorable } =
  await (await runnerImport("./src/lib/batch-export.ts", config)).module;
const { bareFrames, renderBareFrames } = await (await runnerImport("./src/lib/exports.ts", config)).module;
const { PIXELFX_LICENSE } = await load("pixelfx-license");
const { PRESETS } = await load("presets");
const { normalizeEntry, frameCount } = await load("fxinfo");

const BY_ID = Object.fromEntries(Object.entries(mods).map(([id, mod]) => [id, normalizeEntry(id, mod)]));
const decode = (bytes) => new TextDecoder().decode(bytes);
const options = (over = {}) => ({
  ramp: null, paletteTag: "default", paletteName: null, formats: { aseprite: true }, locale: "en", readme: "readme", ...over,
});
/** A tick that resolves at once, so tests never wait on timers. */
const instant = () => Promise.resolve();

test("R4-B: bareFrames yields exactly the frames renderBareFrames packs", () => {
  const entry = BY_ID["fire/fireball"];
  const packed = renderBareFrames(entry, batchStyle(entry, null));
  const pulled = bareFrames(entry, batchStyle(entry, null));
  const yielded = [];
  let step = pulled.next();
  while (!step.done) yielded.push(step.value), (step = pulled.next());
  assert.deepEqual([packed.w, packed.h, packed.fps, packed.n], [136, 56, 30, 36]);
  assert.equal(yielded.length, 36);
  assert.deepEqual(yielded, packed.frames);
});

test("R4-B: a selection stops at the limit and reports exactly what did not fit", () => {
  assert.equal(BATCH_LIMIT, 24);
  const selected = new Set(["a", "b"]);
  assert.deepEqual(addToSelection(selected, ["b", "c", "a"]), { added: ["c"], skipped: [] });
  const many = Array.from({ length: 30 }, (_, i) => `fx-${i}`);
  const { added, skipped } = addToSelection(selected, many);
  assert.equal(selected.size, 24);
  assert.equal(added.length, 21);
  assert.deepEqual(skipped, many.slice(21));
  assert.deepEqual(addToSelection(new Set(), many, 2), { added: many.slice(0, 2), skipped: many.slice(2) });
  assert.equal(batchFilename("ice", 3), "pixjuice-batch-ice-3fx.zip");
  assert.equal(batchFilename("Frost & Fire", 12), "pixjuice-batch-frost-fire-12fx.zip");
  assert.equal(batchFilename("", 1), "pixjuice-batch-default-1fx.zip");
});

test("R4-B: one folder per effect with the ticked formats, a truthful manifest and the MIT license", async (t) => {
  useCanvasMocks(t);
  const fireball = BY_ID["fire/fireball"], blast = BY_ID["explosions/small-explosion"];
  const progress = [];
  const { blob, manifest, filename, files } = await buildBatchZip(
    [fireball, blast],
    options({ ramp: PAL.ice, paletteTag: "ice", paletteName: "ice", formats: { aseprite: true, godot: true, phaser: true }, readme: "PixelArtVFX batch export" }),
    { onProgress: (p) => progress.push(p), tick: instant },
  );
  assert.equal(blob.type, "application/zip");
  assert.equal(filename, "pixjuice-batch-ice-2fx.zip");
  const zip = new Uint8Array(await blob.arrayBuffer());
  const entries = unzipSync(zip);
  assert.deepEqual(Object.keys(entries).sort(), [
    "LICENSE.txt", "README.txt", "manifest.json",
    "fireball/pixjuice-fire-fireball.json", "fireball/pixjuice-fire-fireball.phaser.json", "fireball/pixjuice-fire-fireball.png", "fireball/pixjuice-fire-fireball.tres",
    "small-explosion/pixjuice-explosions-small-explosion.json", "small-explosion/pixjuice-explosions-small-explosion.phaser.json", "small-explosion/pixjuice-explosions-small-explosion.png", "small-explosion/pixjuice-explosions-small-explosion.tres",
  ].sort());
  // the stored ZIP is well-formed: every central-directory CRC matches its data
  const dir = zipEntries(zip);
  assert.equal(dir.length, files.length);
  for (const e of dir) {
    assert.equal(e.crc, crc32(zip.subarray(e.dataStart, e.dataStart + e.size)), `${e.name} CRC`);
    assert.deepEqual(zip.subarray(e.dataStart, e.dataStart + e.size), entries[e.name]);
  }
  assert.equal(decode(entries["LICENSE.txt"]), PIXELFX_LICENSE);
  assert.equal(decode(entries["README.txt"]), "PixelArtVFX batch export");

  assert.equal(manifest.manifest, "pixjuice-batch");
  assert.deepEqual(manifest.palette, { mode: "preset", name: "ice", ramp: PAL.ice });
  assert.deepEqual(manifest.formats, ["png", "aseprite", "godot", "phaser"]);
  assert.deepEqual(manifest.license, { name: "MIT License", file: "LICENSE.txt", source: "https://github.com/patch-gg/pixelfx" });
  assert.equal(manifest.locale, "en");
  assert.deepEqual(manifest.effects.map((e) => e.id), ["fire/fireball", "explosions/small-explosion"]);

  const fb = manifest.effects[0];
  assert.deepEqual([fb.folder, fb.frame, fb.frames, fb.fps, fb.duration, fb.loop, fb.pivot, fb.category], ["fireball", { width: 136, height: 56 }, 36, 30, 1.2, true, [112, 28], "fire"]);
  assert.deepEqual(fb.sheet, { columns: 4, rows: 9, width: 544, height: 504, unusedCells: 0 });
  assert.deepEqual(fb.files, ["pixjuice-fire-fireball.png", "pixjuice-fire-fireball.json", "pixjuice-fire-fireball.tres", "pixjuice-fire-fireball.phaser.json"]);
  assert.deepEqual(fb.palette, { applied: PAL.ice, recolored: true, default: BY_ID["fire/fireball"].meta.options.palette });
  assert.deepEqual(fb.tags, BY_ID["fire/fireball"].meta.tags);
  assert.equal(fb.act, undefined);
  const ex = manifest.effects[1];
  assert.equal(ex.loop, false);
  assert.equal(ex.frames, Math.round(ex.duration * 30) + 1);
  assert.ok(ex.sheet.unusedCells >= 0 && ex.sheet.columns * ex.sheet.rows - ex.frames === ex.sheet.unusedCells);

  // every sidecar describes the same packed sheet
  const png = entries["fireball/pixjuice-fire-fireball.png"]; // the canvas double hands back raw RGBA
  assert.equal(png.length, 544 * 504 * 4);
  const ase = JSON.parse(decode(entries["fireball/pixjuice-fire-fireball.json"]));
  assert.equal(ase.frames.length, 36);
  assert.deepEqual(ase.meta.size, { w: 544, h: 504 });
  assert.deepEqual(ase.meta.pixjuice.palette, PAL.ice);
  const tres = decode(entries["fireball/pixjuice-fire-fireball.tres"]);
  assert.match(tres, /^\[gd_resource type="SpriteFrames" load_steps=38 format=3\]/);
  assert.match(tres, /path="pixjuice-fire-fireball\.png"/);
  assert.equal((tres.match(/\[sub_resource type="AtlasTexture"/g) ?? []).length, 36);
  assert.match(tres, /region = Rect2\(136, 0, 136, 56\)/);
  assert.match(tres, /"loop": true,/);
  const phaser = JSON.parse(decode(entries["fireball/pixjuice-fire-fireball.phaser.json"]));
  assert.equal(phaser.frames.length, 36);
    assert.deepEqual(phaser.frames[35], {
    filename: "frame_0035", frame: { x: 408, y: 448, w: 136, h: 56 }, rotated: false, trimmed: false,
    spriteSourceSize: { x: 0, y: 0, w: 136, h: 56 }, sourceSize: { w: 136, h: 56 },
  });
  assert.deepEqual(phaser.meta, { image: "pixjuice-fire-fireball.png", format: "RGBA8888", size: { w: 544, h: 504 }, scale: "1" });

  // progress: i / N with the effect's name, the frame while rendering, then encode, then the ZIP
  assert.deepEqual(
    progress.map((p) => [p.done, p.phase, p.frame ?? null, p.name]),
    [
      [0, "render", 6, "Fireball"], [0, "render", 12, "Fireball"], [0, "render", 18, "Fireball"], [0, "render", 24, "Fireball"],
      [0, "render", 30, "Fireball"], [0, "render", 36, "Fireball"], [0, "encode", null, "Fireball"],
      ...Array.from({ length: Math.floor(ex.frames / 6) }, (_, i) => [1, "render", (i + 1) * 6, "Explosion"]),
      [1, "encode", null, "Explosion"], [2, "zip", null, "Explosion"],
    ],
  );
  assert.ok(progress.every((p) => p.total === 2 && p.frames === (p.id === "fire/fireball" ? 36 : ex.frames)));
});

test("R4-B: PNG-only and other format mixes change the folders, not the manifest's facts", async (t) => {
  useCanvasMocks(t);
  const torch = BY_ID["fire/torch"];
  const only = await buildBatchZip([torch], options({ formats: {} }), { tick: instant });
  assert.deepEqual(Object.keys(unzipSync(new Uint8Array(await only.blob.arrayBuffer()))).sort(), ["LICENSE.txt", "README.txt", "manifest.json", "torch/pixjuice-fire-torch.png"]);
  assert.deepEqual(only.manifest.formats, ["png"]);
  assert.deepEqual(only.manifest.effects[0].files, ["pixjuice-fire-torch.png"]);
  assert.equal(only.manifest.palette.mode, "default");
  const phaserOnly = await buildBatchZip([torch], options({ formats: { phaser: true }, paletteTag: "personal", paletteName: "Aurora", ramp: ["#351525", "#ff00aa", "#ffffff"], locale: "zh" }), { tick: instant });
  assert.deepEqual(phaserOnly.manifest.formats, ["png", "phaser"]);
  assert.deepEqual(phaserOnly.manifest.palette, { mode: "personal", name: "Aurora", ramp: ["#351525", "#ff00aa", "#ffffff"] });
  assert.deepEqual(phaserOnly.manifest.effects[0].palette.applied, ["#351525", "#ff00aa", "#ffffff"]);
  assert.equal(phaserOnly.manifest.locale, "zh");
  assert.equal(phaserOnly.filename, "pixjuice-batch-personal-1fx.zip");
});

test("R4-B: a shared ramp recolors every effect except the twelve chain-built moves, which keep their pixels", (t) => {
  useCanvasMocks(t);
  // early and a third into the play: some effects (blunt-hit) only show the ramp in their first frames,
  // short one-shots are empty again by their last frame
  const frameAt = (entry, ramp, at) => {
    const frames = bareFrames(entry, batchStyle(entry, ramp));
    const last = Math.max(0, Math.round((frameCount(entry.meta) - 1) * at));
    let step = frames.next();
    for (let i = 0; i < last; i++) step = frames.next();
    return step.value;
  };
  const untouched = [];
  for (const [id, entry] of Object.entries(BY_ID)) {
    const same = [0.08, 0.3].every((at) => {
      const a = frameAt(entry, null, at), b = frameAt(entry, PAL.poison, at);
      return a.length === b.length && a.every((v, k) => v === b[k]);
    });
    if (same) untouched.push(id);
    assert.equal(isRecolorable(entry), id.split("/")[0] !== "moves", id);
  }
  assert.deepEqual(untouched, Object.keys(BY_ID).filter((id) => id.startsWith("moves/")));
  // the 61 other acts do take the ramp
  assert.equal(Object.values(BY_ID).filter((e) => e.mod.act).length, 73);
  assert.ok(!untouched.includes("lightning/electrified") && !untouched.includes("status/burning"));
});

test("R4-B: the manifest record says whether a ramp reached the effect", () => {
  const fireball = BY_ID["fire/fireball"], stomp = BY_ID["moves/earth-stomp"];
  const recolored = entryManifest(fireball, { n: 36, fps: 30 }, batchStyle(fireball, PAL.ice), ["a.png"]);
  assert.deepEqual(recolored.palette, { applied: PAL.ice, recolored: true, default: fireball.meta.options.palette });
  const move = entryManifest(stomp, { n: 100, fps: 30 }, batchStyle(stomp, PAL.ice), ["a.png"]);
  assert.deepEqual(move.palette, { applied: null, recolored: false, default: null });
  assert.ok(move.act && Array.isArray(move.act.poses));
  assert.equal(move.folder, "earth-stomp");
  const kept = entryManifest(fireball, { n: 36, fps: 30 }, batchStyle(fireball, null), []);
  assert.deepEqual(kept.palette, { applied: null, recolored: false, default: fireball.meta.options.palette });
});

test("R4-B: cancel stops between frames, reports nothing afterwards and downloads nothing", async (t) => {
  useCanvasMocks(t);
  const controller = new AbortController();
  const seen = [];
  await assert.rejects(
    buildBatchZip([BY_ID["fire/fireball"], BY_ID["fire/torch"]], options(), {
      signal: controller.signal, tick: instant,
      onProgress: (p) => { seen.push(p); if (p.phase === "render" && p.frame === 12) controller.abort(); },
    }),
    BatchCancelled,
  );
  assert.deepEqual(seen.map((p) => [p.done, p.phase, p.frame]), [[0, "render", 6], [0, "render", 12]]);
  assert.equal(seen.at(-1).name, "Fireball");

  // an already-aborted signal stops before anything renders
  const done = new AbortController();
  done.abort();
  let calls = 0;
  await assert.rejects(
    buildBatchZip([BY_ID["fire/torch"]], options(), { signal: done.signal, onProgress: () => calls++ }),
    (err) => err instanceof BatchCancelled && err.name === "AbortError",
  );
  assert.equal(calls, 0);

  // aborting during the ZIP phase (after the last effect) still yields nothing
  const late = new AbortController();
  await assert.rejects(
    buildBatchZip([BY_ID["fire/torch"]], options(), {
      signal: late.signal, tick: instant, onProgress: (p) => { if (p.phase === "encode") late.abort(); },
    }),
    BatchCancelled,
  );
});

test("R4-B: bad batches are refused before any rendering", async () => {
  await assert.rejects(buildBatchZip([], options()), /Nothing selected/);
  const tooMany = Object.values(BY_ID).slice(0, BATCH_LIMIT + 1);
  await assert.rejects(buildBatchZip(tooMany, options()), /at most 24 effects/);
});

test("R4-B: the batch yields to the event loop between frames and between effects", async (t) => {
  useCanvasMocks(t);
  let ticks = 0;
  const tick = async () => { ticks++; };
  await buildBatchZip([BY_ID["fire/fireball"], BY_ID["fire/torch"]], options(), { tick, yieldEvery: 10 });
  // fireball: 36 frames → 3 pauses; torch: one per 10 frames; plus one after each effect
  const torchFrames = Math.round(BY_ID["fire/torch"].meta.duration * 30) + (BY_ID["fire/torch"].meta.loop ? 0 : 1);
  assert.equal(ticks, 3 + Math.floor(torchFrames / 10) + 2);
});

test("R4-B: every batch string exists in five locales with matching interpolation, and the editor's presets are shared", async () => {
  const used = new Set();
  for (const file of ["effects/index.html", "src/main.ts", "src/lib/batch-export.ts"]) {
    for (const [, key] of readFileSync(join(new URL("..", import.meta.url).pathname, file), "utf8").matchAll(/"((?:batch\.[A-Za-z.]+)|effects\.specs)"/g)) used.add(key);
  }
  assert.ok(used.has("batch.readme") && used.has("effects.specs"));
  const slots = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
  const en = (await load("locales/en")).default;
  for (const locale of ["en", "zh", "ja", "ko", "es"]) {
    const dict = (await load(`locales/${locale}`)).default;
    for (const path of used) {
      const [group, key] = path.split(".");
      const s = dict[group]?.[key] ?? (locale === "en" ? undefined : en[group][key]);
      assert.equal(typeof dict[group]?.[key], "string", `${locale} ${path}`);
      assert.ok(dict[group][key].trim().length, `${locale} ${path}`);
      assert.deepEqual(slots(dict[group][key]), slots(en[group][key]), `${locale} ${path} interpolation`);
    }
  }
  // format keys the README builds from the format ids exist in every locale
  for (const fmt of ["Aseprite", "Godot", "Phaser"]) assert.ok(en.batch[`fmt${fmt}`]);
  // the editor and the library offer the same 27 ramps, and every preset is a real upstream palette
  assert.equal(PRESETS.length, 27);
  for (const p of PRESETS) assert.ok(Array.isArray(PAL[p.value]) && PAL[p.value].length >= 2, p.value);
});
