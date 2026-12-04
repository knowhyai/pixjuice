import { mkdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import sharp from "sharp";
import {
  stageWidth, stageHeight, defaultEffect, effectRenderer, heroPoster,
  posterTime, stageBackground, stageEffectRenderer, stageLayout,
} from "../../src/home-stage.mjs";

export const shelfEffects = [
  ["fire/fireball", "fire"], ["ice/frost-nova", "ice"], ["lightning/lightning-strike", "lightning"],
  ["melee/sword-slash", "slash"], ["explosions/small-explosion", "explosion"],
  ["holy/heal-aoe", "heal"], ["nature/poison-cloud", "poison"], ["arcane/arcane-orb", "magic"],
];

export const homeSounds = [
  "kenney-impact-punch-heavy-000", "kenney-interface-confirmation-001",
  "kenney-rpg-handle-coins", "kenney-impact-footstep-concrete-000",
];

const pixelResize = (image, width, height) => image.resize(width, height, { fit: "fill", kernel: "nearest" });
const raw = (width, height) => ({ raw: { width, height, channels: 4 } });
const webp = { quality: 89 };

function dungeon() {
  const rgba = new Uint8Array(stageWidth * stageHeight * 4);
  for (let y = 0; y < stageHeight; y++) {
    const row = Math.floor(y / 14);
    for (let x = 0; x < stageWidth; x++) {
      const brickX = (x + row % 2 * 23) % 46;
      const grain = ((x >> 1) * 97 ^ (y >> 1) * 71) % 9;
      const light = Math.max(0, 1 - Math.hypot((x - 205) / 188, (y - 119) / 146));
      const seam = brickX === 0 || y % 14 === 0;
      const bevel = brickX === 1 || y % 14 === 1;
      const shadow = 10 * Math.max(0, 1 - Math.hypot((x - 229) / 32, (y - 144) / 8));
      const value = Math.max(0, Math.round(12 + light * (21 + grain * .52 - (seam ? 10 : bevel ? -3 : 0)) - shadow));
      rgba.set([value + 3, value, value + Math.round(11 * (1 - light)), 255], (y * stageWidth + x) * 4);
    }
  }
  return Buffer.from(rgba);
}

function peaks(wav) {
  let offset = 12, channels = 0, data;
  while (offset + 8 <= wav.length) {
    const id = wav.toString("ascii", offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === "fmt ") {
      if (wav.readUInt16LE(start) !== 1 || wav.readUInt16LE(start + 14) !== 16) throw new Error("Expected PCM16 audio");
      channels = wav.readUInt16LE(start + 2);
    }
    if (id === "data") data = wav.subarray(start, start + size);
    offset = start + size + (size % 2);
  }
  if (!channels || !data) throw new Error("Missing WAV samples");
  const samples = Math.floor(data.length / (channels * 2));
  return Array.from({ length: 27 }, (_, bin) => {
    const from = Math.floor(samples * bin / 27) * channels;
    const to = Math.floor(samples * (bin + 1) / 27) * channels;
    let peak = 0;
    for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(data.readInt16LE(i * 2)));
    return Math.max(2, Math.round(22 * Math.sqrt(peak / 32768)));
  });
}

async function writeStage(outDir, frame) {
  const background = dungeon();
  const dims = raw(stageWidth, stageHeight);
  await sharp(background, dims).webp({ lossless: true }).toFile(join(outDir, stageBackground));
  const renderer = stageEffectRenderer(defaultEffect);
  const { barrel, effect } = stageLayout(defaultEffect, posterTime, renderer);
  const sprite = await pixelResize(sharp(join(outDir, frame)), barrel.size, barrel.size)
    .modulate({ brightness: barrel.flash ? 1.5 : 1 }).png().toBuffer();
  const pixels = Buffer.from(renderer.render(posterTime));
  const image = await pixelResize(sharp(pixels, raw(renderer.width, renderer.height)), effect.width, effect.height)
    .extract({ left: -effect.x, top: 0, width: effect.width + effect.x, height: effect.height })
    .png().toBuffer();
  const stage = await sharp(background, dims).composite([
    { input: sprite, left: barrel.x, top: barrel.y },
    { input: image, left: 0, top: effect.y },
  ]).png().toBuffer();
  await pixelResize(sharp(stage), 960, 540).webp(webp).toFile(join(outDir, heroPoster));
}

async function writeShelf(outDir, slug, mod) {
  const renderer = effectRenderer(mod);
  const width = 480, height = 270;
  const scale = Math.min(width * .88 / renderer.width, height * .86 / renderer.height);
  const w = Math.round(renderer.width * scale), h = Math.round(renderer.height * scale);
  const bg = Buffer.from(dungeon());
  const background = await pixelResize(sharp(bg, raw(stageWidth, stageHeight)), width, height).raw().toBuffer();
  const frames = [];
  const duration = Math.min(mod.meta.duration, 2.1);
  for (let i = 0; i < 12; i++) {
    const rgba = renderer.render(duration * (i + .5) / 12);
    const layer = await pixelResize(sharp(Buffer.from(rgba), raw(renderer.width, renderer.height)), w, h).png().toBuffer();
    const frame = await sharp(background, raw(width, height)).composite([
      { input: layer, left: Math.floor((width - w) / 2), top: Math.floor((height - h) / 2) },
    ]).removeAlpha().raw().toBuffer();
    const weight = rgba.reduce((sum, value, index) => sum + (index % 4 === 3 ? Math.sqrt(value) : 0), 0);
    frames.push({ frame, weight });
  }
  const poster = frames.reduce((best, next) => next.weight > best.weight ? next : best);
  await sharp(poster.frame, { raw: { width, height, channels: 3 } }).webp(webp)
    .toFile(join(outDir, `previews/home/${slug}.webp`));
  await sharp(Buffer.concat(frames.map(item => item.frame)), {
    raw: { width, height: height * frames.length, pageHeight: height, channels: 3 },
  }).webp({ quality: 77, loop: 0, delay: Math.round(duration * 1000 / frames.length) })
    .toFile(join(outDir, `previews/home/${slug}-motion.webp`));
}

export async function prepareHomeMedia(outDir, downloads, audio, mods) {
  await mkdir(join(outDir, "previews/home"), { recursive: true });
  await writeStage(outDir, downloads.props.get("barrel-wood").frame);
  for (const [id, slug] of shelfEffects) await writeShelf(outDir, slug, mods[id]);
  return Promise.all(homeSounds.map(async id => {
    const clip = audio.items.find(item => item.id === id && item.license_id === "CC0-1.0");
    const wav = "/audio-scenes/wav/" + basename(clip.download_path).replace(/\.ogg$/, ".wav");
    return { ogg: clip.download_path, wav, peaks: peaks(await readFile(join("public", wav))) };
  }));
}
