import { PAL, clearFrame, composite, createFrame, createFx } from "pixelfx";
import * as fireball from "pixelfx/fx/fire/fireball";
import * as slash from "pixelfx/fx/melee/sword-slash";
import * as lightning from "pixelfx/fx/lightning/lightning-strike";
import * as explosion from "pixelfx/fx/explosions/small-explosion";

export const stageWidth = 320;
export const stageHeight = 180;
export const barrelFrame = "/free-assets/downloads/barrel-wood-64px.png";
export const heroPoster = "/previews/home/stage.webp";
export const heroEffects = {
  "fire/fireball": { module: fireball, label: "fireball", hit: .55, scale: 2.1, y: 108, cycle: 1.35 },
  "melee/sword-slash": { module: slash, label: "slash", hit: .06, scale: 1.7, y: 144, cycle: 1.45 },
  "lightning/lightning-strike": { module: lightning, label: "lightning", hit: .1, scale: .68, y: 129, cycle: 2.3 },
  "explosions/small-explosion": { module: explosion, label: "explosion", hit: .14, scale: .76, y: 140, cycle: 2.7 },
};
export const heroPalettes = [
  ["", "default", "#ff853d"], ["arcane", "arcane", "#be69ed"], ["cyber", "cyan", "#4ce8d8"],
  ["poison", "venom", "#a8e04a"], ["gold", "gold", "#ffcc63"],
];
export const defaultEffect = "fire/fireball";
export const posterTime = heroEffects[defaultEffect].hit + .025;
export const stageBackground = "/previews/home/dungeon.webp";

export function effectRenderer(mod, palette = "") {
  const { size: [width, height], origin } = mod.meta;
  const frame = createFrame(width, height);
  const rgba = new Uint8ClampedArray(width * height * 4);
  const options = { x: origin[0], y: origin[1], ...(palette ? { palette: PAL[palette] } : {}) };
  let fx = createFx(mod, options);
  return { width, height, origin, render(time) {
    if (time < fx.t) fx = createFx(mod, options);
    const step = 1 / (mod.meta.fps ?? 30);
    while (fx.t + step < time - .001) fx.update(step);
    if (time > fx.t) fx.update(time - fx.t);
    clearFrame(frame);
    fx.draw(frame);
    return composite(frame, rgba, null);
  } };
}

export function stageLayout(id, time, { width, height, origin }, motion = true) {
  const { hit, scale, y, cycle } = heroEffects[id];
  const fire = id === defaultEffect;
  const contact = time - hit;
  const travel = fire ? Math.round(65 * Math.min(1, Math.max(0, -contact / hit))) : 0;
  const recoil = motion && contact >= 0 && contact < .19
    ? Math.round(Math.cos(contact * 57) * 5 * (1 - contact / .19)) : 0;
  return {
    barrel: { x: 191 + recoil, y: 79, size: 76, flash: motion && contact >= 0 && contact < .07 },
    effect: {
      x: Math.round((fire ? 214 : 228) - origin[0] * scale - travel),
      y: Math.round(y - origin[1] * scale),
      width: Math.round(width * scale),
      height: Math.round(height * scale),
      opacity: fire ? Math.min(1, Math.max(0, 1 - (contact - .06) / .28))
        : Math.min(1, (cycle - time) / .35),
    },
  };
}

export function stageEffectRenderer(id, palette = "") {
  return effectRenderer(heroEffects[id].module, palette);
}
