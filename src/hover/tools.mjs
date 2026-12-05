// Tool previews: each one shows what its tool does — pixels scanned, frames stepped, a light
// swept, a tree in four seasons, an envelope traced, copy fitted — with no interface chrome.
import {
  C, STAGE, background, sprite, text, rect, line, span, easeOut, easeInOut, easeOutBack, noise, lerp, clamp, mix, motes, pixelScene,
} from "./draw.mjs";
import { CHEST, CHEST_WOOD, KNIGHT, KNIGHT_RED } from "./sprites.mjs";
import { FONT_STACK, wrap } from "./text.mjs";

const W = STAGE[0], H = STAGE[1];

// --------------------------------------------------------------- VFX generator
// Three of the eight procedural templates looping side by side — a soft puff, a portal ring and
// a gold fountain — while the template strip below steps through the presets.
function vfxGenerator(ctx, t) {
  background(ctx, t, 90);
  // soft puff: pixels that drift up and out, thinning as they go
  for (let i = 0; i < 26; i++) {
    const age = ((t * 0.9 + noise(i, 1)) % 1), angle = noise(i, 2) * Math.PI * 2, reach = 3 + age * (10 + noise(i, 3) * 9);
    rect(ctx, i % 3 ? C.cyan : C.white, 38 + Math.cos(angle) * reach, 52 - age * 12 + Math.sin(angle) * reach * 0.5, 2, 2);
  }
  // portal ring: particles orbiting a centre, front half brighter than the back
  for (let i = 0; i < 30; i++) {
    const angle = (i / 30) * Math.PI * 2 + t * 2.4, front = Math.sin(angle) > 0;
    rect(ctx, front ? C.purple : C.purpleDeep, 80 + Math.cos(angle) * 17, 48 + Math.sin(angle) * 9, 2, 2);
  }
  rect(ctx, C.purpleDeep, 77, 46, 6, 4);
  // gold fountain: sparks shoot up, stall and fall back
  for (let i = 0; i < 30; i++) {
    const age = ((t * 0.85 + noise(i, 4)) % 1), vx = (noise(i, 5) - 0.5) * 46, height = 30 + noise(i, 6) * 16;
    rect(ctx, i % 4 ? C.gold : C.white, 120 + vx * age, 62 - height * 4 * age * (1 - age), 2, 2);
  }
  rect(ctx, C.goldDeep, 117, 60, 6, 3);
  // the template strip
  for (let i = 0; i < 8; i++) {
    const active = Math.floor(t / 0.45) % 8 === i;
    rect(ctx, active ? C.cyan : C.panel2, 52 + i * 8, 76, 6, 6);
  }
}

// --------------------------------------------------------------------- editor
// An effect loops in the preview while the palette preset changes underneath it: every particle
// eases to the new ramp's colours and the speed slider nudges the tempo.
const RAMPS = [["#ff4d6d", "#ffcc63", "#fff7d6"], ["#7c6fd6", "#b7aaf5", "#ffffff"], ["#1f8fb5", "#4cd7ff", "#e3fbff"], ["#2fae66", "#57e389", "#eafff1"]];
function editor(ctx, t) {
  background(ctx, t, 90);
  const step = Math.floor(t / 0.8), from = RAMPS[step % 4], to = RAMPS[(step + 1) % 4];
  const blend = easeInOut(span(t % 0.8, 0, 0.3));
  const ramp = from.map((color, i) => mix(color, to[i], blend));
  rect(ctx, C.ink, 13, 11, 86, 62);
  rect(ctx, "#0d0c14", 14, 12, 84, 60);
  // a looping fireball: sparks rise, curl and fade, coloured by the current ramp
  const tempo = 0.8 + 0.4 * noise(step, 9);
  // a flame silhouette: wide at the base, tapering to a swaying tip; young sparks are the bright
  // end of the ramp, old ones the dark end
  for (let i = 0; i < 84; i++) {
    const age = (t * tempo + noise(i, 11)) % 1, reach = 20 * Math.pow(1 - age, 0.8);
    const x = 56 + (noise(i, 12) - 0.5) * reach * 2 + Math.sin(age * 5 + i) * 3 * age, y = 64 - age * 46, size = age < 0.2 ? 3 : 2;
    rect(ctx, age > 0.72 ? ramp[0] : age < 0.3 ? ramp[2] : ramp[1], x, y, size, size);
  }
  rect(ctx, ramp[1], 46, 62, 20, 3);
  // palette ramps, the active one lit
  RAMPS.forEach((colors, i) => {
    const y = 14 + i * 10, active = i === step % 4;
    rect(ctx, active ? C.cyan : C.panel2, 103, y, 44, 8);
    colors.forEach((color, j) => rect(ctx, color, 106 + j * 13, y + 2, 11, 4));
  });
  // the speed slider
  const knob = Math.round(38 * (0.3 + 0.4 * noise(step, 9)));
  text(ctx, "SPD", 104, 57, C.dim, 1, { shadow: false });
  rect(ctx, C.panel2, 104, 66, 42, 3);
  rect(ctx, C.cyan, 104, 66, knob, 3);
  rect(ctx, C.white, 103 + knob, 64, 4, 7);
}

// ---------------------------------------------------------- image → pixel art
// A scanline sweeps across a smooth-shaded apple; behind it the picture is pixel art. The line
// runs back the other way, so both readings of the same picture are always on screen.
function apple(x, y) {
  const cx = 76, cy = 50, r = 22, dx = (x - cx) / r, dy = (y - cy) / r, d2 = dx * dx + dy * dy;
  if (d2 > 1) {
    // a leaf and a stem above the fruit
    const lx = (x - 88) / 9, ly = (y - 24) / 4;
    if (lx * lx + ly * ly < 1) return mix("#1f6b3a", "#57e389", clamp(0.5 - lx * 0.5 - ly * 0.4));
    if (x >= 75 && x <= 77 && y >= 22 && y <= 30) return mix("#3a2a05", "#8a5a2b", (y - 22) / 8);
    return null;
  }
  const z = Math.sqrt(1 - d2), diffuse = Math.max(0, -dx * 0.55 - dy * 0.6 + z * 0.58);
  const gloss = Math.max(0, -dx * 0.42 - dy * 0.46 + z * 0.78);
  return mix(mix("#4a0d18", "#ff5c78", diffuse), "#ffffff", gloss ** 24);
}
function imageToPixel(ctx, t) {
  for (let y = 0; y < H; y += 8) for (let x = 0; x < W; x += 8) rect(ctx, (x + y) / 8 % 2 ? "#1b1a2b" : "#15141f", x, y, 8, 8);
  motes(ctx, t, 86, 10, 2);
  // the line runs one way and starts over: a line that doubled back would show the same picture twice
  const scan = Math.round(lerp(24, 140, (t % 2.2) / 2.2));
  for (let y = 20; y <= 74; y++) for (let x = 50; x <= 102; x++) {
    if (x < scan) continue;
    const color = apple(x, y);
    if (color) rect(ctx, color, x, y, 1, 1);
  }
  for (let by = 20; by <= 70; by += 5) for (let bx = 50; bx <= 100; bx += 5) {
    const color = apple(bx + 2, by + 2);
    if (color && bx < scan) rect(ctx, color, bx, by, Math.min(5, scan - bx), 5);
  }
  rect(ctx, C.cyan, scan, 14, 1, 64);
  rect(ctx, C.white, scan, 14, 1, 4);
  rect(ctx, C.cyan, scan - 2, 10, 5, 3);
}

// --------------------------------------------------------------- sprite sheet
// A sheet of walk frames with the cutter's box stepping cell by cell; the pane on the right
// plays whichever cell the box is on.
const walkFrames = (() => {
  const shift = (rows, legs) => rows.map((row, i) => (i >= 12 ? legs[i - 12] : row));
  const idle = KNIGHT;
  const a = shift(KNIGHT, ["..od....ddo.", ".odd...ddo..", ".odo....oodo"]);
  const b = shift(KNIGHT, [".oddo..ddo..", "..odd..ddo..", "..oodo..odo."]);
  const jump = KNIGHT.slice(0, -1);
  const attack = shift(KNIGHT, ["..oddo.ddo..", "..oddo.ddo..", ".ooddo.ooddo"]);
  return [idle, a, idle, b, jump, attack];
})();
function spriteSheet(ctx, t) {
  background(ctx, t, 90);
  const cell = Math.floor((t % 2.4) / (2.4 / 18)), cols = 6;
  rect(ctx, C.ink, 13, 15, 92, 56);
  for (let i = 0; i < 18; i++) {
    const x = 14 + (i % cols) * 15, y = 16 + Math.floor(i / cols) * 18, rows = walkFrames[i % walkFrames.length];
    sprite(ctx, rows, x + 1, y + 2, KNIGHT_RED);
    if (i % 6 === 5) { line(ctx, x + 11, y + 6, x + 14, y + 2, C.steel); }
    rect(ctx, "#221f38", x, y, 1, 18);
    rect(ctx, "#221f38", x, y, 15, 1);
  }
  const cx = 14 + (cell % cols) * 15, cy = 16 + Math.floor(cell / cols) * 18;
  rect(ctx, C.cyan, cx, cy, 15, 1);
  rect(ctx, C.cyan, cx, cy + 17, 15, 1);
  rect(ctx, C.cyan, cx, cy, 1, 18);
  rect(ctx, C.cyan, cx + 14, cy, 1, 18);
  // the preview pane
  rect(ctx, C.ink, 109, 15, 40, 56);
  rect(ctx, "#0d0c14", 110, 16, 38, 54);
  sprite(ctx, walkFrames[cell % walkFrames.length], 117, 28, KNIGHT_RED, { sx: 2, sy: 2 });
  text(ctx, String(cell + 1), 128, 62, C.cyan, 1, { align: "center" });
}

// ---------------------------------------------------------- pixel-art upscaler
// The same chest at 1×, 2× and 4×. The bracket rests on one, then glides to the next in a stream
// of pixels while ants march along it, and the size under the chest it is on lights up.
const CHEST_W = CHEST[0].length, CHEST_H = CHEST.length;
function upscaler(ctx, t) {
  background(ctx, t, 90);
  const sizes = [[1, 16, 50], [2, 48, 40], [4, 92, 24]];
  const beat = 34, local = Math.floor((t % 3.4) * 30) % (beat * 3), leg = Math.floor(local / beat);
  const travel = easeInOut(span(local, 22, beat)), next = (leg + 1) % 3;
  // each chest's box: left, top, width, height
  const box = sizes.map(([scale, x, y]) => [x, y, CHEST_W * scale, CHEST_H * scale]);
  const [bx, by, bw] = [0, 1, 2].map(k => Math.round(lerp(box[leg][k], box[next][k], travel)));
  sizes.forEach(([scale, x, y], i) => {
    sprite(ctx, CHEST, x, y, CHEST_WOOD, { sx: scale, sy: scale });
    const w = CHEST_W * scale, on = i === (travel > 0.5 ? next : leg);
    text(ctx, `${CHEST_W * scale}×${CHEST_H * scale}`, x + Math.round(w / 2), y + CHEST_H * scale + 5, on ? C.cyan : C.dim, 1, { align: "center" });
    text(ctx, scale + "×", x + Math.round(w / 2), 80, on ? C.text : C.faint, 1, { align: "center" });
    if (i < 2) text(ctx, "►", x + w + 8, 50, C.faint, 1);
  });
  // pixels streaming from the chest being scaled to the size it is growing to
  for (let i = 0; i < 8; i++) {
    const u = travel * 1.6 - i * 0.075;
    if (travel <= 0 || travel >= 1 || u <= 0 || u >= 1) continue;
    const sx = box[leg][0] + box[leg][2] / 2, sy = box[leg][1] + box[leg][3] / 2, tx = box[next][0] + box[next][2] / 2, ty = box[next][1] + box[next][3] / 2;
    rect(ctx, i % 2 ? C.cyan : C.white, lerp(sx, tx, u), lerp(sy, ty, u) - Math.sin(u * Math.PI) * 18, 2, 2);
  }
  // the bracket over the chest: a top line and two uprights, with marching ants
  const ants = Math.floor(t * 10);
  for (let i = 0; i < bw + 4; i += 2) if ((Math.round(i / 2) + ants) % 2 === 0) rect(ctx, C.cyan, bx - 2 + i, by - 2, 2, 1);
  for (let j = 0; j < 18; j += 2) {
    if ((Math.round(j / 2) + ants) % 2 !== 0) continue;
    rect(ctx, C.cyan, bx - 2, by - 20 + j, 1, 2);
    rect(ctx, C.cyan, bx + bw + 1, by - 20 + j, 1, 2);
  }
}

// --------------------------------------------------------------- normal map
// Left: the normal map of a tiled surface. Right: the same surface lit by a point light that
// sweeps across it, so every bevel catches the highlight as the light passes.
const TILE = { left: 12, right: 58, lit: 96, size: 48, top: 20 };
const tileNormals = (() => {
  const height = (x, y) => {
    const bx = x % 12, by = y % 8, edge = Math.min(bx, 11 - bx, by, 7 - by);
    return clamp(edge / 2.5);
  };
  const out = new Float32Array(TILE.size * TILE.size * 3);
  for (let y = 0; y < TILE.size; y++) for (let x = 0; x < TILE.size; x++) {
    const gx = (height(x + 1, y) - height(x - 1, y)) * 1.6, gy = (height(x, y + 1) - height(x, y - 1)) * 1.6;
    const length = Math.hypot(gx, gy, 1), k = (y * TILE.size + x) * 3;
    out[k] = -gx / length; out[k + 1] = gy / length; out[k + 2] = 1 / length;
  }
  return out;
})();
const hex2 = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
function normalMap(ctx, t) {
  background(ctx, t, 90);
  const size = TILE.size, n = tileNormals;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = (y * size + x) * 3;
    rect(ctx, `#${hex2((n[k] * 0.5 + 0.5) * 255)}${hex2((n[k + 1] * 0.5 + 0.5) * 255)}${hex2((n[k + 2] * 0.5 + 0.5) * 255)}`, TILE.left + x, TILE.top + y, 1, 1);
  }
  // the light orbits the surface, so the highlight keeps travelling and never turns back on itself
  const angle = (t * Math.PI * 2) / 2.8 - Math.PI * 0.75;
  const lx = size / 2 + Math.cos(angle) * (size * 0.75), ly = size / 2 + Math.sin(angle) * (size * 0.75), lz = 30;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = (y * size + x) * 3, vx = lx - x, vy = ly - y, vl = Math.hypot(vx, vy, lz);
    const nx = n[k], ny = n[k + 1], nz = n[k + 2], dx = vx / vl, dy = vy / vl, dz = lz / vl;
    const diffuse = Math.max(0, nx * dx + ny * dy + nz * dz), s = Math.max(0, nx * (dx) + ny * (dy) + nz * (dz + 1) / Math.hypot(dx, dy, dz + 1));
    const s2 = s * s, s4 = s2 * s2, s8 = s4 * s4, gloss = s8 * s8 * s8 * s4 * s2;
    const base = 0.2 + 0.8 * diffuse, r = 150 * base + gloss * 105, g = 128 * base + gloss * 105, b = 170 * base + gloss * 105;
    rect(ctx, `#${hex2(r)}${hex2(g)}${hex2(b)}`, TILE.lit + x, TILE.top + y, 1, 1);
  }
  const sx = Math.round(TILE.lit + lx), sy = Math.round(TILE.top + ly);
  if (sx > TILE.lit - 14 && sx < TILE.lit + size + 14 && sy > 4 && sy < 88) {
    rect(ctx, "#fff7d6", sx - 1, sy - 1, 3, 3);
    rect(ctx, C.goldDeep, sx - 3, sy, 1, 1);
    rect(ctx, C.goldDeep, sx + 3, sy, 1, 1);
    rect(ctx, C.goldDeep, sx, sy - 3, 1, 1);
    rect(ctx, C.goldDeep, sx, sy + 3, 1, 1);
  }
  text(ctx, "►", 74, 40, C.faint, 2);
}

// ------------------------------------------------------------- tree generator
// A pixel tree in a light breeze — the canopy sways by a pixel, top first — through four
// seasons; leaves fall in autumn, snow in winter, and the palette eases between them.
const SEASONS = [["#8fe3a8", "#57e389", "#2fae66"], ["#57e389", "#2fae66", "#1c7a47"], ["#ffcc63", "#ff8a3d", "#d9552b"], ["#e9e6f2", "#c9c5dc", "#8f89ad"]];
const BLOOMS = [[-11, -10, 17, 10], [11, -7, 15, 9], [-1, -22, 18, 10]];
function blob(ctx, cx, cy, rx, ry, color) {
  for (let dy = -ry; dy <= ry; dy++) {
    const half = Math.round(rx * Math.sqrt(1 - (dy * dy) / (ry * ry)));
    rect(ctx, color, cx - half, cy + dy, half * 2, 1);
  }
}
function treeGenerator(ctx, t) {
  background(ctx, t, 76);
  const season = Math.floor(t / 1.1) % 4, blend = span((t % 1.1), 0, 0.25);
  const colors = SEASONS[season].map((color, i) => mix(SEASONS[(season + 3) % 4][i], color, blend));
  const winter = season === 3 ? blend : season === 0 ? 1 - blend : 0;
  const autumn = season === 2;
  rect(ctx, "#1a1929", 0, 74, W, 16);
  rect(ctx, winter > 0.5 ? "#e9e6f2" : C.floorEdge, 0, 74, W, 1);
  // trunk and, when bare, the branches it hides
  rect(ctx, "#6b4320", 76, 52, 8, 22);
  rect(ctx, "#8a5a2b", 76, 52, 3, 22);
  if (winter > 0.05) {
    ctx.globalAlpha = winter;
    line(ctx, 79, 52, 62, 40, "#6b4320");
    line(ctx, 80, 46, 98, 38, "#6b4320");
    line(ctx, 79, 44, 76, 28, "#6b4320");
    line(ctx, 79, 52, 62, 40, "#8a5a2b");
    line(ctx, 80, 46, 98, 38, "#8a5a2b");
    ctx.globalAlpha = 1;
  }
  // the canopy: each bloom sways with its height, so the top leads and the bottom follows
  ctx.globalAlpha = 1 - winter;
  BLOOMS.forEach(([dx, dy, rx, ry], i) => {
    const sway = Math.round(Math.sin(t * 2.2 + dy * 0.06) * (1.4 + i * 0.6));
    blob(ctx, 80 + dx + sway, 44 + dy, rx, ry, colors[1]);
    blob(ctx, 78 + dx + sway, 40 + dy, Math.round(rx * 0.6), Math.round(ry * 0.5), colors[0]);
  });
  blob(ctx, 90, 47, 13, 5, colors[2]);
  ctx.globalAlpha = 1;
  // blossom in spring, a few leaves adrift in the green seasons, falling leaves in autumn, snow in winter
  if (season === 0) for (let i = 0; i < 9; i++) rect(ctx, "#ffd9e0", 62 + Math.round(noise(i, 21) * 40), 16 + Math.round(noise(i, 22) * 26), 1, 1);
  if (season <= 1) for (let i = 0; i < 3; i++) {
    const age = (t * 0.3 + noise(i, 27)) % 1;
    rect(ctx, colors[2], 60 + noise(i, 28) * 40 + Math.sin(age * 7 + i * 2) * 5, 26 + age * 46, 1, 1);
  }
  if (autumn) for (let i = 0; i < 7; i++) {
    const age = (t * 0.5 + noise(i, 23)) % 1;
    rect(ctx, colors[1], 58 + noise(i, 24) * 46 + Math.sin(age * 9 + i) * 4, 30 + age * 42, 2, 2);
  }
  if (winter > 0.05) {
    ctx.globalAlpha = winter;
    for (let i = 0; i < 14; i++) rect(ctx, C.white, (noise(i, 25) * 160 + Math.sin(t + i) * 3 + 160) % 160, (noise(i, 26) * 80 + t * 14) % 78, 1, 1);
    rect(ctx, C.white, 64, 39, 6, 1);
    rect(ctx, C.white, 93, 37, 7, 1);
    rect(ctx, C.white, 74, 27, 6, 1);
    ctx.globalAlpha = 1;
  }
  for (let i = 0; i < 4; i++) rect(ctx, i === season ? C.cyan : C.panel2, 68 + i * 7, 83, 5, 4);
}

// ------------------------------------------------------------- audio envelope
// The ADSR curve with a playhead tracing it; the bars on the left follow the envelope's value, so
// the attack hits, the level settles into the sustain and the release tails away.
const ADSR = [[40, 70], [70, 16], [94, 38], [128, 38], [148, 70]];
function envelopeAt(u) {
  const x = 40 + u * 108;
  for (let i = 0; i < ADSR.length - 1; i++) {
    const [x0, y0] = ADSR[i], [x1, y1] = ADSR[i + 1];
    if (x <= x1) return { x, y: lerp(y0, y1, (x - x0) / (x1 - x0)) };
  }
  return { x, y: 70 };
}
function audioEnvelope(ctx, t) {
  background(ctx, t, 90);
  rect(ctx, C.ink, 36, 10, 116, 66);
  for (let x = 40; x <= 148; x += 6) rect(ctx, "#2a2847", x, 43, 3, 1);
  for (let y = 16; y <= 70; y += 6) rect(ctx, "#2a2847", 94, y, 1, 3);
  line(ctx, 40, 70, 148, 70, C.faint);
  line(ctx, 40, 70, 40, 12, C.faint);
  for (let i = 0; i < ADSR.length - 1; i++) {
    const [x0, y0] = ADSR[i], [x1, y1] = ADSR[i + 1], steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let s = 0; s <= steps; s += 3) {
      const u = s / steps;
      rect(ctx, "#ff7aa2", Math.round(lerp(x0, x1, u)), Math.round(lerp(y0, y1, u)), 2, 2);
    }
  }
  for (const [x, y] of ADSR.slice(1, -1)) rect(ctx, "#ff7aa2", x - 1, y - 1, 3, 3);
  // the trace: everything behind the playhead lights up cyan
  const u = (t % 1.6) / 1.6, head = envelopeAt(u);
  for (let s = 0; s <= u * 400; s++) {
    const point = envelopeAt(s / 400);
    rect(ctx, C.cyan, Math.round(point.x), Math.round(point.y), 1, 2);
  }
  line(ctx, Math.round(head.x), 12, Math.round(head.x), 70, C.cyanDeep);
  rect(ctx, C.white, Math.round(head.x) - 1, Math.round(head.y) - 1, 3, 3);
  // the waveform bars: the envelope's recent history
  for (let i = 0; i < 9; i++) {
    const past = envelopeAt(clamp(u - (8 - i) * 0.035)), level = (70 - past.y) / 54, h = Math.max(2, Math.round(level * 30));
    rect(ctx, i === 8 ? C.cyan : C.cyanDeep, 14 + i * 2, 56 - h, 1, h);
  }
}

// ------------------------------------------------------------------- text fit
// A line of real copy overflows its box. A measure line sweeps it, the fitter slides the size
// down step by step until it fits, the outline turns from red to green and a tick lands. The copy
// is the card's own text, in its own language.
function textFit(stage) {
  const value = (Array.isArray(stage.text) ? stage.text.join(" · ") : String(stage.text ?? "")).trim() || "The quick brown fox jumps over the lazy dog";
  const steps = 4, measure = 0.8, fitting = 1.4, hold = 0.9, total = measure + fitting + hold;
  return {
    size: [Math.max(2, Math.round(stage.width * stage.dpr)), Math.max(2, Math.round(stage.height * stage.dpr))],
    fps: 30, ui: true, loop: total,
    draw(ctx, time, w, h) {
      const t = time % total;
      const pad = Math.round(h * 0.14), boxX = pad, boxY = Math.round(h * 0.2), boxW = w - pad * 2, boxH = Math.round(h * 0.5);
      const inner = Math.round(h * 0.07), max = Math.round(h * 0.13), min = Math.round(h * 0.055);
      const sizes = Array.from({ length: steps }, (_, i) => Math.round(lerp(max, min, i / (steps - 1))));
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = C.sky[1];
      ctx.fillRect(0, 0, w, h);
      // measure every size once, then pick the first that fits
      const fits = sizes.map(size => {
        ctx.font = `600 ${size}px ${FONT_STACK}`;
        return { lines: wrap(value, boxW - inner * 2, sample => ctx.measureText(sample).width), height: Math.round(size * 1.45) };
      });
      const fitsAt = fits.findIndex((entry, i) => entry.lines.length * entry.height <= boxH - inner * 1.2);
      const target = fitsAt < 0 ? sizes.length - 1 : fitsAt;
      // the size slides from step to step, easing into each one and out of it again
      const pos = clamp((t - measure) / fitting) * target, lower = Math.floor(pos), blend = pos - lower;
      const size = lower >= target ? sizes[target] : Math.round(lerp(sizes[lower], sizes[Math.min(target, lower + 1)], blend * blend * (3 - 2 * blend)));
      const overflow = t < measure, settled = t >= measure + fitting;
      const pulse = overflow && Math.floor(t * 12) % 2 === 0;
      const edge = overflow ? (pulse ? C.red : "#8f2a40") : settled ? C.good : C.cyan;
      ctx.fillStyle = C.ink;
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.fillStyle = C.panel;
      ctx.fillRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2);
      // the outline: red while it overflows, cyan while fitting, and a green one that breathes once it fits
      ctx.fillStyle = edge;
      const glow = settled ? 0.5 + 0.5 * Math.abs(Math.sin(t * 5)) : 1;
      if (glow < 1) ctx.globalAlpha = glow;
      for (const [x, y, rw, rh] of [[boxX, boxY, boxW, 2], [boxX, boxY + boxH - 2, boxW, 2], [boxX, boxY, 2, boxH], [boxX + boxW - 2, boxY, 2, boxH]]) ctx.fillRect(x, y, rw, rh);
      ctx.globalAlpha = 1;
      // the copy, clipped to the box so an overflow reads as an overflow
      ctx.save();
      ctx.beginPath();
      ctx.rect(boxX + 2, boxY + 2, boxW - 4, boxH - 4);
      ctx.clip();
      ctx.font = `600 ${size}px ${FONT_STACK}`;
      ctx.fillStyle = C.text;
      ctx.textBaseline = "top";
      const lines = wrap(value, boxW - inner * 2, sample => ctx.measureText(sample).width), lineHeight = Math.round(size * 1.45);
      const firstY = boxY + Math.max(inner, Math.round((boxH - lines.length * lineHeight) / 2));
      lines.forEach((lineText, row) => ctx.fillText(lineText, boxX + inner, firstY + row * lineHeight));
      ctx.restore();
      // the measure line sweeps the copy until it fits
      if (!settled) {
        const sweep = (t % 0.8) / 0.8, mx = boxX + inner + Math.round(sweep * (boxW - inner * 2 - 2));
        ctx.fillStyle = overflow ? C.red : C.cyan;
        ctx.fillRect(mx, boxY + 4, 2, boxH - 8);
        ctx.fillRect(mx - 3, boxY + 4, 8, 2);
      }
      // once it fits, a soft shine crosses the fitted copy
      if (settled) {
        const sweep = clamp(((t - measure - fitting) % 0.9) / 0.9) * (boxW + inner * 6) - inner * 3;
        ctx.globalAlpha = 0.07;
        ctx.fillStyle = C.cyan;
        ctx.fillRect(boxX + Math.round(sweep) - inner, boxY + 3, inner * 2, boxH - 6);
        ctx.globalAlpha = 1;
      }
      // an overflow mark at the clipped edge, then the tick once the copy fits
      const markY = boxY + Math.round(boxH / 2) - 4;
      if (overflow) {
        ctx.fillStyle = edge;
        for (let i = 0; i < 3; i++) ctx.fillRect(boxX + boxW - 14 + i * 4, markY + i, 2, 8 - i * 2);
      } else {
        const pop = easeOutBack(span(t, measure + fitting - 0.15, measure + fitting + 0.15), 2.4);
        ctx.fillStyle = C.good;
        const u = Math.max(2, Math.round(h * 0.012 * pop)), ox = boxX + boxW - Math.round(h * 0.1), oy = boxY - Math.round(h * 0.02);
        for (const [x, y] of [[0, 4], [1, 5], [2, 6], [3, 5], [4, 4], [5, 3], [6, 2], [7, 1]]) ctx.fillRect(ox + x * u, oy + y * u, u, u);
      }
      // the size readout under the box
      ctx.fillStyle = overflow ? C.dim : settled ? C.good : C.cyan;
      ctx.font = `600 ${Math.round(h * 0.06)}px ui-monospace, Menlo, monospace`;
      ctx.fillText(`${size}px`, boxX, boxY + boxH + Math.round(h * 0.05));
    },
  };
}

export const scenes = {
  "vfx-generator": () => pixelScene(vfxGenerator),
  editor: () => pixelScene(editor),
  "image-to-pixel-art": () => pixelScene(imageToPixel),
  "sprite-sheet": () => pixelScene(spriteSheet),
  "pixel-art-upscaler": () => pixelScene(upscaler),
  "normal-map": () => pixelScene(normalMap),
  "tree-generator": () => pixelScene(treeGenerator),
  "audio-envelope": () => pixelScene(audioEnvelope),
  "text-fit": textFit,
};
