// One pixelfx effect as a hover scene: the library's own renderer plays it on a dark stage, its
// origin resting on the floor when the effect expects one.
import { clearFrame, composite, createFrame, createFx } from "pixelfx";
import { motes } from "./draw.mjs";

// A finer stage than the drawn scenes: pixelfx frames run 128–320 px wide, so they keep their
// own pixels here instead of being scaled down.
const W = 320, H = 180;

/**
 * Where an effect's picture stops changing before its nominal end (the whole clip is measured in
 * tests/hover-previews.test.mjs), so the loop restarts as soon as it is over instead of holding
 * a still frame.
 */
const HELD = {
  "impacts/crit-hit": 0.88, "impacts/blunt-hit": 0.82, "impacts/hit-spark": 0.5, "melee/sword-slash": 0.65,
  "explosions/small-explosion": 5.15, "explosions/plasma-explosion": 1.5, "explosions/implosion": 1.6, "explosions/smoke-bomb": 4.8,
  "explosions/firework-burst": 2.95, "lightning/lightning-strike": 2.85, "ice/frost-nova": 3.3, "ice/ice-shatter": 2.8,
  "holy/heal": 1.8, "shadow/dark-explosion": 3.5, "water/splash": 2.45, "scifi/emp-blast": 2.7,
};
/** The rest between loops; a flash gets a long one, so it reads as an impact and never as a strobe. */
export const REST = { "impacts/impact-frame": 0.9, default: 0.2 };

/**
 * A looping pixelfx effect centred on a dark stage, its origin resting on the floor when the
 * effect expects one.
 * @param {{ meta: { size: [number, number], origin: [number, number], duration: number, loop?: boolean, fps?: number, bg?: string } }} mod effect module
 * @param {() => HTMLCanvasElement} makeCanvas a fresh buffer canvas
 * @param {string} id the effect's pixelfx id
 */
export function effectScene(mod, makeCanvas, id = "") {
  const { size: [fw, fh], origin } = mod.meta;
  const end = HELD[id] ?? mod.meta.duration, loop = end + (REST[id] ?? REST.default);
  const step = 1 / (mod.meta.fps ?? 30);
  // Effects run 80–320 px wide, so the small ones are blown up to read at card size: whole steps
  // once they fit, quarter steps below that, and never shrunk (that would drop pixels).
  const fit = Math.min((W - 24) / fw, (H - 24) / fh);
  const scale = fit >= 2 ? Math.floor(fit) : Math.max(1, Math.floor(fit * 4) / 4);
  const left = Math.round((W - fw * scale) / 2), top = Math.round((H - fh * scale) / 2);
  const floor = top + origin[1] * scale, ground = mod.meta.bg === "ground";
  const frame = createFrame(fw, fh), rgba = new Uint8ClampedArray(fw * fh * 4);
  const options = { x: origin[0], y: origin[1] };
  let fx = createFx(mod, options);
  const buffer = makeCanvas();
  buffer.width = fw;
  buffer.height = fh;
  const bctx = buffer.getContext("2d");
  const image = bctx.createImageData(fw, fh);
  const smooth = new WeakSet();
  const scene = {
    size: [W, H], fps: mod.meta.fps ?? 30, loop,
    /** Seconds between the picture stopping and the next loop starting. */
    held: loop - (HELD[id] ?? mod.meta.duration),
    /** Pixels the effect itself painted on the last frame (the stage and motes excluded). */
    inked: 0,
    draw(ctx, time) {
      if (!smooth.has(ctx)) {
        // nearest-neighbour, so a scaled-up effect keeps square pixels
        ctx.imageSmoothingEnabled = false;
        smooth.add(ctx);
      }
      const at = Math.min(time % loop, end);
      if (at < fx.t) fx = createFx(mod, options);
      while (fx.t + step < at - 0.001) fx.update(step);
      if (at > fx.t) fx.update(at - fx.t);
      clearFrame(frame);
      fx.draw(frame);
      image.data.set(composite(frame, rgba, null));
      let inked = 0;
      for (let i = 3; i < image.data.length; i += 4) if (image.data[i] > 127) inked++;
      scene.inked = inked;
      bctx.putImageData(image, 0, 0);
      // the stage: a banded backdrop and, for effects that land on something, a floor
      for (const [y0, y1, color] of ground
        ? [[0, floor - 24, "#1e1d33"], [floor - 24, floor, "#191828"], [floor, H, "#131220"]]
        : [[0, 60, "#1a1929"], [60, H, "#131220"]]) {
        ctx.fillStyle = color;
        ctx.fillRect(0, y0, W, y1 - y0);
      }
      if (ground) {
        ctx.fillStyle = "#2f2c4a";
        ctx.fillRect(0, floor, W, 1);
        ctx.fillStyle = "#1b1a2b";
        ctx.fillRect(0, floor + 10, W, 1);
      }
      // motes drift up through the stage, so it is never a frozen picture between loops
      motes(ctx, time, H - 2, 20, 3);
      ctx.drawImage(buffer, left, top, fw * scale, fh * scale);
    },
  };
  return scene;
}
