import { mkdir } from "node:fs/promises";
import { join } from "node:path";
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

export async function prepareHomeMedia(outDir, downloads, mods) {
  await mkdir(join(outDir, "previews/home"), { recursive: true });
  await writeStage(outDir, downloads.props.get("barrel-wood").frame);
  const source = await sharp("public/previews/home/generator.webp").ensureAlpha().raw().toBuffer();
  for (let i = 0; i < source.length; i += 4) {
    // The old preview baked a near-black transparency checker into the image.
    // Its portal pixels are much brighter, so retain those over the shared stage.
    if (Math.max(source[i], source[i + 1], source[i + 2]) < 60) source[i + 3] = 0;
  }
  const background = await pixelResize(sharp(dungeon(), raw(stageWidth, stageHeight)), 480, 270).png().toBuffer();
  await sharp(background).composite([{ input: source, raw: { width: 480, height: 270, channels: 4 } }]).webp(webp).toFile(join(outDir, "previews/home/generator.webp"));
  for (const [id, slug] of shelfEffects) await writeShelf(outDir, slug, mods[id]);
}
