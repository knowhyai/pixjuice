// Game UI templates: the loot reels, the save slots, the stage results and the upgrade draft.
import {
  C, background, sprite, text, rect, line, span, easeOut, easeInOut, easeOutBack, noise, lerp, pixelScene,
} from "./draw.mjs";
import { star } from "./actors.mjs";
import { ICONS, TROPHY, TROPHY_C } from "./sprites.mjs";

// ---------------------------------------------------------------------- gacha
// Three reels spin, settle one after another on a matching pair and a rare, and the rare lands
// in a burst of gold: rays, sparkles and a lit frame around the winning reel.
const REEL = ["potion", "sword", "shield", "bow", "fire", "gem"];
const CELL = 26;
function gacha(ctx, t) {
  const f = Math.floor((t % 3) * 30);
  background(ctx, t, 90);
  const stops = [30, 42, 56], travel = [9, 14, 17], landing = [1, 1, 5], left = [31, 66, 101];
  const won = f >= 56;
  if (won) {
    // gold rays behind the reels, growing and thinning out
    const age = (f - 56) / 30;
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2 + 0.26, reach = 20 + age * 46;
      line(ctx, 83 + Math.cos(angle) * 18, 41 + Math.sin(angle) * 16, 83 + Math.cos(angle) * reach, 41 + Math.sin(angle) * reach * 0.9, i % 2 ? C.gold : C.goldDeep, Math.max(0, 1 - age * 1.4));
    }
  }
  for (let i = 0; i < 3; i++) {
    const x = left[i], rare = i === 2;
    const position = travel[i] * easeOut(span(f, 3, stops[i]));
    const spinning = f >= 3 && f < stops[i], settled = f >= stops[i];
    rect(ctx, C.ink, x - 3, 22, 32, 40);
    rect(ctx, settled && f < stops[i] + 2 ? C.white : won && rare ? C.gold : C.panel, x - 2, 23, 30, 38);
    const first = ((landing[i] - travel[i]) % REEL.length + REEL.length) % REEL.length;
    for (let slot = Math.floor(position) - 1; slot <= Math.floor(position) + 1; slot++) {
      const top = 27 + Math.round((slot - position) * CELL);
      if (top > 57 || top + 24 < 25) continue;
      const [rows, colors] = ICONS[REEL[((first + slot) % REEL.length + REEL.length) % REEL.length]];
      sprite(ctx, rows, x + 3, top, colors, { sx: 2, sy: 2, clip: [(25 - top) / 2, (57 - top) / 2] });
    }
    // motion streaks while the reel is at full speed
    if (spinning && f < stops[i] - 7) for (let s = 0; s < 2; s++) rect(ctx, C.cyanDeep, x + (s ? 25 : 0), 26 + ((f * 11 + i * 7 + s * 13) % 28), 1, 5);
    rect(ctx, settled ? C.text : C.dim, x - 2, 40, 2, 4);
    rect(ctx, settled ? C.text : C.dim, x + 26, 40, 2, 4);
    if (won && rare && f < 80) for (let s = 0; s < 4; s++) {
      const age = (f - 56) / 30, born = s * 0.12;
      if (age >= born) star(ctx, x - 6 + Math.round(noise(s, 3) * 40), 20 + Math.round(noise(s, 5) * 42), [4, 3, 2, 1][Math.min(3, Math.floor((age - born) * 24))], s % 2 ? C.white : C.gold);
    }
    // once the result is in, the winning reel keeps sparkling
    const sparkle = (f - 74 + 60) % 16;
    if (won && rare && f >= 74 && sparkle < 6) star(ctx, x + 13, 41, [2, 3, 4, 3, 2, 1][sparkle], C.white);
  }
  // the spin button: pressed in while the reels run, then lit for the result
  const pressed = f >= 3 && f < 9;
  rect(ctx, won ? C.gold : C.cyan, 56, 66 + (pressed ? 1 : 0), 48, 15);
  rect(ctx, won ? C.goldDeep : C.cyanDeep, 57, 67 + (pressed ? 1 : 0), 46, 13);
  sprite(ctx, ICONS.star[0], 74, 69 + (pressed ? 1 : 0), { ...ICONS.star[1], g: C.ink }, { sx: 1, sy: 1 });
  if (won && f < 72) star(ctx, 80, 73, [6, 8, 6, 4][Math.min(3, f - 56)], C.white);
}

// ------------------------------------------------------------------- save load
// The highlight slides from slot to slot. Each one it lands on writes with a pulsing progress
// strip, then takes its saved stamp with a small flash.
function check(ctx, x, y, color) {
  line(ctx, x, y + 3, x + 3, y + 6, color);
  line(ctx, x + 1, y + 3, x + 4, y + 6, color);
  line(ctx, x + 3, y + 6, x + 9, y, color);
  line(ctx, x + 4, y + 6, x + 10, y, color);
}
const SLOT_TOP = row => 12 + row * 24;
// the highlight's travels between slots ([from, to, row a, row b]) and each slot's write ([start, done])
const MOVES = [[20, 28, 0, 1], [46, 54, 1, 2], [74, 84, 2, 0]];
const WRITES = [[4, 18], [30, 44], [56, 70]];
function focusRow(frame) {
  let row = 0;
  for (const [from, to, a, b] of MOVES) {
    if (frame < from) break;
    row = lerp(a, b, easeInOut(span(frame, from, to)));
  }
  return row;
}
function saveLoad(ctx, t) {
  const f = Math.floor((t % 3) * 30);
  background(ctx, t, 90);
  for (let i = 0; i < 3; i++) {
    const y = SLOT_TOP(i), [start, done] = WRITES[i];
    const writing = f >= start && f < done, saved = i === 0 ? f < start || f >= done : f >= done;
    rect(ctx, C.line, 20, y - 1, 120, 21);
    rect(ctx, C.panel, 21, y, 118, 19);
    rect(ctx, C.ink, 25, y + 3, 13, 13);
    for (const [dx, dy, color] of [[1, 9, C.cyan], [4, 6, C.cyan], [7, 3, C.gold]]) rect(ctx, color, 26 + dx, y + 4 + dy, 3, 3);
    rect(ctx, writing ? C.faint : C.text, 42, y + 4, 52, 3);
    rect(ctx, C.faint, 42, y + 10, 30, 2);
    if (writing) {
      rect(ctx, C.ink, 94, y + 11, 40, 4);
      rect(ctx, f % 6 < 3 ? C.cyan : C.cyanDeep, 95, y + 12, Math.max(1, Math.round(38 * span(f, start, done))), 2);
    }
    if (saved) {
      const fresh = f < done + 5;
      check(ctx, 122, y + 6, fresh && f < done + 3 ? C.white : C.good);
      if (fresh) star(ctx, 127, y + 9, [5, 4, 3, 2, 1][f - done], C.white);
    }
  }
  // the sliding highlight, and the live dot of the slot it is on
  const top = Math.round(SLOT_TOP(focusRow(f)));
  for (const [x, y, w, h] of [[20, top - 1, 120, 1], [20, top + 20, 120, 1], [20, top - 1, 1, 22], [139, top - 1, 1, 22]]) rect(ctx, C.cyan, x, y, w, h);
  ctx.globalAlpha = 0.14;
  rect(ctx, C.cyan, 21, top, 118, 20);
  ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 7);
  rect(ctx, C.cyan, 14, top + 8, 4, 4);
  ctx.globalAlpha = 1;
}

// ----------------------------------------------------------------- settlement
// The trophy pops first, then three stars bounce in one by one, the score spins up and the rank
// lands with a flash.
function settlement(ctx, t) {
  const f = Math.floor((t % 3.2) * 30);
  background(ctx, t, 90);
  const grow = frame => (frame < 0 ? 0 : easeOutBack(span(frame, 0, 9), 2.2));
  const trophy = grow(f - 6);
  if (trophy > 0.05) sprite(ctx, TROPHY, 80, 27, TROPHY_C, { sx: 2.6 * trophy, sy: 2.6 * trophy, ax: 0.5, ay: 1 });
  for (const [i, x] of [50, 80, 110].entries()) {
    const [rows, colors] = ICONS.star, born = [16, 26, 36][i], scale = grow(f - born);
    sprite(ctx, rows, x, 52, colors, { sx: 2.2, sy: 2.2, ax: 0.5, ay: 1, tint: C.faint });
    if (scale > 0.05) {
      sprite(ctx, rows, x, 52 - (i === 1 ? 3 : 0), colors, { sx: 2.2 * scale, sy: 2.2 * scale, ax: 0.5, ay: 1, tint: f - born < 3 ? C.white : null });
      const age = f - born;
      if (age < 12) for (let s = 0; s < 8; s++) {
        const angle = (s / 8) * Math.PI * 2, reach = 4 + age * 1.6;
        rect(ctx, s % 2 ? C.gold : C.white, x + Math.cos(angle) * reach, 44 + Math.sin(angle) * reach * 0.8, 1, 1);
      }
      // once it has landed, a sparkle crosses the star in its turn
      const clock = (age - 10) % 18;
      if (age >= 10 && clock < 6) star(ctx, x + 7 - Math.min(6, clock), 42 - (clock >> 1), [2, 3, 4, 4, 3, 2][clock], C.white);
    }
  }
  // a shine travels down the cup
  const shine = (f + 6) % 40;
  if (shine < 20 && trophy > 0.9) rect(ctx, C.white, 77 + Math.round(shine / 3), 8 + shine, 2, 3);
  const value = Math.round(12340 * easeOut(span(f, 30, 62)));
  text(ctx, String(value), 76, 58, C.text, 3, { align: "center" });
  const rank = grow(f - 62), lift = Math.round(Math.sin(t * 5) * 1);
  if (rank > 0.05) {
    rect(ctx, C.gold, 118, 55 + lift, 18, 18);
    text(ctx, "S", 127, 59 + lift, C.ink, 3, { align: "center", shadow: false });
    if (f < 70) star(ctx, 127, 64 + lift, [6, 8, 5, 3][Math.min(3, f - 62)], C.white);
  }
  // two actions; the primary one breathes while it waits
  const breath = 0.6 + 0.4 * Math.sin(t * 5);
  ctx.globalAlpha = f < 62 ? 0.4 : 1;
  rect(ctx, C.cyan, 44, 74, 32, 12);
  ctx.globalAlpha = f < 62 ? 0.4 : breath;
  rect(ctx, C.cyanDeep, 45, 75, 30, 10);
  ctx.globalAlpha = f < 62 ? 0.4 : 1;
  rect(ctx, C.line, 84, 74, 32, 12);
  rect(ctx, C.panel2, 85, 75, 30, 10);
  ctx.globalAlpha = 1;
}

// -------------------------------------------------------------- upgrade draft
// Three perk cards rise in with a stagger. The focus lifts each in turn with a cyan edge and a
// twinkle on its icon; the pick flashes white, locks in gold, its stat row fills and sparkles.
function upgradeDraft(ctx, t) {
  const f = Math.floor((t % 3) * 30);
  background(ctx, t, 90);
  const icons = ["boots", "potion", "sword"], arrivals = [10, 24, 38];
  const focus = f < 10 ? -1 : f < 24 ? 0 : f < 38 ? 1 : f < 48 ? 2 : 1;
  const picked = f >= 48;
  for (let i = 0; i < 3; i++) {
    const x = 16 + i * 47, enter = easeOut(span(f - i * 3, 0, 8));
    const chosen = (i === focus && !picked) || (picked && i === 1);
    const y = 20 - (chosen ? 3 + (picked ? Math.round(Math.sin(t * 5) * 1) : 0) : 0) + Math.round((1 - enter) * 10);
    const dim = (focus >= 0 && i !== focus && !picked) || (picked && i !== 1);
    ctx.globalAlpha = enter * (dim ? (picked ? 0.35 : 0.55) : 1);
    rect(ctx, picked && i === 1 ? (f < 51 ? C.white : C.gold) : i === focus ? C.cyan : C.line, x, y, 36, 52);
    rect(ctx, C.panel, x + 1, y + 1, 34, 50);
    const [rows, colors] = ICONS[icons[i]];
    sprite(ctx, rows, x + 6, y + 6, colors, { sx: 2, sy: 2 });
    rect(ctx, C.dim, x + 5, y + 34, 26, 2);
    rect(ctx, C.faint, x + 5, y + 39, 18, 2);
    rect(ctx, C.ink, x + 5, y + 45, 26, 3);
    if (picked && i === 1) rect(ctx, C.good, x + 5, y + 45, Math.max(1, Math.round(26 * span(f, 58, 72))), 3);
    ctx.globalAlpha = enter;
    const lit = chosen;
    rect(ctx, lit ? C.cyan : C.panel2, x + 2, y - 8, 9, 9);
    text(ctx, String(i + 1), x + 6, y - 7, lit ? C.ink : C.dim, 1, { align: "center", shadow: false });
    ctx.globalAlpha = 1;
    const since = f - arrivals[i];
    if (since >= 0 && since < 8) star(ctx, x + 30, y + 8, [3, 5, 4, 2][Math.min(3, Math.floor(since / 2))], C.white);
    const sparkle = (f - 60) % 18;
    if (picked && i === 1 && f >= 60 && sparkle < 6) star(ctx, x + 30, y + 8, [2, 3, 4, 3, 2, 1][sparkle], C.white);
  }
  if (picked && f < 62) text(ctx, "+1", 63, 84 - Math.round(easeOut(span(f, 48, 56)) * 4), C.good, 2, { alpha: 1 - span(f, 56, 62) });
}

export const scenes = {
  gacha: () => pixelScene(gacha),
  "save-load": () => pixelScene(saveLoad),
  settlement: () => pixelScene(settlement),
  "upgrade-draft": () => pixelScene(upgradeDraft),
};
