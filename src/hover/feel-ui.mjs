// Interface labs: weapon switching, the reload commit and the typewriter. The first two are pixel
// scenes with a slot bar on top; the typewriter draws real text at the card's own resolution so
// every script stays legible in all five languages.
import {
  C, background, arches, sprite, text, rect, span, easeOut, clamp, pixelScene,
} from "./draw.mjs";
import { actor, knight, SWORD_TIPS, star } from "./actors.mjs";
import { KNIGHT_STEEL, SLIME, SLIME_GREEN, PISTOL, GUN, ICONS, HERO, HERO_YELLOW } from "./sprites.mjs";
import { FONT_STACK, wrap } from "./text.mjs";


// ------------------------------------------------------------- weapon switch
// Holster, draw, and an input queued mid-draw that fires the moment the draw completes. The slot
// bar tracks which weapon is in hand and the strip below fills with each phase.
const SLOTS = ["pistol", "sword", "bow"];
function weaponSwitch(ctx, t) {
  const f = Math.floor((t % 2.4) * 30);
  // how far each weapon is out of its holster, 0 → 1
  const scales = [
    f < 6 ? 1 : 1 - span(f, 6, 14),
    f < 16 ? 0 : f < 32 ? span(f, 16, 26) : f < 40 ? 1 - span(f, 32, 40) : 0,
    f < 42 ? 0 : span(f, 42, 54),
  ];
  const phase = [[6, 14, C.red], [14, 32, C.cyan], [32, 40, C.red], [40, 58, C.cyan]].find(([from, to]) => f >= from && f < to);
  // the key that starts each swap: 2 right away, 3 queued while the sword is still being drawn
  const queued = f >= 22 && f < 32;
  const press = f < 4 ? 1 : f >= 22 && f < 26 ? 2 : -1;
  background(ctx, t, 82, 50);
  arches(ctx, 82);
  SLOTS.forEach((name, i) => {
    const x = 16 + i * 46, ready = scales[i] >= 1, lit = i === press;
    rect(ctx, C.ink, x - 1, 5, 38, 32);
    rect(ctx, lit ? C.cyanDeep : ready ? C.cyan : C.panel2, x, 6, 36, 30);
    const [rows, colors] = ICONS[name];
    sprite(ctx, rows, x + 6, 9, colors, { sx: 2, sy: 2, alpha: 0.35 + 0.65 * scales[i] });
    // a shine crosses the slot whose weapon is in hand
    if (ready) { ctx.globalAlpha = 0.24; rect(ctx, C.white, x + 1 + ((t % 1.2) / 1.2) * 33, 7, 3, 28); ctx.globalAlpha = 1; }
    if (lit) rect(ctx, C.text, x + 1, 7, 7, 7);
    text(ctx, String(i + 1), x + 3, 8, lit ? C.ink : ready ? C.ink : C.faint, 1, { shadow: false });
  });
  // the phase strip, and the queued input waiting at its end
  rect(ctx, C.ink, 15, 40, 140, 7);
  rect(ctx, C.panel2, 16, 41, 138, 5);
  if (phase) rect(ctx, phase[2], 16, 41, Math.max(1, Math.round(138 * span(f, phase[0], phase[1]))), 5);
  if (queued) for (let i = 0; i < 2; i++) {
    const on = (f + i * 3) % 6 < 3;
    rect(ctx, on ? C.gold : C.goldDeep, 132 + i * 4, 42, 3, 3);
  }
  // the knight and whatever is in hand
  const air = Math.floor(t * 5) % 2, hx = 87, hy = 63 - air;
  knight(ctx, KNIGHT_STEEL, 62, 82 - air);
  const [pistol, blade, bow] = scales;
  if (pistol > 0.04) sprite(ctx, PISTOL, hx - 2, hy - 6, GUN, { sx: 2 * pistol, sy: 2 * pistol });
  if (blade > 0.04) {
    const [dx, dy] = SWORD_TIPS[0], reach = Math.max(2, Math.round(1 + blade));
    for (let i = 0; i <= Math.round(blade * 6); i++) rect(ctx, i > 4 ? C.white : C.steel, hx + Math.round((dx * i) / 6), hy + Math.round((dy * i) / 6), reach, reach);
    rect(ctx, C.gold, hx - 1, hy - 1, 4, 4);
  }
  if (bow > 0.04) sprite(ctx, ICONS.bow[0], hx - 6, hy - 17, ICONS.bow[1], { sx: 2 * bow, sy: 2 * bow });
  for (const ready of [26, 54]) if (f >= ready && f < ready + 3) star(ctx, hx + 5, hy - 8, f === ready ? 6 : 4, C.white);
  if (queued) text(ctx, "+1", 148, 41, C.gold, 1, { align: "right", alpha: f % 6 < 3 ? 1 : 0.5 });
}

// -------------------------------------------------------------------- reload
// Three shots empty the magazine. A reload cancelled mid-way leaves the count untouched; the
// second one is released inside the gold window four fifths of a second in, so the magazine
// refills with a flash, and the next burst starts half a second later.
function reload(ctx, t) {
  const f = Math.floor((t % 3) * 30);
  background(ctx, t, 70);
  const shots = [8, 16, 24];
  const fired = shots.filter(frame => f >= frame).length;
  const cancelled = f >= 50 && f < 60, perfect = f >= 77;
  const rounds = fired < 3 ? 8 - fired : perfect ? 8 : 5;
  // magazine (eight rounds) and the reserve
  for (let i = 0; i < 8; i++) {
    const x = 14 + i * 7, loaded = i < rounds;
    rect(ctx, loaded ? (perfect && f < 80 ? C.white : C.gold) : C.panel2, x, 12, 4, 9);
    rect(ctx, loaded ? "#fff3cf" : C.line, x, 12, 4, loaded ? 2 : 1);
  }
  text(ctx, String(rounds), 73, 14, C.text, 2);
  text(ctx, "×" + (perfect ? 15 : 18), 148, 14, C.dim, 2, { align: "right" });
  // the gun, its recoil and the target it is shooting
  const recoil = shots.some(frame => f >= frame && f < frame + 3) ? 3 : 0;
  sprite(ctx, PISTOL, 62 - recoil, 46, GUN, { sx: 3, sy: 3 });
  const hit = shots.some(frame => f >= frame + 3 && f < frame + 9);
  const flash = shots.some(frame => f === frame + 3 || f === frame + 4);
  actor(ctx, SLIME, 118, 70, SLIME_GREEN, { sx: hit ? 1.2 : 1, sy: hit ? 0.82 : 1, tint: flash ? C.white : null });
  for (const frame of shots) {
    const age = (f - frame) / 30;
    if (f >= frame && f < frame + 2) star(ctx, 90 - recoil, 53, 5, C.white);
    if (f >= frame + 1 && f < frame + 4) rect(ctx, C.cyan, 96 + (f - frame - 1) * 8, 54, 7, 2);
    if (age >= 0.1 && age < 0.65) text(ctx, "-4", 134, 42 - 10 * easeOut(span(age, 0.1, 0.35)), C.text, 1, { alpha: 1 - span(age, 0.4, 0.65) });
  }
  // the reload strip with the active-reload window marked in gold
  const x = 22, w = 116, y = 75, h = 6;
  rect(ctx, perfect && f < 81 ? C.white : C.ink, x - 1, y - 1, w + 2, h + 2);
  rect(ctx, C.panel2, x, y, w, h);
  rect(ctx, C.goldDeep, x + Math.round(w * 0.62), y, Math.round(w * 0.16), h);
  const progress = f < 34 ? 0 : f < 50 ? 0.4 * span(f, 34, 50) : f < 56 ? 0.4 * (1 - span(f, 50, 56)) : f < 60 ? 0 : span(f, 60, 84);
  if (progress > 0) rect(ctx, cancelled ? C.red : perfect ? C.gold : C.cyan, x, y, Math.max(1, Math.round(w * progress)), h);
  if (cancelled) text(ctx, "×", x + Math.round(w * 0.4) - 2, y - 10, C.red, 1);
  if (perfect && f < 91) text(ctx, "+3", 60, 28 - 8 * easeOut(span(f, 77, 85)), C.gold, 2, { alpha: 1 - span(f, 87, 91) });
}

// ---------------------------------------------------------------- typewriter
// Characters land one by one, pausing a beat on punctuation, with a block cursor that blinks
// once a page is done and a prompt that bounces until the next page. The script is the card's
// own title and description, so it is always in the page's language.
const RATE = 0.05;
function schedule(page) {
  const times = [];
  let clock = 0;
  for (const ch of page) {
    if (/^[，,、；：]$/.test(ch)) clock += 0.18;
    else if (/^[。！？….!?:;]$/.test(ch)) clock += 0.28;
    times.push(clock);
    clock += /\S/.test(ch) ? RATE : RATE * 0.5;
  }
  return { times, done: clock };
}
function typewriter(stage) {
  const script = (Array.isArray(stage.text) ? stage.text : [stage.text]).filter(page => typeof page === "string" && page.trim());
  const pages = (script.length ? script : ["…"]).map(schedule);
  const hold = 0.6;
  const total = pages.reduce((sum, page) => sum + page.done + hold, 0);
  return {
    size: [Math.max(2, Math.round(stage.width * stage.dpr)), Math.max(2, Math.round(stage.height * stage.dpr))],
    fps: 30, ui: true, loop: total,
    draw(ctx, time, w, h) {
      const t = time % total;
      let index = 0, local = t;
      while (index < pages.length - 1 && local > pages[index].done + hold) local -= pages[index].done + hold, index++;
      const page = pages[index], value = script[index] ?? "…";
      const done = local >= page.done, sinceDone = local - page.done;
      const pad = Math.round(h * 0.09), face = Math.round(h * 0.42), size = Math.round(clamp(h * 0.088, 11, 24));
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = C.sky[1];
      ctx.fillRect(0, 0, w, h);
      const boxX = pad, boxY = Math.round(h * 0.2), boxW = w - pad * 2, boxH = h - boxY - pad;
      ctx.fillStyle = "#12101a";
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.fillStyle = C.line;
      ctx.fillRect(boxX, boxY, boxW, 1);
      // the speaker
      const px = boxX + Math.round(face * 0.24), py = boxY + Math.round((boxH - face) / 2);
      ctx.fillStyle = C.panel2;
      ctx.fillRect(px, py, face, face);
      ctx.fillStyle = C.cyanDeep;
      ctx.fillRect(px, py, face, 1);
      const unit = Math.max(2, Math.floor(face / 12));
      // the speaker breathes in the portrait frame
      actor(ctx, HERO, px + Math.round((face - 9 * unit) / 2), py + face - unit - (Math.floor(time * 4) % 2), HERO_YELLOW, { sx: unit / 2, sy: unit / 2 });
      // the script, wrapped to the box
      const tx = px + face + Math.round(face * 0.24), maxW = boxX + boxW - tx - pad;
      const lineHeight = Math.round(size * 1.5);
      ctx.font = `600 ${size}px ${FONT_STACK}`;
      ctx.textBaseline = "middle";
      const lines = wrap(value, maxW, sample => ctx.measureText(sample).width);
      let shown = 0;
      while (shown < value.length && page.times[shown] <= local) shown++;
      const top = boxY + Math.round((boxH - lines.length * lineHeight) / 2) + Math.round(lineHeight / 2);
      ctx.fillStyle = C.text;
      let cursor = [tx, top], offset = 0;
      lines.forEach((lineText, row) => {
        const count = clamp(shown - offset, 0, lineText.length);
        const part = lineText.slice(0, count), y = top + row * lineHeight;
        if (part) ctx.fillText(part, tx, y);
        // the cursor sits after the last revealed character: the line being typed, or the last one when done
        if ((shown > offset && shown <= offset + lineText.length) || (shown === 0 && row === 0)) cursor = [tx + ctx.measureText(part).width, y];
        offset += lineText.length;
      });
      if (!done || Math.floor(sinceDone * 2.4) % 2 === 0) {
        ctx.fillStyle = C.cyan;
        ctx.fillRect(Math.round(cursor[0]) + 2, Math.round(cursor[1] - size * 0.6), Math.max(3, Math.round(size * 0.5)), Math.round(size * 1.2));
      }
      // the page's remaining time runs out along a line under the box; then the prompt bounces
      if (done) {
        ctx.fillStyle = C.cyanDeep;
        ctx.fillRect(boxX, boxY + boxH + 2, Math.round(boxW * clamp(sinceDone / hold)), 2);
      }
      if (done) {
        const bounce = Math.round((1 - Math.cos(sinceDone * 9)) * 2), ax = boxX + boxW - pad - 12, ay = boxY + boxH - pad - 14 + bounce;
        ctx.fillStyle = C.cyan;
        for (let i = 0; i < 5; i++) ctx.fillRect(ax + i, ay + i, 12 - i * 2, 2);
      }
    },
  };
}

export const scenes = {
  "weapon-switch": () => pixelScene(weaponSwitch),
  "reload": () => pixelScene(reload),
  "typewriter": typewriter,
};
