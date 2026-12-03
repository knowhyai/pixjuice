// Export pipeline: render an effect's frames offscreen (exactly like upstream tools/render.mjs --sheet),
// then pack them as a transparent PNG sprite sheet + Aseprite-style JSON, a GIF, or a single frame.

import { createFrame, clearFrame, createFx, composite, actTiming } from "pixelfx";
import type { Frame, FxOptions } from "pixelfx";
import { zlibSync } from "fflate";
import { crc32 } from "./crc32";
import { sheetFrame, sheetLayout } from "./sheet-layout";
import { GIFEncoder, quantize, applyPalette } from "gifenc";
import { frameCount, isScreen, type CatalogEntry } from "./fxinfo";
import type { PlayerStyle } from "./player";
import { placement, type Player } from "./player";
import { SITE_URL } from "./site";

export interface RenderedFrames {
  w: number;
  h: number;
  fps: number;
  n: number;
  /** RGBA over transparency, one per frame. */
  frames: Uint8ClampedArray[];
}

function fxOptionsFor(style: PlayerStyle): FxOptions {
  const { flip, angle } = placement(style);
  return {
    flip,
    angle,
    light: style.light,
    ...(style.palette ? { palette: style.palette } : {}),
    ...(style.seed !== null ? { seed: style.seed } : {}),
  };
}

/** Ease a glow cut off by the canvas edge out over the last E pixels, so it doesn't show as a box in game. */
function edgeFade(f: Frame, E = 8) {
  const { w, h, light: L } = f;
  for (let y = 0; y < h; y++) {
    const ey = Math.min(y, h - 1 - y);
    for (let x = 0; x < w; x++) {
      const e = Math.min(ey, x, w - 1 - x);
      if (e >= E) {
        x = w - 1 - E;
        continue;
      }
      const i = y * w + x;
      const l = L[i];
      if (!(l & 0xffffff)) continue;
      const u = (e + 0.5) / E;
      const k = u * u * (3 - 2 * u);
      L[i] =
        (l & 0xff000000) |
        Math.round((l & 255) * k) |
        (Math.round(((l >>> 8) & 255) * k) << 8) |
        (Math.round(((l >>> 16) & 255) * k) << 16);
    }
  }
}

/** The effect alone on transparency, frame by frame, like upstream renderFrames with margin 0 —
 *  the one renderer behind the sheet, GIF, APNG, engine and batch exports. Draining it gives
 *  RenderedFrames (renderBareFrames); the batch export pulls it with awaits so the page stays responsive. */
export function* bareFrames(entry: CatalogEntry, style: PlayerStyle): Generator<Uint8ClampedArray, RenderedFrames> {
  const meta = entry.meta;
  const [w, h] = meta.size;
  const [ox, oy] = meta.origin;
  const fps = meta.fps ?? 30;
  const n = frameCount(meta);
  const inst = createFx(entry.mod, { x: ox, y: oy, ...fxOptionsFor(style) });
  const bare = createFrame(w, h);
  const fade = !isScreen(meta);
  const frames: Uint8ClampedArray[] = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) inst.update(1 / fps);
    clearFrame(bare);
    inst.draw(bare);
    if (fade) edgeFade(bare);
    const rgba = composite(bare, new Uint8ClampedArray(w * h * 4), null) as Uint8ClampedArray;
    frames.push(rgba);
    yield rgba;
  }
  return { w, h, fps, n, frames };
}

/** The effect alone on transparency, every frame at once. */
export function renderBareFrames(entry: CatalogEntry, style: PlayerStyle): RenderedFrames {
  const frames = bareFrames(entry, style);
  let step = frames.next();
  while (!step.done) step = frames.next();
  return step.value;
}

/** One bare frame at a given effect time (snapped to the frame grid), for the single-frame export. */
export function renderBareFrameAt(entry: CatalogEntry, style: PlayerStyle, t: number): Uint8ClampedArray {
  const meta = entry.meta;
  const [w, h] = meta.size;
  const [ox, oy] = meta.origin;
  const fps = meta.fps ?? 30;
  const n = frameCount(meta);
  const idx = Math.max(0, Math.min(n - 1, Math.round(t * fps)));
  const inst = createFx(entry.mod, { x: ox, y: oy, ...fxOptionsFor(style) });
  const bare = createFrame(w, h);
  for (let i = 0; i < idx; i++) inst.update(1 / fps);
  clearFrame(bare);
  inst.draw(bare);
  if (!isScreen(meta)) edgeFade(bare);
  return composite(bare, new Uint8ClampedArray(w * h * 4), null) as Uint8ClampedArray;
}

/** Action previews include wind-up, hit stops, shake, and the actor. Export the actual displayed bitmap. */
export function exportCurrentFrame(player: Player, effectTime: number): Promise<Blob> {
  if (player.entry.mod.act) return canvasToBlob(player.canvas);
  const cv = document.createElement("canvas");
  const [w, h] = player.entry.meta.size;
  cv.width = w;
  cv.height = h;
  const pixels = renderBareFrameAt(player.entry, player.style, effectTime);
  cv.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(pixels), w, h), 0, 0);
  return canvasToBlob(cv);
}

/** Aseprite-style JSON sidecar, the same shape as upstream tools/render.mjs --sheet. */
export function sheetJson(
  entry: CatalogEntry,
  r: RenderedFrames,
  imageName: string,
  style: PlayerStyle,
): unknown {
  const { w, h, fps, n, frames } = r;
  const grid = sheetLayout(w, h, n);
  const m = entry.meta;
  const tag = entry.id.split("/")[1];
  const json: {
    frames: unknown[];
    meta: Record<string, unknown>;
  } = { frames: [], meta: {} };
  frames.forEach((_, i) => {
    json.frames.push({
      filename: `${tag} ${i}`,
      frame: sheetFrame(grid, i),
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w, h },
      sourceSize: { w, h },
      duration: Math.round(1000 / fps),
    });
  });
  const act = entry.mod.act ? actTiming(entry.mod) : null;
  json.meta = {
    app: "https://github.com/patch-gg/pixelfx",
    version: "1",
    image: imageName,
    format: "RGBA8888",
    size: { w: grid.width, h: grid.height },
    scale: "1",
    frameTags: [{ name: tag, from: 0, to: n - 1, direction: "forward" }],
    pixelfx: {
      id: entry.id,
      name: m.name,
      fps,
      loop: !!m.loop,
      frames: n,
      frameSize: [w, h],
      pivot: m.origin,
      columns: grid.cols,
      ...(act ? { act } : {}),
    },
    // what PixelArtVFX had dialed in when the sheet was exported
    pixjuice: {
      app: "PixelArtVFX",
      url: SITE_URL,
      category: entry.cat,
      palette: style.palette ?? entry.meta.options?.palette ?? null,
      seed: style.seed ?? entry.meta.options?.seed ?? null,
      flip: style.flipH !== style.flipV,
      angle: style.angle,
    },
  };
  return json;
}

/** Pack rendered frames into a transparent sprite-sheet canvas. */
export function sheetCanvas(r: RenderedFrames): HTMLCanvasElement {
  const { w, h, n, frames } = r;
  const grid = sheetLayout(w, h, n);
  const cv = document.createElement("canvas");
  cv.width = grid.width;
  cv.height = grid.height;
  const ctx = cv.getContext("2d")!;
  frames.forEach((f, i) => {
    const img = new ImageData(new Uint8ClampedArray(f), w, h);
    const { x, y } = sheetFrame(grid, i);
    ctx.putImageData(img, x, y);
  });
  return cv;
}

export function canvasToBlob(cv: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    cv.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encode failed"))), "image/png"),
  );
}

/** Nearest-neighbour upscale, so GIFs stay crisp at 2x/3x. */
function upscale(rgba: Uint8ClampedArray, w: number, h: number, k: number): Uint8ClampedArray {
  if (k === 1) return rgba;
  const out = new Uint8ClampedArray(w * k * h * k * 4);
  const src = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h);
  const dst = new Uint32Array(out.buffer);
  for (let y = 0; y < h * k; y++) {
    const sy = (y / k) | 0;
    for (let x = 0; x < w * k; x++) dst[y * w * k + x] = src[sy * w + ((x / k) | 0)];
  }
  return out;
}

/**
 * Animated GIF with transparency. One local color table per frame (pixel-art ramps differ frame to frame),
 * snapped to 1-bit alpha the way the format works.
 */
export async function buildGif(
  r: RenderedFrames,
  scale = 2,
  onProgress?: (done: number, total: number) => void,
): Promise<Blob> {
  const { w, h, fps, n, frames } = r;
  const gif = GIFEncoder();
  const delay = Math.max(2, Math.round(1000 / fps));
  for (let i = 0; i < n; i++) {
    const rgba = upscale(frames[i], w, h, scale);
    const palette = quantize(rgba, 256, { format: "rgba4444", oneBitAlpha: true });
    const index = applyPalette(rgba, palette, "rgba4444");
    let transparentIndex = palette.findIndex((c) => c.length === 4 && c[3] === 0);
    if (transparentIndex === -1 && palette.length < 256) {
      palette.push([0, 0, 0, 0]);
      transparentIndex = palette.length - 1;
    }
    gif.writeFrame(index, w * scale, h * scale, {
      palette,
      delay,
      repeat: 0,
      transparent: transparentIndex >= 0,
      transparentIndex: Math.max(0, transparentIndex),
      dispose: 2,
    });
    onProgress?.(i + 1, n);
    if (i % 4 === 3) await new Promise((res) => setTimeout(res, 0)); // keep the UI responsive
  }
  gif.finish();
  return new Blob([gif.bytes() as unknown as BlobPart], { type: "image/gif" });
}

function pngChunk(name: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(12 + data.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, data.length);
  bytes.set(new TextEncoder().encode(name), 4);
  bytes.set(data, 8);
  view.setUint32(8 + data.length, crc32(bytes.subarray(4, 8 + data.length)));
  return bytes;
}

/** Full-frame APNG in RGBA8. SOURCE blending replaces every pixel, including transparency. */
export async function buildApng(
  r: RenderedFrames,
  scale = 2,
  loop = true,
  onProgress?: (done: number, total: number) => void,
): Promise<Blob> {
  const width = r.w * scale;
  const height = r.h * scale;
  const header = new Uint8Array(13);
  const ihdr = new DataView(header.buffer);
  ihdr.setUint32(0, width);
  ihdr.setUint32(4, height);
  header.set([8, 6], 8); // 8 bits per channel, truecolor + alpha
  const animation = new Uint8Array(8);
  const actl = new DataView(animation.buffer);
  actl.setUint32(0, r.n);
  actl.setUint32(4, loop ? 0 : 1);
  const chunks = [
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    pngChunk("IHDR", header),
    pngChunk("acTL", animation),
  ];

  let sequence = 0;
  const rowBytes = width * 4;
  const scanlines = new Uint8Array((rowBytes + 1) * height);
  for (let i = 0; i < r.n; i++) {
    const control = new Uint8Array(26);
    const fctl = new DataView(control.buffer);
    fctl.setUint32(0, sequence++);
    fctl.setUint32(4, width);
    fctl.setUint32(8, height);
    // Use exact fractional seconds at the catalog's integer frame rates.
    fctl.setUint16(20, 1);
    fctl.setUint16(22, r.fps);
    chunks.push(pngChunk("fcTL", control));

    const rgba = upscale(r.frames[i], r.w, r.h, scale);
    for (let y = 0; y < height; y++) {
      scanlines.set(rgba.subarray(y * rowBytes, (y + 1) * rowBytes), y * (rowBytes + 1) + 1);
    }
    const compressed = zlibSync(scanlines, { level: 3 });
    if (i === 0) {
      chunks.push(pngChunk("IDAT", compressed));
    } else {
      const frame = new Uint8Array(4 + compressed.length);
      new DataView(frame.buffer).setUint32(0, sequence++);
      frame.set(compressed, 4);
      chunks.push(pngChunk("fdAT", frame));
    }
    onProgress?.(i + 1, r.n);
    if (i % 4 === 3) await new Promise((res) => setTimeout(res, 0));
  }
  chunks.push(pngChunk("IEND", new Uint8Array(0)));
  return new Blob(chunks, { type: "image/png" });
}

/** Save a blob as a download. */
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
