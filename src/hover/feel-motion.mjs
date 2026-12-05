// Movement labs: jump forgiveness, movement feel, camera follow, the UI spring and camera shake.
import {
  C, STAGE, background, arches, sprite, text, rect, line, dust, motes,
  span, easeOut, easeInOut, decay, noise, lerp, clamp, pixelScene,
} from "./draw.mjs";
import { actor, star } from "./actors.mjs";
import { HERO, HERO_YELLOW, HERO_TEAL } from "./sprites.mjs";

const W = STAGE[0];
/** Two-frame idle cycles as one-pixel lifts: a breath five times a second, a footfall ten times. */
const breathe = t => Math.floor(t * 5) % 2;
const footfall = t => Math.floor(t * 10) % 2;

// ------------------------------------------------------------- jump forgiveness
// Walk off a ledge and still jump: a ghost ledge marks the coyote window and a meter drains above
// the hero's head. Then a press made before landing stays lit until it fires the instant he touches
// down — both timers are visible as pixels. One run crosses the stage and the next follows.
function jumpForgiveness(ctx, t) {
  const f = Math.floor((t % 2.7) * 30);
  background(ctx, t, 84);
  arches(ctx, 84);
  const cliffTop = 58, ledgeTop = 46, edge = 58;
  rect(ctx, C.floor, -4, cliffTop, edge + 4, 40);
  rect(ctx, C.cyanDeep, -4, cliffTop, edge + 4, 1);
  rect(ctx, "#1c1b2c", -4, cliffTop + 1, edge + 4, 1);
  rect(ctx, C.floor, 104, ledgeTop, 60, 5);
  rect(ctx, C.cyanDeep, 104, ledgeTop, 60, 1);
  rect(ctx, "#1c1b2c", 104, ledgeTop + 1, 60, 1);

  let x, y;
  if (f < 22) { x = -8 + f * 2.7; y = cliffTop; }
  else if (f < 26) { x = 51.4 + (f - 22) * 1.2; y = cliffTop + (f - 22) * (f - 22) * 0.5; }
  else if (f < 46) { const a = (f - 26) / 20; x = 56.2 + 64 * a; y = 66 - 36 * Math.sin(a * Math.PI) - 20 * a; }
  else if (f < 62) { const a = (f - 46) / 16; x = 120.2 + 16 * a; y = ledgeTop - 22 * Math.sin(a * Math.PI); }
  else { x = f < 72 ? 136.2 : 136.2 + (f - 72) * 2.7; y = ledgeTop; }
  x = Math.round(x); y = Math.round(y);
  const running = f < 22 || f >= 72;

  // the coyote window: the ledge's ghost extension thins as the timer runs out
  if (f >= 22 && f < 30) {
    const left = 7 - Math.floor(((f - 22) * 7) / 8);
    for (let i = 0; i < left; i++) rect(ctx, C.cyan, edge + i * 2, cliffTop, 1, 1);
  }
  if (f >= 22 && f < 26) {
    rect(ctx, C.ink, x - 2, y - 30, 22, 3);
    rect(ctx, C.cyan, x - 1, y - 29, Math.max(1, Math.round(20 * (1 - (f - 22) / 8))), 1);
  }
  if (f >= 26 && f < 29) line(ctx, x + 9, y + 2, x + 9, y - 6, C.cyan);
  // the buffered press, held lit until it fires on landing
  if (f >= 41 && f < 46) text(ctx, "▲", x + 9, y - 32, f === 41 ? C.white : C.cyan, 1, { align: "center" });
  if (f >= 46 && f < 49) star(ctx, x + 9, y, [5, 7, 4][f - 46], C.gold);
  if (running && f % 6 === 0) dust(ctx, x, y - 1, 0.35, C.dim);
  actor(ctx, HERO, x, y - (running ? footfall(t) : breathe(t)), HERO_YELLOW);
  if (f === 46 || f === 62) dust(ctx, x + 9, y - 1, 0.25, C.dim);
}

// --------------------------------------------------------------- movement feel
// Start, stop and steer: dust off the line, a skid with a small overshoot, a mid-air turn under a
// flipping arrow, and a speed trace that fills in under the hero as the run goes on.
function movement(ctx, t) {
  const f = Math.floor((t % 3) * 30);
  background(ctx, t, 66);
  arches(ctx, 66);
  // speed in pixels per frame: ease in, cruise, brake
  const speed = frame => (frame < 8 ? 0 : frame < 16 ? (frame - 7) * 0.375 : frame < 32 ? 3 : frame < 38 ? (38 - frame) * 0.5 : 0);
  let x = 22;
  for (let i = 8; i < Math.min(f, 44); i++) x += speed(i);
  const skid = f >= 36 && f < 44 ? Math.sin(span(f, 36, 44) * Math.PI) * 3 : 0;
  const air = f >= 58 && f < 76, a = span(f, 58, 76);
  const jumpY = air ? 22 * Math.sin(a * Math.PI) : 0;
  const jumpX = air ? (a < 0.5 ? 28 * a : 14 - 30 * (a - 0.5)) : 0;
  x = Math.round(x + skid + jumpX);
  // the speed trace, drawn up to "now"
  rect(ctx, C.ink, 11, 74, 139, 13);
  rect(ctx, "#1f1e33", 11, 84, 139, 1);
  for (let i = 0; i <= 100; i++) {
    const v = speed(i) / 3;
    if (v <= 0) continue;
    rect(ctx, i < f ? C.cyan : "#2a2847", 12 + i, 84 - Math.round(v * 9), 1, Math.round(v * 9));
  }
  if (f >= 8 && f < 16 && f % 3 === 0) dust(ctx, x - 2, 65, 0.3, C.dim);
  if (f >= 32 && f < 38 && f % 2 === 0) dust(ctx, x + 19, 65, 0.35, C.dim);
  if (f >= 76 && f < 84) dust(ctx, x + 9, 66, span(f, 76, 84), C.dim);
  if (air) text(ctx, a < 0.5 ? "►" : "◄", x + 9, 66 - Math.round(jumpY) - 30, C.cyan, 1, { align: "center" });
  // at rest the hero breathes; on the ground in motion he lifts with each footfall
  const rest = f < 8 || f >= 84;
  actor(ctx, HERO, x, 66 - Math.round(jumpY) - (air ? 0 : rest ? breathe(t) : footfall(t)), HERO_YELLOW, {
    flip: f >= 67 && f < 80, sy: f >= 8 && f < 11 ? 0.9 : 1,
  });
}

// --------------------------------------------------------------- camera follow
// The dead zone holds the view still. Pushing its right edge scrolls the camera with a lag, the
// track below shows where the camera is, and at the room's end the camera stops at the wall.
const ZONE = [56, 12, 48, 50];
const WORLD = 320;
function cameraFollow(ctx, t) {
  const f = Math.floor((t % 4.2) * 30);
  const walk = frame => Math.min(120, frame) * 2.3 + 14;
  // the camera chases the point that keeps the hero's right edge on the dead zone's edge
  let cam = 0, before = 0;
  for (let i = 0; i <= f; i++) {
    before = cam;
    cam += (clamp(walk(i) + 18 - (ZONE[0] + ZONE[2]), 0, WORLD - W) - cam) * 0.14;
  }
  const wall = cam >= WORLD - W - 0.5, tracking = cam > 0.5 && cam !== before && !wall;
  background(ctx, t, 62);
  ctx.save();
  ctx.translate(-Math.round(cam), 0);
  for (let i = 0; i < 10; i++) {
    const px = 8 + i * 32;
    rect(ctx, "#1c1b2e", px, 14, 10, 48);
    rect(ctx, "#2b2946", px, 14, 2, 48);
    rect(ctx, "#141320", px, 14, 10, 3);
  }
  rect(ctx, "#0f0e18", WORLD - 3, 6, 3, 56);
  for (let i = 0; i < 20; i++) rect(ctx, "#22213a", i * 16, 62, 8, 1);
  ctx.restore();
  const sx = Math.round(walk(f) - cam), home = f >= 120;
  actor(ctx, HERO, sx, 62 - (home ? breathe(t) : footfall(t)), HERO_YELLOW);
  if (f < 120 && f % 7 === 0) dust(ctx, sx - 1, 61, 0.3, C.dim);
  const zoneColor = tracking ? C.cyan : wall ? C.gold : C.dim;
  for (let i = 0; i < ZONE[2]; i += 4) { rect(ctx, zoneColor, ZONE[0] + i, ZONE[1], 2, 1); rect(ctx, zoneColor, ZONE[0] + i, ZONE[1] + ZONE[3], 2, 1); }
  for (let j = 0; j < ZONE[3]; j += 4) { rect(ctx, zoneColor, ZONE[0], ZONE[1] + j, 1, 2); rect(ctx, zoneColor, ZONE[0] + ZONE[2], ZONE[1] + j, 1, 2); }
  // camera track
  rect(ctx, C.ink, 13, 75, 134, 9);
  rect(ctx, C.panel2, 14, 76, 132, 7);
  rect(ctx, wall ? C.gold : C.cyan, 14 + Math.round((cam / (WORLD - W)) * 128), 76, 4, 7);
}

// ------------------------------------------------------------------ UI spring
// Toggle a panel and the simulated spring opens it past its size and settles; the plot below
// draws the same response live, overshoot and all, against a dashed target line.
const spring = (u, zeta = 0.45, omega = 16) => {
  if (u <= 0) return 0;
  const damped = omega * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * omega * u) * (Math.cos(damped * u) + ((zeta * omega) / damped) * Math.sin(damped * u));
};
const PRESS = 10, RELEASE = 46;
const response = frame => spring((frame - PRESS) / 30) * (1 - spring((frame - RELEASE) / 30));
// a hand pointer, 7×10
const POINTER = ["x......", "xx.....", "xwx....", "xwwx...", "xwwwx..", "xwwwwx.", "xwwwwwx", "xwwxxx.", "xwx.x..", "xx....."];
function springPanel(ctx, t) {
  const f = Math.floor((t % 3) * 30);
  const value = response(f);
  background(ctx, t, 90);
  // the plot draws itself up to "now": 0 at the baseline, 1 at the dashed target
  rect(ctx, C.ink, 11, 54, 139, 32);
  for (let x = 14; x < 148; x += 4) rect(ctx, C.cyanDeep, x, 62, 2, 1);
  rect(ctx, "#1f1e33", 14, 80, 132, 1);
  for (let g = 1; g <= f; g++) {
    const y0 = 80 - Math.round(response(g - 1) * 18), y1 = 80 - Math.round(response(g) * 18);
    rect(ctx, C.cyan, 14 + Math.round((g * 132) / 90), Math.min(y0, y1), 1, Math.abs(y1 - y0) + 1);
  }
  // the playhead rides the leading edge of the plot
  if (f >= 1) rect(ctx, C.white, 14 + Math.round((f * 132) / 90), 80 - Math.round(value * 18), 2, 2);
  // the switch and the panel it opens, hinged at the switch
  const on = f >= PRESS && f < RELEASE, knob = easeOut(span(f, on ? PRESS : RELEASE, on ? PRESS + 5 : RELEASE + 5));
  rect(ctx, C.ink, 121, 9, 22, 10);
  rect(ctx, on ? C.cyan : C.faint, 122, 10, 20, 8);
  rect(ctx, C.white, 123 + Math.round((on ? knob : 1 - knob) * 14), 11, 5, 6);
  if (value > 0.01) {
    const w = Math.round(104 * (0.5 + 0.5 * value)), h = Math.round(30 * value), left = 118 - w, top = 10;
    ctx.globalAlpha = clamp(value * 1.6);
    rect(ctx, C.line, left - 1, top - 1, w + 2, h + 2);
    rect(ctx, C.panel, left, top, w, h);
    rect(ctx, C.cyanDeep, left, top, w, Math.max(1, Math.round(3 * value)));
    for (const [row, frac] of [[8, 0.8], [15, 0.62], [22, 0.7]]) {
      if (row * value + 3 > h) break;
      rect(ctx, C.dim, left + Math.round(6 * value), top + Math.round(row * value), Math.round((w - 14) * frac * value), Math.max(1, Math.round(2 * value)));
    }
    ctx.globalAlpha = 1;
  }
  // the pointer drifts in, taps the switch open and shut, then hovers where it rests
  const tap = (f >= PRESS && f < PRESS + 3) || (f >= RELEASE && f < RELEASE + 3);
  const arrive = easeOut(span(f, 0, 9));
  const px = Math.round(lerp(152, 134, arrive)), py = Math.round(lerp(36, 20, arrive) + Math.sin(t * 5) * 1.5) + (tap ? 1 : 0);
  sprite(ctx, POINTER, px, py, { x: C.ink, w: C.white });
}

// --------------------------------------------------------------- camera shake
// The same hit, seen through the camera: a blast knocks the room about with offsets that decay
// along both axes, while the trace below records the shake as it dies out. The hero is thrown
// down, gets up as the crate blinks back in, and walks home to set it off again two seconds in.
const shakeX = seconds => Math.round(4 * decay(seconds, 7) * Math.sin(seconds * 95 + 1.3));
const shakeY = seconds => Math.round(3 * decay(seconds, 8) * Math.cos(seconds * 77));
const BOOM = 10;
function cameraShake(ctx, t) {
  const f = Math.floor((t % 2) * 30), since = f < BOOM ? -1 : (f - BOOM) / 30;
  rect(ctx, C.ink, 0, 0, W, STAGE[1]);
  ctx.save();
  ctx.translate(since >= 0 ? shakeX(since) : 0, since >= 0 ? shakeY(since) : 0);
  // the room, drawn past the frame on every side so the shake never shows an edge
  rect(ctx, "#1e1d33", -6, -6, W + 12, 72);
  for (let y = 2; y < 64; y += 8) {
    rect(ctx, "#232140", -6, y, W + 12, 1);
    for (let x = (y / 8) % 2 ? 4 : 12; x < W + 6; x += 16) rect(ctx, "#232140", x, y - 7, 1, 7);
  }
  rect(ctx, "#15141f", -6, 66, W + 12, 30);
  rect(ctx, "#2f2c4a", -6, 65, W + 12, 1);
  rect(ctx, C.steelDark, 34, 14, 28, 32);
  rect(ctx, "#3f5f9a", 36, 16, 24, 28);
  rect(ctx, Math.floor(t * 6) % 3 ? "#5579bd" : "#6289cc", 36, 16, 10, 12);
  rect(ctx, C.steelDark, 47, 16, 2, 28);
  rect(ctx, C.steelDark, 36, 29, 24, 2);
  motes(ctx, t, 64, 8, 2);
  // the hero walks up to the crate, is thrown down by the blast, sits dazed, gets up and walks home
  const walking = f < BOOM || f >= 34, dazed = f >= 18 && f < 27;
  const knock = f >= BOOM && f < 18 ? Math.round(5 * (1 - span(f, BOOM, 18))) : 0;
  const hx = f < BOOM ? Math.round(lerp(40, 64, f / BOOM)) : f < 34 ? 64 : Math.round(lerp(64, 40, easeInOut(span(f, 34, 48))));
  const step = Math.floor(t * 10) % 2;
  actor(ctx, HERO, hx - knock, 65 - (walking ? step : breathe(t)), HERO_TEAL, {
    flip: f >= 34, tint: f >= BOOM && f < BOOM + 2 ? C.white : null, sy: dazed ? 0.8 : 1, sx: dazed ? 1.15 : 1,
  });
  if (walking && f % 5 === 0) dust(ctx, f >= 34 ? hx + 18 : hx, 64, 0.35, C.dim);
  const crate = f < BOOM || f >= 26;
  if (crate && !(f >= 26 && f < 36 && f % 4 >= 2)) {
    rect(ctx, "#1a1008", 99, 45, 22, 21);
    rect(ctx, "#8a5a2b", 100, 46, 20, 19);
    rect(ctx, "#a8703a", 100, 46, 20, 3);
    line(ctx, 101, 47, 118, 63, "#5c3a18");
    line(ctx, 118, 47, 101, 63, "#5c3a18");
  }
  if (f >= BOOM && f <= BOOM + 12) {
    const burst = f - BOOM;
    if (burst < 6) star(ctx, 110, 54, [8, 11, 10, 8, 5, 3][burst], burst < 2 ? C.white : burst < 4 ? C.gold : C.orange);
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2, reach = 6 + burst * 3.2 * (0.6 + noise(i, 4));
      if (burst < 9) rect(ctx, i % 2 ? C.gold : C.orange, 110 + Math.cos(angle) * reach, 54 + Math.sin(angle) * reach * 0.8, 2, 2);
    }
    for (let i = 0; i < 5; i++) if (burst > 3) rect(ctx, "#4a4760", 104 + i * 3, 46 - (burst - 3) * (1 + noise(i, 8)), 4, 4);
  }
  ctx.restore();
  rect(ctx, C.ink, 11, 74, 139, 13);
  rect(ctx, "#1f1e33", 11, 80, 139, 1);
  for (let g = Math.max(0, f - 44); g <= f; g++) {
    const x = 12 + (g - Math.max(0, f - 44)) * 2.7, age = (g - BOOM) / 30;
    if (g < BOOM) continue;
    rect(ctx, C.purple, x, 80 - shakeY(age), 2, 1);
    rect(ctx, C.cyan, x, 80 + shakeX(age) * 0.8, 2, 1);
  }
}

export const scenes = {
  "feel-jump": () => pixelScene(jumpForgiveness),
  "feel-move": () => pixelScene(movement),
  "feel-camera": () => pixelScene(cameraFollow),
  "feel-spring": () => pixelScene(springPanel),
  "camera-shake": () => pixelScene(cameraShake),
};
