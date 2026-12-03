import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { unzipSync } from "fflate";
import sharp from "sharp";
import { runnerImport } from "./r4b-helpers.mjs";

const load = async name => (await runnerImport(`./src/vfx-gen/${name}.ts`, {
  resolve: { alias: { gifenc: fileURLToPath(import.meta.resolve("gifenc/dist/gifenc.esm.js")) } },
})).module;
const { defaults, PALETTES, TEMPLATES, readSettings, writeSettings } = await load("settings");
const { createEffect, renderSequence } = await load("engine");
const { encodeSheet, encodeGif, encodeEngineZip, GIF_DARK_BACKGROUND } = await load("export");
const hash = frames => frames.reduce((digest, frame) => digest.update(frame), createHash("sha256")).digest("hex");
const bytes = async blob => Buffer.from(await blob.arrayBuffer());
const text = value => new TextDecoder().decode(value);

test("all eight templates generate distinct deterministic hard-edge transparent animations", () => {
  const signatures = new Set();
  for (const template of Object.keys(TEMPLATES)) {
    const settings = defaults(template);
    const frames = renderSequence(settings);
    assert.equal(frames.length, settings.frames);
    const signature = hash(frames);
    signatures.add(signature);
    assert.equal(signature, hash(renderSequence({ ...settings })), template);
    for (const changed of [
      { seed: "seed-variant" }, { colors: PALETTES.venom.map((c, i) => i === 0 ? "#020103" : c) },
      { count: 8 }, { speed: 145 }, { gravity: 95 }, { size: 1 },
    ]) assert.notEqual(signature, hash(renderSequence({ ...settings, ...changed })), `${template}: ${Object.keys(changed)}`);
    assert.notDeepEqual(frames[0], frames[4], template);
    assert.deepEqual(createEffect(settings)(4), frames[4], template);
    for (const frame of frames) {
      assert.equal(frame.length, settings.resolution ** 2 * 4);
      const alpha = new Set(frame.filter((_, i) => i % 4 === 3));
      assert.deepEqual(alpha, new Set([0, 255]), template);
    }
  }
  assert.equal(signatures.size, 8);
});

test("share parameters round-trip custom settings and reject unsupported values", () => {
  const custom = { ...defaults("coin-burst"), resolution: 96, frames: 24, fps: 20, colors: ["#123456", "#ffeedd", "#001122"],
    count: 80, speed: 25, size: 4, gravity: -100, loop: false, light: true, seed: "星 += ✦" };
  const url = writeSettings(custom, new URLSearchParams("keep=1"));
  assert.equal(url.get("keep"), "1");
  assert.deepEqual(readSettings(url), custom);
  const invalid = readSettings(new URLSearchParams("template=__proto__&resolution=32&frames=0&fps=none&count=-50&speed=bad&size=99&core=invalid"));
  assert.deepEqual(invalid, { ...defaults(), count: 8, size: 4 });
});

test("horizontal PNG decodes to the original left-to-right RGBA pixels", async () => {
  const settings = { ...defaults("summon-circle"), resolution: 96, frames: 24 };
  const frames = renderSequence(settings);
  const png = await bytes(encodeSheet(settings, frames));
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height, info.channels], [2304, 96, 4]);
  for (let y = 0; y < settings.resolution; y++) {
    for (const [i, frame] of frames.entries()) {
      const row = settings.resolution * 4;
      assert.deepEqual(data.subarray(y * info.width * 4 + i * row, y * info.width * 4 + (i + 1) * row),
        Buffer.from(frame.subarray(y * row, (y + 1) * row)));
    }
  }
});

test("GIF encodes all frames with bounded playback drift, correct alpha, and loop options", async () => {
  for (const fps of [12, 15, 20, 24]) {
    const settings = { ...defaults("loot-beam"), resolution: 48, frames: 24, fps, loop: true };
    const transparent = await bytes(encodeGif(settings, true));
    assert.equal(transparent.subarray(0, 6).toString(), "GIF89a");
    assert.ok(transparent.includes(Buffer.from("NETSCAPE2.0")));
    const image = sharp(transparent, { animated: true });
    const info = await image.metadata();
    assert.deepEqual([info.width, info.pageHeight, info.pages, info.hasAlpha], [48, 48, 24, true]);
    assert.ok(Math.abs(info.delay.reduce((a, b) => a + b, 0) - 24000 / fps) <= 5);
    const frames = renderSequence(settings);
    const rgba = await image.ensureAlpha().raw().toBuffer();
    for (const [i, frame] of frames.entries()) {
      for (let p = 3; p < frame.length; p += 4) {
        const rendered = rgba[i * frame.length + p];
        assert.equal(rendered, frame[p], `alpha for frame ${i} at ${fps} FPS`);
        if (rendered) assert.deepEqual(rgba.subarray(i * frame.length + p - 3, i * frame.length + p), Buffer.from(frame.subarray(p - 3, p)));
      }
    }
  }
  const dark = await bytes(encodeGif({ ...defaults("loot-beam"), loop: false }, false));
  assert.ok(!dark.includes(Buffer.from("NETSCAPE2.0")));
  const image = sharp(dark);
  assert.equal((await image.metadata()).hasAlpha, false);
  assert.deepEqual([...(await image.raw().toBuffer()).subarray(0, 3)], GIF_DARK_BACKGROUND);
});

test("engine ZIPs share the horizontal sheet and have correct regions, timing, and the full CC0 text", async () => {
  const settings = { ...defaults("shield-pulse"), resolution: 48, frames: 12, fps: 20, loop: false };
  const readme = readFileSync(new URL("../public/audio-scenes/licenses/CC0-1.0-legalcode.txt", import.meta.url), "utf8");
  const sheet = await bytes(encodeSheet(settings));
  const packages = {};
  for (const engine of ["godot", "phaser", "unity"]) {
    const zip = await encodeEngineZip(settings, engine);
    assert.equal(zip.type, "application/zip");
    const files = packages[engine] = unzipSync(await bytes(zip));
    assert.equal(text(files["LICENSE.txt"]), readme);
    assert.match(text(files["README.txt"]), /48 × 48 per frame · 576 × 48/);
    const png = Object.keys(files).find(path => path.endsWith(".png"));
    assert.deepEqual(Buffer.from(files[png]), sheet);
  }
  const path = "vfx/pixel-vfx-shield-pulse";
  const godot = text(packages.godot[`${path}/effect.tres`]);
  assert.ok(godot.includes(`path="res://${path}/effect.png"`));
  assert.equal([...godot.matchAll(/region = Rect2/g)].length, 12);
  assert.match(godot, /region = Rect2\(528, 0, 48, 48\)/);
  assert.match(godot, /"loop": false[\s\S]*"speed": 20/);
  const phaser = JSON.parse(text(packages.phaser["effect.json"]));
  assert.deepEqual(phaser.meta.size, { w: 576, h: 48 });
  assert.equal(phaser.frames.length, 12);
  assert.deepEqual(phaser.frames.at(-1).frame, { x: 528, y: 0, w: 48, h: 48 });
  assert.match(text(packages.phaser["play-effect.js"]), /frameRate: 20,\s+repeat: 0/);
  const unity = JSON.parse(text(packages.unity["effect.slices.json"]));
  assert.deepEqual([unity.columns, unity.rows, unity.frameCount, unity.rectOrigin, unity.textureImporter.maxTextureSize], [12, 1, 12, "bottom-left", 1024]);
  assert.deepEqual(unity.frames.at(-1).rect, { x: 528, y: 0, width: 48, height: 48 });
  assert.match(text(packages.unity["PixelVfxPlayer.cs"]), /fps = 20;\s+\[SerializeField\] private bool loop = false;/);
});
