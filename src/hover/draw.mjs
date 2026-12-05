// Pixel drawing kit shared by the R11 hover previews (entry: src/lib/hover-preview.ts).
//
// A preview draws into a small logical stage — 160×90 for the pixel scenes — using whole-pixel
// rectangles only; the browser scales that canvas up with `image-rendering: pixelated`. Every
// scene is a pure function of time (seconds since the preview started), so a frame renders
// anywhere (browser, Node test, contact sheet) and a restart carries no state.

/** Logical pixel stage; scenes keep the action inside x 12–148 so 16:10 cards crop nothing vital. */
export const STAGE = [160, 90];

// Colours follow the site tokens (src/style.css) plus the lab previews' navy backdrops.
export const C = {
  ink: "#0b0a10",
  sky: ["#22213a", "#1e1d33", "#1b1a2d", "#181728", "#161523"],
  floor: "#131220", floorEdge: "#2f2c4a", floorLine: "#1b1a2b",
  star: "#3d3a5a", starLit: "#7d78a6",
  text: "#dcd8ec", dim: "#8d87a6", faint: "#5d5878",
  red: "#ff4d6d", redDark: "#c92d4e", redInk: "#2a0c16",
  cyan: "#4cd7ff", cyanDeep: "#22b8e6", cyanInk: "#0d3542",
  good: "#57e389", goodDark: "#2fae66", goodInk: "#0c2a1a",
  gold: "#ffcc63", goldDeep: "#f59e0b",
  purple: "#b7aaf5", purpleDeep: "#7c6fd6", purpleInk: "#241f45",
  white: "#ffffff", steel: "#e8e6f2", steelDark: "#8f89ad",
  panel: "#1b1930", panel2: "#24213b", line: "#3a3658",
  orange: "#ff8a3d",
};

export const clamp = (value, lo = 0, hi = 1) => (value < lo ? lo : value > hi ? hi : value);
export const lerp = (a, b, t) => a + (b - a) * t;
/** How far t has travelled from start to end, clamped to 0–1. */
export const span = (t, start, end) => clamp((t - start) / (end - start));
export const easeOut = t => 1 - Math.pow(1 - t, 3);
export const easeIn = t => t * t * t;
export const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutExpo = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
/** Decelerates past the target and settles back; bounce 0.1–0.3 for UI, more for playful pops. */
export const easeOutBack = (t, bounce = 1.9) => {
  const u = t - 1;
  return 1 + (bounce + 1) * u * u * u + bounce * u * u;
};
/** Exponential decay: 1 at t=0, falling towards 0 at the given rate. */
export const decay = (t, rate) => Math.exp(-rate * t);

/** Deterministic 0–1 noise: the same index and salt give the same value, so particles scatter
 *  identically on every cycle and a frame stays a pure function of time. */
export function noise(i, salt = 0) {
  let x = Math.imul((i + 1) * 374761393 + salt * 668265263, 1274126177);
  x = Math.imul(x ^ (x >>> 13), 1103515245);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
export const spread = (i, lo, hi, salt = 0) => lo + (hi - lo) * noise(i, salt);

function channels(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const hexOf = n => n.toString(16).padStart(2, "0");
/** Mix two #rrggbb colours: 0 → a, 1 → b. */
export function mix(a, b, t) {
  const x = channels(a), y = channels(b), u = clamp(t);
  return "#" + [0, 1, 2].map(i => hexOf(Math.round(lerp(x[i], y[i], u)))).join("");
}

/** One whole-pixel rectangle. */
export function rect(ctx, color, x, y, w = 1, h = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

/**
 * Blit a sprite drawn as text rows ("." is transparent) with whole-pixel scaling, so a squash or
 * stretch stays blocky instead of blurring. Anchors are fractions of the scaled sprite.
 * @template {CanvasRenderingContext2D} T
 * @param {T} ctx
 * @param {readonly string[]} rows
 * @param {Record<string, string>} colors character → colour
 */
export function sprite(ctx, rows, x, y, colors, { flip = false, alpha = 1, tint = null, sx = 1, sy = 1, ax = 0, ay = 0, clip = null } = {}) {
  const w = rows[0].length, h = rows.length;
  const dw = Math.max(1, Math.round(w * sx)), dh = Math.max(1, Math.round(h * sy));
  const ox = Math.round(x - ax * dw), oy = Math.round(y - ay * dh);
  const alpha0 = ctx.globalAlpha;
  if (alpha < 1) ctx.globalAlpha = alpha0 * alpha;
  // `clip` limits the blit to a band of source rows (a reel window) without a canvas clip region
  const fromRow = clip ? Math.max(0, Math.floor(clip[0] * sy)) : 0, toRow = clip ? Math.min(dh, Math.ceil(clip[1] * sy)) : dh;
  for (let j = fromRow; j < toRow; j++) {
    const row = rows[Math.min(h - 1, Math.floor(j / sy))];
    let run = -1, color = null;
    for (let i = 0; i <= dw; i++) {
      let ch = ".";
      if (i < dw) {
        const source = Math.min(w - 1, Math.floor(i / sx));
        ch = row[flip ? w - 1 - source : source];
      }
      const next = ch === "." ? null : tint || colors[ch];
      if (next !== color || i === dw) {
        if (color && run >= 0) {
          ctx.fillStyle = color;
          ctx.fillRect(ox + run, oy + j, i - run, 1);
        }
        run = i;
        color = next;
      }
    }
  }
  ctx.globalAlpha = alpha0;
}

// 3×5 micro font, one column of spacing per glyph (advance 4). Digits, capitals, and the marks
// the previews need; text is kept to numbers and language-neutral symbols where possible.
export const FONT = {
  "0": ["111", "101", "101", "101", "111"], "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"], "3": ["111", "001", "011", "001", "111"],
  "4": ["101", "101", "111", "001", "001"], "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"], "7": ["111", "001", "001", "010", "010"],
  "8": ["111", "101", "111", "101", "111"], "9": ["111", "101", "111", "001", "111"],
  "A": ["111", "101", "111", "101", "101"], "B": ["110", "101", "110", "101", "110"],
  "C": ["011", "100", "100", "100", "011"], "D": ["110", "101", "101", "101", "110"],
  "E": ["111", "100", "110", "100", "111"], "F": ["111", "100", "110", "100", "100"],
  "G": ["011", "100", "101", "101", "011"], "H": ["101", "101", "111", "101", "101"],
  "I": ["111", "010", "010", "010", "111"], "J": ["011", "001", "001", "101", "010"],
  "K": ["101", "101", "110", "101", "101"], "L": ["100", "100", "100", "100", "111"],
  "M": ["101", "111", "111", "101", "101"], "N": ["110", "101", "101", "101", "101"],
  "O": ["010", "101", "101", "101", "010"], "P": ["110", "101", "110", "100", "100"],
  "Q": ["010", "101", "101", "110", "011"], "R": ["110", "101", "110", "101", "101"],
  "S": ["011", "100", "010", "001", "110"], "T": ["111", "010", "010", "010", "010"],
  "U": ["101", "101", "101", "101", "111"], "V": ["101", "101", "101", "101", "010"],
  "W": ["101", "101", "111", "111", "101"], "X": ["101", "101", "010", "101", "101"],
  "Y": ["101", "101", "010", "010", "010"], "Z": ["111", "001", "010", "100", "111"],
  "!": ["1", "1", "1", "0", "1"], "×": ["000", "101", "010", "101", "000"],
  "+": ["000", "010", "111", "010", "000"], "-": ["000", "000", "111", "000", "000"],
  ":": ["0", "1", "0", "1", "0"], ".": ["0", "0", "0", "0", "1"], ",": ["00", "00", "00", "01", "10"],
  "/": ["001", "001", "010", "100", "100"], "%": ["101", "001", "010", "100", "101"],
  "▲": ["010", "111", "000", "000", "000"], "▼": ["000", "000", "000", "111", "010"],
  "♥": ["000", "101", "111", "010", "000"], "★": ["010", "111", "111", "101", "000"],
  "►": ["100", "110", "111", "110", "100"], "◄": ["001", "011", "111", "011", "001"],
};

export const textWidth = (value, scale = 1) => value.length * 4 * scale - scale;

/** Pixel text with a one-stage drop shadow for legibility over busy stages (scale ≥ 2). */
export function text(ctx, value, x, y, color, scale = 1, { align = "left", alpha = 1, shadow = scale >= 2 } = {}) {
  const left = Math.round(align === "center" ? x - textWidth(value, scale) / 2 : align === "right" ? x - textWidth(value, scale) : x);
  const top = Math.round(y), alpha0 = ctx.globalAlpha;
  if (alpha < 1) ctx.globalAlpha = alpha0 * alpha;
  for (const [pass, fill, offset] of shadow ? [[0, C.ink, scale], [1, color, 0]] : [[1, color, 0]]) {
    ctx.fillStyle = fill;
    let cx = left;
    for (const ch of value) {
      const glyph = FONT[ch];
      if (glyph) {
        for (let row = 0; row < 5; row++) for (let col = 0; col < glyph[row].length; col++)
          if (glyph[row][col] === "1") ctx.fillRect(cx + col * scale + offset, top + row * scale + offset, scale, scale);
      }
      cx += 4 * scale;
    }
  }
  ctx.globalAlpha = alpha0;
}

/** Bresenham line, one pixel thick. */
export function line(ctx, x0, y0, x1, y1, color, alpha = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  const alpha0 = ctx.globalAlpha;
  if (alpha < 1) ctx.globalAlpha = alpha0 * alpha;
  ctx.fillStyle = color;
  let err = dx + dy;
  for (;;) {
    ctx.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
  ctx.globalAlpha = alpha0;
}

/** Pixel-circle outline (a shockwave); `squash` < 1 flattens it onto the ground. */
export function ring(ctx, cx, cy, radius, color, alpha = 1, squash = 1) {
  const r = Math.round(radius);
  if (r < 1) return;
  const seen = new Set(), steps = Math.max(12, r * 8);
  const alpha0 = ctx.globalAlpha;
  if (alpha < 1) ctx.globalAlpha = alpha0 * alpha;
  ctx.fillStyle = color;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r * squash);
    const key = y * 1000 + x;
    if (seen.has(key)) continue;
    seen.add(key);
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.globalAlpha = alpha0;
}

/**
 * The shared navy backdrop: banded sky, star field and a receding floor. `t` twinkles the stars.
 * `ceiling` keeps the motes below a band the scene covers with interface.
 */
export function background(ctx, t, ground = 68, ceiling = 6) {
  const [w, h] = STAGE, band = ground / C.sky.length;
  C.sky.forEach((color, i) => rect(ctx, color, 0, Math.round(i * band), w, Math.ceil(band)));
  rect(ctx, C.floor, 0, ground, w, h - ground);
  rect(ctx, C.floorEdge, 0, ground, w, 1);
  for (const [dy, color] of [[5, "#1c1b2c"], [12, "#191827"], [21, "#171624"]]) rect(ctx, color, 0, ground + dy, w, 1);
  for (let i = 0; i < 16; i++) {
    const x = Math.floor(noise(i, 11) * w), y = 4 + Math.floor(noise(i, 23) * (ground - 32));
    const glow = Math.sin(t * 1.7 + i * 1.9);
    rect(ctx, glow > 0.45 ? C.starLit : glow > -0.3 ? C.star : "#2e2b46", x, y, 1, 1);
  }
  motes(ctx, t, ground, 10, 2, ceiling);
}

/**
 * Motes drifting up through the air. They rise at a constant speed and never double back, so a
 * stage is measurably different 350 ms later at any moment — including between a scene's beats.
 * Each fades in at the floor and out at `ceiling`, so none ever pops.
 */
export function motes(ctx, t, ground, count = 10, size = 2, ceiling = 6) {
  const alpha0 = ctx.globalAlpha, spanX = STAGE[0] - 20;
  const travel = ground - ceiling - 4 * size, fade = Math.min(4 * size, travel / 3);
  for (let i = 0; i < count; i++) {
    const risen = (t * (9 + noise(i, 32) * 9) + noise(i, 33) * travel) % travel;
    ctx.globalAlpha = alpha0 * 0.55 * clamp(Math.min(risen / fade, (travel - risen) / fade));
    rect(ctx, i % 2 ? C.dim : C.faint, 10 + noise(i, 31) * spanX + Math.sin(t * 1.4 + i * 1.7) * 2, ground - 2 * size - risen, size, size);
  }
  ctx.globalAlpha = alpha0;
}

/** A landing or start dust puff: a few pixels that spread out and thin as age runs 0 → 1. */
export function dust(ctx, x, y, age, color = C.dim) {
  if (age < 0 || age >= 1) return;
  const step = Math.floor(age * 4), alpha0 = ctx.globalAlpha;
  ctx.globalAlpha = alpha0 * (1 - age * 0.85);
  for (let i = 0; i < 6; i++) {
    const dir = i % 2 ? 1 : -1, reach = (1 + step) * (0.6 + noise(i, 7));
    rect(ctx, color, x + dir * reach, y - noise(i, 9) * 3 - step * 0.5, step > 1 ? 2 : 1, step > 1 ? 2 : 1);
  }
  ctx.globalAlpha = alpha0;
}

/**
 * A spark burst: `count` pixels launched from (x, y) inside a cone around `angle` radians,
 * pulled down by gravity. Age is seconds since the burst.
 */
export function sparks(ctx, x, y, age, count, { angle = -0.5, spread: cone = 0.9, speed = 90, gravity = 260, life = 0.45, colors = [C.gold, C.white, C.goldDeep], salt = 0 } = {}) {
  if (age < 0 || age > life) return;
  const alpha0 = ctx.globalAlpha;
  ctx.globalAlpha = alpha0 * (1 - age / life);
  for (let i = 0; i < count; i++) {
    const a = angle + (noise(i, salt) - 0.5) * 2 * cone, v = speed * (0.45 + noise(i, salt + 1));
    const size = i % 3 === 0 ? 2 : 1;
    rect(ctx, colors[i % colors.length], x + Math.cos(a) * v * age, y + Math.sin(a) * v * age + gravity * age * age * 0.5, size, size);
  }
  ctx.globalAlpha = alpha0;
}

/** Wrap a pixel-scene draw function in the shape the hover engine expects. */
export function pixelScene(draw) {
  return { size: STAGE, fps: 30, draw };
}

/** Low-contrast dungeon arches behind the actors, so the middle of the stage is not empty. */
export function arches(ctx, ground) {
  for (const x of [6, 62, 118]) {
    rect(ctx, "#1a1929", x, ground - 36, 36, 36);
    rect(ctx, "#232140", x, ground - 36, 36, 1);
    rect(ctx, "#232140", x, ground - 36, 1, 36);
    rect(ctx, "#15141f", x + 6, ground - 30, 24, 30);
    rect(ctx, "#15141f", x + 9, ground - 33, 18, 3);
  }
}
