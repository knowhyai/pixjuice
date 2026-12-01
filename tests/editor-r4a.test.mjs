import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import test from "node:test";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { runnerImport } from "vite";
import * as hammer from "pixelfx/fx/melee/hammer-smash";
import { pngChunks } from "./png-chunks.mjs";

async function load(name, config) {
  return (await runnerImport(`./src/lib/${name}.ts`, config)).module;
}

const { godotSpriteFrames, phaserAtlas, unitySliceSpec } = await load("engine-exports");
const { Player, defaultStyle } = await load("player");
const { normalizeEntry } = await load("fxinfo");
const { buildApng, exportCurrentFrame, sheetCanvas, sheetJson } = await load("exports", {
  resolve: { alias: { gifenc: fileURLToPath(import.meta.resolve("gifenc/dist/gifenc.esm.js")) } },
});
const { fetchLospecPalette } = await load("lospec");
const { readPalettes, savePalette, deletePalette, importedRamp, parsePastedPalette } = await load("editor-palettes");
const { HANDOFF_TTL, storeToolHandoff, takeToolHandoff } = await load("tool-handoff");

const atlas = { w: 6, h: 4, n: 5, fps: 24, loop: false, pivot: [2, 3], image: "effect.png" };
const expectedRects = [
  { x: 0, y: 0, w: 6, h: 4 }, { x: 6, y: 0, w: 6, h: 4 },
  { x: 0, y: 4, w: 6, h: 4 }, { x: 6, y: 4, w: 6, h: 4 },
  { x: 0, y: 8, w: 6, h: 4 },
];

test("R4-A: Godot 4 .tres references one atlas and every row-major region exactly once", () => {
  const tres = godotSpriteFrames(atlas);
  const sections = tres.trim().split("\n\n");
  assert.equal(sections[0], '[gd_resource type="SpriteFrames" load_steps=7 format=3]');
  assert.equal(sections[1], '[ext_resource type="Texture2D" path="effect.png" id="1_atlas"]');
  assert.equal(sections.length, 8);
  for (const [i, rect] of expectedRects.entries()) {
    const { x, y, w, h } = rect;
    assert.equal(sections[i + 2], `[sub_resource type="AtlasTexture" id="frame_000${i}"]
atlas = ExtResource("1_atlas")
region = Rect2(${x}, ${y}, ${w}, ${h})
filter_clip = true`);
  }
  const resource = sections.at(-1).replaceAll(/SubResource\("([^"]+)"\)/g, '"$1"').replace('&"default"', '"default"');
  const serialized = /^\[resource\]\nanimations = (\[\{[\s\S]+\}\])$/.exec(resource)?.[1];
  assert.ok(serialized, "animations must be an array of dictionaries");
  assert.deepEqual(JSON.parse(serialized), [{
    frames: expectedRects.map((_, i) => ({ duration: 1, texture: `frame_000${i}` })),
    loop: false, name: "default", speed: 24,
  }]);
  assert.match(godotSpriteFrames({ ...atlas, n: 1, loop: true }), /"loop": true,/);
});

test("R4-A: Phaser JSON Array atlas has the complete TexturePacker frame and meta schema", () => {
  const actual = JSON.parse(JSON.stringify(phaserAtlas(atlas)));
  assert.deepEqual(actual, {
    frames: expectedRects.map((frame, i) => ({
      filename: `frame_000${i}`, frame, trimmed: false, rotated: false,
      spriteSourceSize: { x: 0, y: 0, w: 6, h: 4 }, sourceSize: { w: 6, h: 4 },
    })),
    meta: { image: "effect.png", format: "RGBA8888", size: { w: 12, h: 12 }, scale: "1" },
  });
  assert.ok(actual.frames.every(({ frame: { x, y, w, h } }) => x + w <= 12 && y + h <= 12));
});

test("R4-A: Unity spec has normalized pivot, bottom-left rectangles and explicit importer settings", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(unitySliceSpec(atlas))), {
    image: "effect.png", width: 12, height: 12, cellWidth: 6, cellHeight: 4,
    columns: 2, rows: 3, frameCount: 5, fps: 24, loop: false, rectOrigin: "bottom-left",
    pivot: { x: 1 / 3, y: 0.25 },
    textureImporter: {
      textureType: "Sprite", spriteImportMode: "Multiple", spriteMeshType: "FullRect", filterMode: "Point",
      textureCompression: "Uncompressed", maxTextureSize: 32, alphaIsTransparency: true, mipmapEnabled: false, npotScale: "None",
    },
    frames: expectedRects.map(({ x, y, w, h }, i) => ({
      name: `frame_000${i}`, rect: { x, y: 8 - y, width: w, height: h },
    })),
  });
});

function memoryCanvas() {
  let pixels;
  const canvas = {
    width: 0, height: 0, style: {},
    getBoundingClientRect: () => ({ width: 0, height: 0 }),
    getContext: () => ctx,
    toBlob(cb, type) { cb(new Blob([pixels], { type })); },
    read: () => pixels,
  };
  const ctx = {
    createImageData: (w, h) => new ImageData(new Uint8ClampedArray(w * h * 4), w, h),
    clearRect() { pixels = new Uint8ClampedArray(canvas.width * canvas.height * 4); },
    putImageData(img, x, y) {
      pixels ??= new Uint8ClampedArray(canvas.width * canvas.height * 4);
      for (let row = 0; row < img.height; row++) {
        const destY = row + y;
        const left = Math.max(0, -x);
        const right = Math.min(img.width, canvas.width - x);
        if (destY < 0 || destY >= canvas.height || left >= right) continue;
        const src = row * img.width;
        pixels.set(img.data.subarray((src + left) * 4, (src + right) * 4), (destY * canvas.width + x + left) * 4);
      }
    },
  };
  return canvas;
}

function replaceGlobal(t, key, value) {
  const before = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { configurable: true, value });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, key, before);
    else delete globalThis[key];
  });
}

function useCanvasMocks(t) {
  replaceGlobal(t, "ImageData", class {
    constructor(data, width, height) { Object.assign(this, { data, width, height }); }
  });
}

test("R4-A: sprite sheet, engine configs and existing Aseprite JSON share pixel coordinates and omit the unused cell", (t) => {
  useCanvasMocks(t);
  replaceGlobal(t, "document", { createElement: memoryCanvas });
  const rendered = {
    ...atlas, frames: expectedRects.map((_, i) => new Uint8ClampedArray(6 * 4 * 4).fill(i + 1)),
  };
  const canvas = sheetCanvas(rendered);
  assert.deepEqual([canvas.width, canvas.height], [12, 12]);
  const entry = normalizeEntry("melee/hammer-smash", hammer);
  const ase = sheetJson(entry, rendered, atlas.image, defaultStyle(entry));
  const phaser = phaserAtlas(atlas);
  assert.deepEqual(ase.meta.size, phaser.meta.size);
  for (const { frame: { x, y, w, h } } of ase.frames) {
    const i = expectedRects.findIndex((rect) => rect.x === x && rect.y === y);
    assert.ok(i >= 0 && x + w <= canvas.width && y + h <= canvas.height);
    assert.equal(canvas.read()[4 * (y * canvas.width + x)], i + 1);
  }
  assert.equal(canvas.read()[4 * (8 * canvas.width + 6) + 3], 0);
});

test("R4-A: APNG encodes RGBA8, frame timing, monotonic sequence, CRCs and lossless sub-byte alpha values", async () => {
  const a = [81, 17, 64, 0], b = [15, 22, 31, 1], c = [24, 75, 12, 147], d = [9, 17, 8, 255];
  const frames = [new Uint8ClampedArray([...a, ...b]), new Uint8ClampedArray([...c, ...d])];
  const r = { w: 2, h: 1, fps: 24, n: 2, frames };
  const progress = [];
  const apng = await buildApng(r, 2, false, (...args) => progress.push(args));
  assert.equal(apng.type, "image/png");
  const chunks = pngChunks(Buffer.from(await apng.arrayBuffer()));
  assert.deepEqual(chunks.map(({ type }) => type), ["IHDR", "acTL", "fcTL", "IDAT", "fcTL", "fdAT", "IEND"]);
  assert.deepEqual([...chunks[0].data], [0, 0, 0, 4, 0, 0, 0, 2, 8, 6, 0, 0, 0]);
  assert.deepEqual([...chunks[1].data], [0, 0, 0, 2, 0, 0, 0, 1]);
  for (const [i, ix] of [2, 4].entries()) {
    const ctl = chunks[ix].data;
    assert.equal(ctl.length, 26);
    assert.deepEqual([ctl.readUInt32BE(0), ctl.readUInt32BE(4), ctl.readUInt32BE(8)], [i, 4, 2]);
    assert.equal(ctl.subarray(12, 20).some(Boolean), false);
    assert.deepEqual([ctl.readUInt16BE(20), ctl.readUInt16BE(22), ctl[24], ctl[25]], [1, 24, 0, 0]);
  }
  assert.equal(chunks[5].data.readUInt32BE(0), 2);
  // inflateSync independently checks the zlib Adler-32 trailer as well.
  const row = (first, second) => [0, ...first, ...first, ...second, ...second];
  assert.deepEqual([...inflateSync(chunks[3].data)], [...row(a, b), ...row(a, b)]);
  assert.deepEqual([...inflateSync(chunks[5].data.subarray(4))], [...row(c, d), ...row(c, d)]);
  assert.deepEqual(progress, [[1, 2], [2, 2]]);
  const loop = pngChunks(Buffer.from(await (await buildApng(r, 1, true)).arrayBuffer()));
  assert.equal(loop[1].data.readUInt32BE(4), 0);
});

test("R4-A: current-frame PNG uses the paused act bitmap at negative wind-up and in hit stop", async (t) => {
  useCanvasMocks(t);
  replaceGlobal(t, "window", { devicePixelRatio: 1 });
  // A separate effect renderer would miss the hit stop and cannot see the stage or its backdrop.
  replaceGlobal(t, "document", { createElement: () => assert.fail("act export re-rendered off-stage") });
  const entry = normalizeEntry("melee/hammer-smash", hammer);
  const style = { ...defaultStyle(entry), backdrop: "none", playing: false };
  const canvas = memoryCanvas();
  const player = new Player(canvas, entry, 1.2, 1.25, style);
  player.seek(-0.3);
  assert.ok(player.t < 0);
  const windup = Buffer.from(canvas.read());
  assert.ok(windup.some(Boolean));

  async function assertSnapshot() {
    const output = await exportCurrentFrame(player, player.t);
    assert.equal(output.type, "image/png");
    assert.deepEqual(Buffer.from(await output.arrayBuffer()), Buffer.from(canvas.read()));
  }
  await assertSnapshot();
  player.seek(player.span().from);
  style.playing = true;
  for (let i = 0; i < 28; i++) player.tick(1 / 30);
  const hit = player.t;
  player.tick(1 / 30);
  assert.ok(hit > 0 && hit < 0.2);
  assert.equal(player.t, hit, "the live act must be in hit stop");
  style.playing = false;
  assert.notDeepEqual(Buffer.from(canvas.read()), windup);
  await assertSnapshot();
});

test("R4-A: Hex imports are validated, deduplicated and mapped from darkest to brightest within the share-link limit", () => {
  assert.deepEqual(importedRamp(parsePastedPalette("#fff, ff0000\n#000\n#000000")), ["#000000", "#ff0000", "#ffffff"]);
  assert.deepEqual(importedRamp(parsePastedPalette("#08f #00a #999")), ["#0000aa", "#0088ff", "#999999"]);
  assert.deepEqual(parsePastedPalette("dead-beef"), []);
  assert.deepEqual(parsePastedPalette("#000 #fff invalid"), []);
  assert.deepEqual(importedRamp(parsePastedPalette("#fff #fff")), []);
  const colors = Array.from({ length: 17 }, (_, i) => [i * 15, i * 15, i * 15]).reverse();
  const ramp = importedRamp(colors);
  assert.deepEqual([ramp.length, ramp[0], ramp.at(-1)], [16, "#000000", "#f0f0f0"]);
});

test("R4-A: Lospec public API validation and network timeout", async () => {
  const request = async (url, { signal }) => {
    assert.equal(url, "https://lospec.com/palette-list/pico-8.json");
    assert.equal(signal.aborted, false);
    return Response.json({ name: "PICO-8", colors: ["000000", "fff1e8"] });
  };
  assert.deepEqual(await fetchLospecPalette("PICO-8", request), {
    name: "PICO-8", colors: [[0, 0, 0], [255, 241, 232]],
  });
  await assert.rejects(fetchLospecPalette("../pico-8", request), /Invalid Lospec slug/);
  await assert.rejects(fetchLospecPalette("pico-8", async () => Response.json({ colors: ["broken"] })), /Invalid Lospec palette/);
  await assert.rejects(fetchLospecPalette("missing", async () => new Response("", { status: 404 })), /404/);
  const pending = (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
  });
  await assert.rejects(fetchLospecPalette("apollo", pending, 5), { name: "AbortError" });
});

test("R4-A: named ramps persist independently, tolerate corrupt entries, and can be applied after reopening", () => {
  const map = new Map([["pixjuice-palette:corrupt", "{"]]);
  const storage = {
    get length() { return map.size; }, key: (i) => [...map.keys()][i],
    getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
  const ramp = ["#351525", "#ff00aa", "#ffffff"];
  savePalette(storage, " Aurora ", ramp);
  savePalette(storage, "Ice", ["#010102", "#88ffff"]);
  assert.deepEqual(readPalettes(storage), [{ name: "Aurora", ramp }, { name: "Ice", ramp: ["#010102", "#88ffff"] }]);
  deletePalette(storage, "Aurora");
  assert.deepEqual(readPalettes(storage), [{ name: "Ice", ramp: ["#010102", "#88ffff"] }]);
  assert.throws(() => savePalette(storage, " ", ramp), /Invalid palette/);
  assert.throws(() => savePalette(storage, "Invalid", ["#gggggg", "#ffffff"]), /Invalid palette/);
});

test("R4-A: IndexedDB handoffs preserve the Blob and grid, consume atomically, and purge expired entries", async (t) => {
  replaceGlobal(t, "indexedDB", new IDBFactory());
  replaceGlobal(t, "IDBKeyRange", IDBKeyRange);
  const pngBytes = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
  const image = { blob: new Blob([pngBytes], { type: "image/png" }), filename: "fx.png", effectName: "Fireball",
    cellW: 6, cellH: 4, cols: 3, rows: 2, frameCount: 5, fps: 24, loop: false };
  const id = await storeToolHandoff("sheet", image, 0);
  assert.equal(await takeToolHandoff("upscaler", id, 1), null);
  const outcomes = await Promise.all([takeToolHandoff("sheet", id, 2), takeToolHandoff("sheet", id, 2)]);
  assert.equal(outcomes.filter(Boolean).length, 1);
  const received = outcomes.find(Boolean);
  for (const key of Object.keys(image).filter((k) => k !== "blob")) assert.equal(received[key], image[key]);
  assert.equal(received.blob.type, "image/png");
  assert.deepEqual(new Uint8Array(await received.blob.arrayBuffer()), pngBytes);
  const stale = await storeToolHandoff("upscaler", image, 0);
  const fresh = await storeToolHandoff("upscaler", image, HANDOFF_TTL);
  assert.equal(await takeToolHandoff("upscaler", stale, 10), null, "writing a new handoff physically prunes expired entries");
  assert.ok(await takeToolHandoff("upscaler", fresh, HANDOFF_TTL + 1));
  assert.equal(await takeToolHandoff("upscaler", "invalid"), null);
});

test("R4-A: storage-unavailable handoff rejects instead of navigating with a missing payload", async (t) => {
  replaceGlobal(t, "indexedDB", { open() { throw new DOMException("Storage disabled", "SecurityError"); } });
  await assert.rejects(storeToolHandoff("sheet", {}), { name: "SecurityError" });
});

test("R4-A: every new UI and import-guide string has five locale entries with matching interpolation", async () => {
  const { default: en } = (await runnerImport("./src/lib/locales/en.ts")).module;
  const expected = new Set(Object.keys(en.r4).map((key) => `r4.${key}`).concat(Object.keys(en.handoff).map((key) => `handoff.${key}`)));
  const used = new Set();
  for (const file of ["editor/index.html", "src/editor.ts", "src/upscaler.ts", "src/lib/tool-handoff-ui.ts"]) {
    const source = readFileSync(file, "utf8");
    for (const [, key] of source.matchAll(/"((?:r4|handoff)\.[a-zA-Z]+)"/g)) used.add(key);
  }
  assert.deepEqual([...used].sort(), [...expected].sort());
  for (const locale of ["zh", "ja", "ko", "es"]) {
    const { default: dict } = (await runnerImport(`./src/lib/locales/${locale}.ts`)).module;
    for (const path of expected) {
      const [group, key] = path.split(".");
      assert.equal(typeof dict[group][key], "string", `${locale} ${path}`);
      assert.ok(dict[group][key].trim().length);
      const slots = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
      assert.deepEqual(slots(dict[group][key]), slots(en[group][key]), `${locale} ${path} interpolation`);
    }
  }
});
