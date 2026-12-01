// Static preview stills for the effect landing pages (/effects/<slug>/): the effect's own frame
// (or, for acts, the whole performance) on its backdrop, rendered in Node at build time so crawlers
// and no-JS visitors get a real picture of the effect — and social feeds an OG image.
import {
  createFrame, clearFrame, createFx, createAct, composite, painterFor, drawActor, stockActor,
  actorAlphaOf, backdrop, actSpan, actBounds,
} from "pixelfx";
import { rasterText, textWidth } from "pixelfx/core/font";
import { encodePNG } from "./png.mjs";

/** The OG card: 1200×630 (1.91:1) with a title band. The canvas grows only if four stills cannot fit at 1×. */
export const PREVIEW = { width: 1200, height: 630, margin: 24, band: 60, gap: 14, border: 2 };
const BG = [0x0b, 0x0a, 0x10], LINE = [0x2b, 0x27, 0x40], TITLE = [0xdc, 0xd8, 0xec], DIM = [0x8d, 0x87, 0xa6];
const DEFAULT_META = { fps: 30, bg: "dark", loop: false, duration: 1, tags: [], options: {} };

export const isScreen = (meta) => meta.size[0] >= 320 && Math.abs(meta.size[0] / meta.size[1] - 16 / 9) < 0.05;
export const frameCount = (meta) => Math.max(1, Math.round(meta.duration * meta.fps) + (meta.loop ? 0 : 1));

/**
 * What one still shows. A plain effect: exactly its exported frame (meta.size) with the origin where
 * the effect sits, so the picture is the sprite you download. An act: the whole performance on the
 * 6:5 stage the catalog tile uses (mirrors Player.layout()), actor and target included.
 */
export function stageGeometry(entry) {
  const meta = { ...DEFAULT_META, ...entry.meta };
  if (entry.mod.act) {
    const b = actBounds(entry.mod);
    const y1 = Math.min(b.y1, 22); // an act happens above the floor: don't spend the tile on bricks
    const w = b.x1 - b.x0, h = y1 - b.y0;
    const W = Math.ceil(Math.max(w * 1.1, h * 1.1 * (6 / 5)));
    const H = Math.ceil(W / (6 / 5));
    return { W, H, x: Math.floor((W - w) / 2) - b.x0, y: Math.max(-b.y0 + 2, H - y1 - 2) };
  }
  const [W, H] = meta.size, [x, y] = meta.origin;
  return { W, H, x, y };
}

/** Candidate moments: evenly spaced for loops and acts; for one-shots, three per quarter of the play. */
export function sampleTimes(entry, count = 4) {
  const meta = { ...DEFAULT_META, ...entry.meta };
  const fps = meta.fps, n = frameCount(meta);
  if (entry.mod.act) {
    // a looping act has no end (actSpan → Infinity): one cycle of it is the span
    const { from } = actSpan(entry.mod);
    const to = meta.loop ? meta.duration : actSpan(entry.mod).to;
    const hits = (entry.mod.act.hits ?? []).slice().sort((a, b) => a.t - b.t);
    // wind-up, the instant before contact, the frozen contact frame, the follow-through
    const times = hits.length
      ? [hits[0].t - 0.36, hits[0].t - 0.06, hits[0].t + 0.04, hits[0].t + 0.33]
      : Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 0.5)) / count);
    return { times: times.map((t) => Math.min(to, Math.max(from, t))).sort((a, b) => a - b), pick: false };
  }
  if (meta.loop) return { times: Array.from({ length: count }, (_, i) => Math.round((i * n) / count) / fps), pick: false };
  // one-shots: the fullest frame of each quarter wins, so no tile shows an empty build-up or a faded tail
  const times = [], quarters = [];
  for (let q = 0; q < count; q++)
    for (const u of [0.06, 0.14, 0.2]) {
      times.push(Math.round(Math.min(0.97, (q + u) / count) * (n - 1)) / fps);
      quarters.push(q);
    }
  return { times, quarters, pick: true };
}

const ink = (frame) => {
  let k = 0;
  const C = frame.color, L = frame.light;
  for (let i = 0; i < C.length; i++) if (C[i] | (L[i] & 0xffffff)) k++;
  return k;
};

/** RGBA stills of the sampled moments, each W×H, backdrop and actor included, no screen shake. */
export function renderStills(entry) {
  const meta = { ...DEFAULT_META, ...entry.meta };
  const step = 1 / meta.fps;
  const { W, H, x, y } = stageGeometry(entry);
  const acted = !!entry.mod.act;
  const bg = meta.bg === "none" ? null : backdrop(meta.bg, W, H, y);
  const frame = createFrame(W, H);
  const inst = acted ? createAct(entry.mod, { x, y }) : createFx(entry.mod, { x, y });
  const actor = !acted && meta.actor ? inst.options.actor ?? stockActor() : null;
  const plan = sampleTimes(entry);
  const stills = [];
  const chosen = [];
  const show = (q) => {
    clearFrame(frame);
    if (acted) inst.draw(frame);
    else {
      inst.draw(frame, "back");
      if (actor)
        drawActor(painterFor(frame).place(x, y, false), actor, actorAlphaOf(entry.mod, Math.min(inst.t, meta.duration), inst.options));
      inst.draw(frame, "front");
    }
    const rgba = composite(frame, new Uint8ClampedArray(W * H * 4), bg);
    if (!plan.pick) stills.push(rgba);
    else {
      const fill = ink(frame);
      if (!chosen[q] || fill > chosen[q].fill) chosen[q] = { fill, rgba };
    }
  };
  plan.times.forEach((at, i) => {
    const target = Number.isFinite(at) ? at : meta.duration; // a bad target must never hang the build
    let guard = 0;
    while (inst.t < target - step / 2 && guard++ < 20000) inst.update(step); // whole frames up to the sampled moment (hit stops included)
    show(plan.quarters?.[i] ?? 0);
  });
  if (plan.pick) stills.push(...chosen.map((c) => c.rgba));
  return { W, H, stills };
}

/** Nearest-neighbour upscale of RGBA. */
export function upscale(rgba, w, h, k) {
  if (k === 1) return rgba;
  const out = new Uint8ClampedArray(w * k * h * k * 4), src = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h);
  const dst = new Uint32Array(out.buffer);
  for (let y = 0; y < h * k; y++) {
    const sy = (y / k) | 0;
    for (let x = 0; x < w * k; x++) dst[y * w * k + x] = src[sy * w + ((x / k) | 0)];
  }
  return out;
}

function text(img, imgW, imgH, str, x, y, font, k, rgb) {
  rasterText(str, font, (gx, gy) => {
    for (let yy = 0; yy < k; yy++)
      for (let xx = 0; xx < k; xx++) {
        const tx = x + gx * k + xx, ty = y + gy * k + yy;
        if (tx >= 0 && ty >= 0 && tx < imgW && ty < imgH) img.set([...rgb, 255], (ty * imgW + tx) * 4);
      }
  });
}

/**
 * Tile grid for all the stills inside a box: the largest whole-pixel scale wins, ties go to more rows.
 * k is 0 when even 1× overflows the box (the card then grows — frames are never dropped).
 */
export function tileLayout({ W, H }, count, boxW, boxH, gap) {
  let best = null;
  for (const [cols, rows] of [[count, 1], [2, 2], [3, 1], [2, 1], [1, 1]]) {
    if (cols * rows < count) continue;
    const tw = Math.floor((boxW - gap * (cols - 1)) / cols), th = Math.floor((boxH - gap * (rows - 1)) / rows);
    const k = Math.min(Math.floor(tw / W), Math.floor(th / H));
    if (!best || k > best.k || (k === best.k && rows > best.rows)) best = { cols, rows, k };
  }
  return best;
}

/** The preview card: title band plus the stills as bordered tiles, centered. Returns { width, height, png }. */
export function composePreview(entry, stills) {
  const meta = { ...DEFAULT_META, ...entry.meta };
  const n = frameCount(meta);
  const { width, height, margin, band, gap, border } = PREVIEW;
  const count = stills.stills.length;
  const boxW = width - margin * 2, boxH = height - band - margin * 2;
  let layout = tileLayout(stills, count, boxW, boxH, gap);
  let w = width, h = height;
  // stills that cannot fit even at 1× (a few large effects) grow the canvas instead of dropping frames
  if (layout.k < 1) {
    layout = { cols: Math.min(2, count), rows: Math.ceil(count / 2), k: 1 };
    w = Math.max(width, layout.cols * stills.W + gap * (layout.cols - 1) + margin * 2);
    h = Math.max(height, band + layout.rows * stills.H + gap * (layout.rows - 1) + margin * 2);
  }
  const img = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) img.set([...BG, 255], i * 4);
  text(img, w, h, meta.name.toUpperCase(), margin, margin - 4, "big", 5, TITLE);
  const facts = `${meta.size[0]}x${meta.size[1]}  ${n} FRAMES  ${meta.fps} FPS  ${meta.loop ? "LOOP" : "ONE-SHOT"}`;
  text(img, w, h, facts, w - margin - textWidth(facts, "mini") * 3, margin + 10, "mini", 3, DIM);
  const tw = layout.k * stills.W + border * 2, th = layout.k * stills.H + border * 2;
  const blockW = layout.cols * tw + gap * (layout.cols - 1), blockH = layout.rows * th + gap * (layout.rows - 1);
  const x0 = Math.floor((w - blockW) / 2), y0 = band + Math.floor((h - band - blockH) / 2);
  stills.stills.forEach((rgba, i) => {
    const x = x0 + (i % layout.cols) * (tw + gap), y = y0 + Math.floor(i / layout.cols) * (th + gap);
    for (let r = 0; r < th; r++)
      for (let c = 0; c < tw; c++) img.set([...LINE, 255], ((y + r) * w + x + c) * 4);
    const scaled = upscale(rgba, stills.W, stills.H, layout.k), sw = stills.W * layout.k;
    for (let r = 0; r < stills.H * layout.k; r++)
      img.set(scaled.subarray(r * sw * 4, (r + 1) * sw * 4), ((y + border + r) * w + x + border) * 4);
  });
  return { width: w, height: h, png: encodePNG(w, h, img), layout };
}
