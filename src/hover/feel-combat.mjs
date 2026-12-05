// Combat labs: the hit sandbox, damage numbers, the dash trail, the 3D hit recipe and the boss bar.
import {
  C, STAGE, background, arches, sprite, text, rect, line, ring, dust, sparks,
  span, easeOut, easeInOut, decay, noise, lerp, pixelScene,
} from "./draw.mjs";
import { actor, knight, sword, star } from "./actors.mjs";
import {
  KNIGHT_RED, KNIGHT_STEEL, KNIGHT_SHADOW, SLIME, SLIME_GREEN, HERO, HERO_TEAL, ICONS,
} from "./sprites.mjs";

const GROUND = 68;
const W = STAGE[0];
/** Two-frame idle cycles: a one-pixel breath five times a second, a slime squish every 250 ms. Nothing ever stands still. */
const breathe = t => Math.floor(t * 5) % 2;
const squish = t => (Math.floor(t * 4) % 2 ? 0.08 : 0);

// ---------------------------------------------------------------- hit sandbox
// Wind up, swing, and a two-frame freeze with the target flashing white. Then the sim resumes:
// knockback, a squash that springs back through upright, a cone of sparks and a shake biased
// along the hit. The slime bounces back to its mark in two hops, the blade catches the light,
// and the next swing starts: one hit every 1.5 seconds, with no dead stretch between.
const HIT = 12;
function hitSandbox(ctx, t) {
  const f = Math.floor((t % 1.5) * 30);
  const since = f < HIT ? 0 : (f - HIT) / 30;
  const frozen = f === HIT - 1 || f === HIT;
  background(ctx, t, GROUND - 1);
  arches(ctx, GROUND - 1);
  // camera shake: strongest across the hit direction, dying out in a third of a second
  const shakeX = f >= HIT ? Math.round(1.8 * decay(since, 9) * Math.sin(since * 82)) : 0;
  const shakeY = f >= HIT ? Math.round(1.2 * decay(since, 12) * Math.cos(since * 67)) : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  rect(ctx, C.floor, -6, GROUND, W + 12, 30);
  rect(ctx, C.floorEdge, -6, GROUND - 1, W + 12, 1);
  for (const [dy, color] of [[5, "#1c1b2c"], [12, "#191827"], [21, "#171624"]]) rect(ctx, color, -6, GROUND - 1 + dy, W + 12, 1);

  const air = breathe(t);
  const lunge = f < HIT - 2 ? 0 : f < HIT ? 5 : Math.round(5 * (1 - span(f, HIT, HIT + 9)));
  const kx = 44 + lunge, hand = [kx + 25, GROUND - 19 - air];
  const pose = f < 5 ? 0 : f < 9 ? 1 : f < HIT + 3 ? 2 : f < HIT + 6 ? 3 : 0;
  // the blade's trail on the two swing frames
  if (f === HIT - 3 || f === HIT - 2) for (let i = 1; i < 4; i++) {
    const u = i / 4;
    rect(ctx, i === 2 ? C.white : C.cyan, hand[0] + Math.round(lerp(-10, 28, u)), hand[1] + Math.round(lerp(-22, -5, u)), 2, 2);
  }
  knight(ctx, KNIGHT_RED, kx, GROUND - air);
  if (f >= HIT - 2) dust(ctx, kx - 2, GROUND - 1, span(f, HIT - 2, HIT + 6));
  sword(ctx, hand[0], hand[1], pose, f >= HIT - 3 && f <= HIT + 2);
  // between swings a glint runs up the resting blade
  if (f >= 36 && f < 40) {
    const u = (f - 36) / 4;
    rect(ctx, C.white, hand[0] + Math.round(16 * u), hand[1] + Math.round(-10 * u), 1, 1);
  }

  // the victim: white through the freeze, then launched and squashed before springing upright
  const knock = Math.round(14 * (1 - decay(since, 9)));
  const spring = Math.exp(-since * 13) * Math.cos(since * 40);
  // two hops back to its mark, each one squared up for as it lands
  const bounds = f >= 20 ? Math.min(2, (f - 20) / 6) : 0;
  const airborne = bounds > 0 && bounds < 2;
  const landed = [26, 27, 32, 33].indexOf(f);
  const squash = landed < 0 ? 0 : [0.26, 0.12, 0.26, 0.12][landed];
  const slimeX = 100 + knock - Math.round(7 * (Math.floor(bounds) + easeInOut(bounds - Math.floor(bounds))));
  const hopUp = airborne ? -Math.round(Math.sin((bounds - Math.floor(bounds)) * Math.PI) * 7) : 0;
  const idle = squish(t);
  actor(ctx, SLIME, slimeX, GROUND + hopUp, SLIME_GREEN, {
    sx: 1 + 0.38 * spring - idle + squash, sy: 1 - 0.38 * spring + idle - squash, tint: frozen ? C.white : null,
  });
  if (f >= HIT) sparks(ctx, 102, 58, since, 16, { angle: -0.35, spread: 0.8, speed: 130, life: 0.42, salt: 3 });
  if (f >= HIT && f <= HIT + 3) star(ctx, 100, 56, [6, 8, 7, 5][f - HIT], f === HIT ? C.white : C.gold);
  ctx.restore();
}

// ------------------------------------------------------------ damage numbers
// Three hits land on one target in under a second and a half. White numbers arc off the first
// two; the third is a critical: a bigger gold number that punches in, jitters and throws sparks
// while the frame flashes, then the next combo starts as soon as it has faded.
const SKYLINE = [[4, 14, 26], [22, 10, 36], [36, 18, 20], [58, 12, 30], [74, 9, 17], [116, 16, 28], [136, 10, 38], [150, 8, 22]];
function skyline(ctx, ground) {
  SKYLINE.forEach(([x, w, h], i) => {
    rect(ctx, i % 2 ? "#191827" : "#15141f", x, ground - 1 - h, w, h);
    for (let y = ground - h + 4; y < ground - 6; y += 6) for (let wx = x + 3; wx < x + w - 2; wx += 5) if (noise(wx * 31 + y, 5) > 0.6) rect(ctx, "#4a4770", wx, y, 1, 2);
  });
}
function damageNumbers(ctx, t) {
  const f = Math.floor((t % 2.7) * 30);
  background(ctx, t, GROUND);
  skyline(ctx, GROUND);
  const hits = [[10, "42"], [24, "39"], [40, "128!"]];
  const last = [...hits].reverse().find(([frame]) => f >= frame);
  const since = last ? (f - last[0]) / 30 : 9;
  const crit = last?.[1] === "128!";
  const air = breathe(t);
  ctx.save();
  ctx.translate(since < 0.25 ? Math.round((crit ? 2.2 : 1.1) * decay(since, 11) * Math.sin(since * 90)) : 0, 0);
  const lunge = since < 0.12 ? 5 : 0;
  actor(ctx, HERO, 44 + lunge, GROUND - air, HERO_TEAL);
  if (since < 0.1) {
    line(ctx, 61 + lunge, 44 - air, 75 + lunge, 60 - air, C.white);
    line(ctx, 65 + lunge, 43 - air, 77 + lunge, 56 - air, C.cyan);
  }
  const squash = Math.exp(-since * 14) * Math.cos(since * 42);
  const idle = squish(t);
  actor(ctx, SLIME, 96, GROUND, SLIME_GREEN, { sx: 1 + 0.34 * squash - idle, sy: 1 - 0.34 * squash + idle, tint: since < 0.07 ? C.white : null });
  for (const [index, [frame, value]] of hits.entries()) {
    const age = (f - frame) / 30;
    if (age < 0 || age > 1.05) continue;
    const isCrit = index === 2;
    // a launch under gravity: fast up, hanging near the apex, easing down as it fades
    const drift = (index === 1 ? -12 : index === 0 ? 10 : 3) * age;
    // the arc stays inside the stage: the big number hangs lower because it is taller
    const rise = (isCrit ? -84 : -92) * age + 75 * age * age;
    const jitter = isCrit && age < 0.24 ? Math.round(noise(f, 4) * 2) - 1 : 0;
    const pop = isCrit ? [7, 6, 5, 4][Math.min(3, f - frame)] : [3, 3, 2][Math.min(2, f - frame)];
    text(ctx, value, (isCrit ? 102 : 110) + drift + jitter, (isCrit ? 38 : 34) + rise, isCrit ? (f - frame < 2 ? C.white : C.gold) : C.white, pop,
      { align: "center", alpha: age < 0.6 ? 1 : 1 - span(age, 0.6, 1.05) });
    sparks(ctx, 108, 58, age, isCrit ? 24 : 10, { angle: -1.1, spread: isCrit ? 1.3 : 0.8, speed: isCrit ? 130 : 90, life: 0.45,
      colors: isCrit ? [C.gold, C.white, C.goldDeep] : [C.white, C.cyan], salt: frame });
  }
  ctx.restore();
  const combo = f < 10 ? 0 : f < 24 ? 1 : f < 40 ? 2 : 3;
  if (combo) text(ctx, "×" + combo, 12, 10, combo === 3 ? C.gold : C.cyan, 2);
  if (f >= 40 && f < 42) { ctx.globalAlpha = 0.28; rect(ctx, C.white, 0, 0, W, STAGE[1]); ctx.globalAlpha = 1; }
}

// ---------------------------------------------------------------- dash ghost
// The hero runs in, crouches, then dashes across the stage trailing five cyan afterimages that
// thin out. Dust kicks up at the start and the stop; he blinks through the invincibility frames
// for half a second and trots home to do it again.
const DASH = 13;
function dashGhost(ctx, t) {
  const f = Math.floor((t % 2.1) * 30);
  background(ctx, t, GROUND);
  skyline(ctx, GROUND);
  // full speed from the first frame and level all the way: the five ghosts then space out evenly
  const dashAt = frame => 22 + 98 * span(frame, DASH, DASH + 9);
  const x = f < 8 ? Math.round(lerp(2, 22, f / 8)) : f < DASH + 9 ? dashAt(f) : f < 38 ? 120 : f < 54 ? Math.round(lerp(120, 2, easeInOut(span(f, 38, 54)))) : 2;
  // afterimages: where the hero was a couple of steps ago, each fainter than the last
  for (let i = 1; i <= 5; i++) {
    const age = (f - (DASH + i * 1.6)) / 30;
    if (age < 0 || age > 0.75) continue;
    actor(ctx, HERO, dashAt(DASH + i * 1.6), GROUND, HERO_TEAL, { tint: C.cyan, alpha: (1 - age / 0.75) * (0.85 - i * 0.1) });
  }
  const dashing = f >= DASH && f < DASH + 9, crouch = f >= 8 && f < DASH, blinking = f >= DASH + 10 && f < 38, running = f < 8 || f >= 54;
  actor(ctx, HERO, x, GROUND - (running ? Math.floor(t * 10) % 2 : breathe(t)), HERO_TEAL, dashing ? { tint: "#d9f6ff" }
    : crouch ? { sy: 0.8, sx: 1.2 }
    : { flip: f >= 38, tint: blinking && f % 4 >= 2 ? C.cyan : null, alpha: blinking && f % 4 >= 2 ? 0.45 : 1 });
  if (dashing) {
    for (let i = 0; i < 3; i++) rect(ctx, C.cyan, x - 8 - i * 10 - (f % 2) * 3, GROUND - 16 + i * 5, 7, 2);
    for (let i = 0; i < 6; i++) rect(ctx, C.white, ((f * 41 + i * 29) % 148) + 6, 10 + Math.floor(noise(i, 3) * 40), 4, 1);
  }
  if (blinking) ring(ctx, x + 9, GROUND - 11, 11 + (f % 6 < 3 ? 1 : 0), C.cyan, 0.55, 0.75);
  dust(ctx, 8, GROUND - 1, span(f, 0, 8));
  dust(ctx, 24, GROUND - 1, span(f, DASH, DASH + 8));
  dust(ctx, 134, GROUND - 1, span(f, DASH + 9, DASH + 17));
  dust(ctx, 134, GROUND - 1, span(f, 38, 46));
}

// ------------------------------------------------------------------- 3D hit
// The WebGL recipe in pixels: two knights on a pale stage. The slash lands, the frame freezes,
// a shockwave runs out along the floor, a number pops and the three audio bands spike; then the
// shadow knight is pulled back to his mark and the next slash comes a third of a second later.
function feelHit(ctx, t) {
  const HIT = 12;
  const f = Math.floor((t % 1.9) * 30);
  const since = f < HIT ? 0 : (f - HIT) / 30;
  background(ctx, t, 78);
  for (let y = -8; y <= 8; y++) {
    const half = Math.round(58 * Math.sqrt(1 - (y * y) / 81));
    rect(ctx, y === 0 ? "#d6d3e6" : Math.abs(y) > 6 ? "#b4b0ca" : "#c9c5dc", 80 - half, 66 + y, half * 2, 1);
  }
  const frozen = f === HIT - 2 || f === HIT - 1;
  const air = breathe(t);
  ctx.save();
  ctx.translate(f >= HIT ? Math.round(2 * decay(since, 10) * Math.sin(since * 86)) : 0, 0);
  const lunge = f < 4 ? 0 : f < HIT ? Math.round(8 * easeOut(span(f, 4, 9))) : Math.round(8 * (1 - span(f, HIT, HIT + 12)));
  knight(ctx, KNIGHT_STEEL, 30 + lunge, 64 - air);
  if (f >= HIT - 6 && f <= HIT - 1) {
    line(ctx, 56 + lunge, 36 - air, 72 + lunge, 58 - air, f >= HIT - 4 ? C.white : C.cyan);
    line(ctx, 60 + lunge, 34 - air, 75 + lunge, 55 - air, f >= HIT - 4 ? C.white : C.cyan);
  }
  const spring = Math.exp(-since * 13) * Math.cos(since * 40);
  const back = Math.round(14 * (1 - decay(since, 9))) - Math.round(14 * span(f, 34, 48));
  knight(ctx, KNIGHT_SHADOW, 94 + back, 64 - air, { flip: true, sx: 1 + 0.22 * spring, sy: 1 - 0.22 * spring, ax: 0.5, tint: frozen ? C.white : null });
  if (f >= HIT) ring(ctx, 100, 67, 3 + since * 60, C.white, 1 - span(since, 0, 0.42), 0.22);
  if (f >= HIT && f <= HIT + 3) star(ctx, 86, 48, [6, 8, 7, 5][f - HIT], f === HIT ? C.white : C.gold);
  if (f >= HIT) sparks(ctx, 86, 48, since, 18, { angle: -0.9, spread: 1.4, speed: 120, life: 0.4, colors: [C.white, C.purple, C.gold], salt: 8 });
  if (f >= HIT && f < HIT + 30) text(ctx, "86", 106, 26 - 12 * easeOut(span(f, HIT, HIT + 12)) + 5 * span(f, HIT + 18, HIT + 30), C.gold, [4, 3, 2][Math.min(2, f - HIT)],
    { alpha: f < HIT + 22 ? 1 : 1 - span(f, HIT + 22, HIT + 30) });
  ctx.restore();
  // three-band impact audio: low, mid and high spike together and settle at their own rates
  rect(ctx, "#15141f", 124, 74, 28, 13);
  for (let i = 0; i < 12; i++) {
    const level = f >= HIT && f < HIT + 14 ? decay(since, 5 + i * 1.4) * (0.55 + 0.45 * noise(i, 2)) : 0.1 + 0.07 * Math.sin(t * 6 + i);
    rect(ctx, i < 4 ? C.purpleDeep : i < 8 ? C.cyan : C.gold, 125 + i * 2, 86 - Math.round(level * 11), 2, Math.round(level * 11));
  }
}

// ----------------------------------------------------------------- boss HP bar
// Chunky hits drop the purple bar in steps while a white lag bar eases after it. Crossing a
// phase mark flips the ×3 badge with a pop; once spent, the bar refills for the next loop.
const BOSS_HITS = [[12, 0.8, "-20"], [27, 0.63, "-17"], [42, 0.47, "-16"], [58, 0.4, "-7"], [74, 0.22, "-18"], [94, 0.08, "-14"]];
function bossHp(ctx, t) {
  const f = Math.floor((t % 4) * 30);
  background(ctx, t, 78);
  const applied = BOSS_HITS.filter(([frame]) => f >= frame);
  const level = applied.at(-1)?.[1] ?? 1, previous = applied.at(-2)?.[1] ?? 1;
  const since = applied.length ? (f - applied.at(-1)[0]) / 30 : 9;
  const reset = span(f, 112, 122);
  const shown = lerp(level, 1, easeOut(reset));
  const lag = lerp(previous, level, easeOut(span(since, 0, 0.6)));
  const phase = shown > 2 / 3 ? 3 : shown > 1 / 3 ? 2 : 1;
  const pop = [27, 74].some(frame => f >= frame && f < frame + 5);

  sprite(ctx, ICONS.skull[0], 12, 9, ICONS.skull[1], { sx: 2, sy: 2 });
  text(ctx, "BOSS", 40, 12, C.text, 2);
  rect(ctx, pop ? C.gold : C.panel2, 120, 8, 28, 16);
  if (!pop) { rect(ctx, C.line, 120, 8, 28, 1); rect(ctx, C.line, 120, 23, 28, 1); }
  text(ctx, "×" + phase, 134, 11, pop ? C.ink : C.cyan, 2, { align: "center" });

  const x = 12, y = 32, w = 136, h = 11;
  ctx.save();
  ctx.translate(0, since < 0.2 ? Math.round(noise(f, 6) * 2) - 1 : 0);
  rect(ctx, since < 0.07 || pop ? C.white : C.line, x - 1, y - 1, w + 2, h + 2);
  rect(ctx, C.purpleInk, x, y, w, h);
  if (lag > shown) rect(ctx, C.white, x + Math.round(shown * w), y, Math.max(1, Math.round((lag - shown) * w)), h);
  rect(ctx, C.purple, x, y, Math.round(shown * w), h);
  rect(ctx, "#d4ceff", x, y, Math.round(shown * w), 2);
  for (let i = 1; i < 6; i++) rect(ctx, C.ink, x + Math.round((w * i) / 6), y, 1, h);
  for (const mark of [1 / 3, 2 / 3]) rect(ctx, pop ? C.gold : C.text, x + Math.round(w * mark), y - 3, 1, h + 6);
  ctx.restore();
  // the damage that caused each step
  for (const [index, [frame, , amount]] of BOSS_HITS.entries()) {
    const age = (f - frame) / 30;
    if (age < 0 || age > 0.75) continue;
    text(ctx, amount, x + 10 + index * 21, 52 - 8 * easeOut(span(age, 0, 0.3)), C.text, 1, { alpha: 1 - span(age, 0.4, 0.75) });
  }
  // the fight below: a knight striking a looming shadow whose eyes flash when the bar drops
  const looming = 2 + Math.round(Math.sin(t * 2.2) * 1.5);
  for (const [dx, dy, rw, rh] of [[0, 0, 34, 26], [4, -8, 26, 9], [-4, 10, 42, 16]]) rect(ctx, "#0f0e18", 100 + dx, 62 + dy - looming, rw, rh);
  const struck = BOSS_HITS.some(([frame]) => f >= frame && f < frame + 7);
  for (const ex of [108, 122]) rect(ctx, struck ? C.white : C.purple, ex, 60 - looming, 4, 2);
  const swinging = BOSS_HITS.some(([frame]) => f >= frame - 1 && f <= frame + 2);
  knight(ctx, KNIGHT_RED, 50, 78 - breathe(t));
  if (swinging) { line(ctx, 76, 54, 92, 64, C.white); line(ctx, 78, 53, 93, 62, struck ? C.white : C.cyan); }
  if (reset > 0 && reset < 1) { ctx.globalAlpha = 1 - Math.sin(reset * Math.PI) * 0.85; rect(ctx, C.ink, 0, 0, W, STAGE[1]); ctx.globalAlpha = 1; }
}

export const scenes = {
  "hit-sandbox": () => pixelScene(hitSandbox),
  "damage-numbers": () => pixelScene(damageNumbers),
  "dash-ghost": () => pixelScene(dashGhost),
  "feel-hit": () => pixelScene(feelHit),
  "boss-hp": () => pixelScene(bossHp),
};
