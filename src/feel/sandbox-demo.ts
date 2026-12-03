// The /game-feel/ sandbox stage: a 240×135 logical pixel canvas that draws the
// SandboxWorld. Everything on screen is a function of the simulation state and
// the live params — the freeze, the shake, the flash, the launch, the squash and
// the sparks are all read back from the world each frame, never faked here.
//
// Two clocks again: the swing, knockback, squash and sparks advance on sim time
// (frozen by hit stop); the shake, flash frames and impact star run on real time.

import { flashColorById, type SandboxParams } from "./sandbox-params";
import {
  FRAME,
  GROUND_Y,
  ATTACKER_X,
  IMPACT_X,
  IMPACT_Y,
  VICTIM_HOME_X,
  VIEW_H,
  VIEW_W,
  WALL_X,
  WINDUP_FRAMES,
  SandboxWorld,
  shakePose,
  squashScale,
  type HitSnapshot,
} from "./sandbox-sim";

export interface SandboxDemo {
  setParams(p: SandboxParams): void;
  /** Start a swing. False while the previous hit is still landing. */
  attack(): boolean;
  setReducedMotion(on: boolean): void;
  /** Fires on the step a hit lands, with the numbers it was played with. */
  onHit(cb: (snap: HitSnapshot) => void): void;
  dispose(): void;
}

type Rgb = [number, number, number];

interface Palette {
  bg: Rgb;
  panel: Rgb;
  panel2: Rgb;
  line: Rgb;
  text: Rgb;
  acc: Rgb;
  acc2: Rgb;
  good: Rgb;
}

const FALLBACK: Palette = {
  bg: [11, 10, 16],
  panel: [23, 21, 34],
  panel2: [30, 27, 44],
  line: [43, 39, 64],
  text: [220, 216, 236],
  acc: [255, 77, 109],
  acc2: [76, 215, 255],
  good: [87, 227, 137],
};

function parseColor(raw: string, fallback: Rgb): Rgb {
  const s = raw.trim();
  const hex = s.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const fn = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (fn) return [Number(fn[1]), Number(fn[2]), Number(fn[3])];
  return fallback;
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const shade = (c: Rgb, f: number): Rgb => [Math.min(255, c[0] * f), Math.min(255, c[1] * f), Math.min(255, c[2] * f)];
const css = (c: Rgb, alpha = 1): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${alpha})`;

/** Deterministic star field, so the sky is identical on every load. */
const STARS: { x: number; y: number; p: number }[] = (() => {
  let s = 11;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  return Array.from({ length: 22 }, () => ({ x: Math.floor(rnd() * VIEW_W), y: 3 + Math.floor(rnd() * 34), p: rnd() * 6.28 }));
})();

const REST_ANGLE = (-100 * Math.PI) / 180;
const RAISED_ANGLE = (-150 * Math.PI) / 180;
const CONTACT_ANGLE = (38 * Math.PI) / 180;
const RECOVERY_FRAMES = 14;

export function createSandboxDemo(canvas: HTMLCanvasElement, initialParams: SandboxParams): SandboxDemo {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");

  let params = initialParams;
  let reducedMotion = false;
  let scale = 1;
  let disposed = false;
  const world = new SandboxWorld();
  const hitHooks: ((snap: HitSnapshot) => void)[] = [];

  let pal = FALLBACK;
  const readPalette = (): void => {
    const cs = getComputedStyle(document.documentElement);
    const v = (name: string, f: Rgb): Rgb => parseColor(cs.getPropertyValue(name), f);
    pal = {
      bg: v("--bg", FALLBACK.bg),
      panel: v("--panel", FALLBACK.panel),
      panel2: v("--panel2", FALLBACK.panel2),
      line: v("--line", FALLBACK.line),
      text: v("--text", FALLBACK.text),
      acc: v("--acc", FALLBACK.acc),
      acc2: v("--acc2", FALLBACK.acc2),
      good: v("--good", FALLBACK.good),
    };
  };
  readPalette();

  const rect = (x: number, y: number, w: number, h: number, color: string): void => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  };

  const resize = (): void => {
    const cssW = Math.max(1, canvas.clientWidth || VIEW_W);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const k = Math.max(1, Math.round((cssW * dpr) / VIEW_W));
    if (canvas.width !== VIEW_W * k || canvas.height !== VIEW_H * k) {
      canvas.width = VIEW_W * k;
      canvas.height = VIEW_H * k;
    }
    scale = k;
  };

  const tick = (): void => {
    const res = world.step(FRAME, params);
    if (res.impacted && world.lastHit) for (const cb of hitHooks) cb(world.lastHit);
  };

  /** Sword angle and lunge for the current swing frame. */
  const swing = (): { angle: number; lunge: number; trail: number[] } => {
    const f = world.swingFrame;
    if (world.phase !== "windup" && (f === 0 || f > WINDUP_FRAMES + RECOVERY_FRAMES)) {
      return { angle: REST_ANGLE, lunge: 0, trail: [] };
    }
    if (world.phase === "windup") {
      // the last third of the swing is the fast part — anticipation, then the strike
      const u = Math.min(1, f / WINDUP_FRAMES);
      const eased = u < 0.7 ? 0.15 * (u / 0.7) : 0.15 + 0.85 * ((u - 0.7) / 0.3) ** 1.6;
      const at = (step: number): number => {
        const uu = Math.min(1, step / WINDUP_FRAMES);
        const ee = uu < 0.7 ? 0.15 * (uu / 0.7) : 0.15 + 0.85 * ((uu - 0.7) / 0.3) ** 1.6;
        return RAISED_ANGLE + (CONTACT_ANGLE - RAISED_ANGLE) * ee;
      };
      const trail = f >= WINDUP_FRAMES - 2 ? [at(f - 2), at(f - 1)] : [];
      return { angle: RAISED_ANGLE + (CONTACT_ANGLE - RAISED_ANGLE) * eased, lunge: Math.round(eased * 7), trail };
    }
    const r = Math.min(1, (f - WINDUP_FRAMES) / RECOVERY_FRAMES);
    return { angle: CONTACT_ANGLE + (REST_ANGLE - CONTACT_ANGLE) * r, lunge: Math.round((1 - r) * 7), trail: [] };
  };

  const drawKnight = (): void => {
    const { angle, lunge, trail } = swing();
    const x = ATTACKER_X + lunge;
    const y = GROUND_Y;
    const armor = css(pal.acc);
    const armorDark = css(shade(pal.acc, 0.62));
    const idle = world.phase === "windup" ? 0 : Math.floor(performance.now() / 420) % 2;

    // legs, torso, belt
    rect(x - 4, y - 6, 3, 6, armorDark);
    rect(x + 1, y - 6, 3, 6, armorDark);
    rect(x - 5, y - 15 - idle, 10, 9, armor);
    rect(x - 5, y - 8 - idle, 10, 1, armorDark);
    // helmet + visor (facing the victim)
    rect(x - 4, y - 21 - idle, 8, 6, armor);
    rect(x - 4, y - 16 - idle, 8, 1, armorDark);
    rect(x + 1, y - 19 - idle, 3, 2, css(pal.bg));
    // shield on the back arm
    rect(x - 9, y - 16 - idle, 3, 8, css(pal.acc2));
    rect(x - 9, y - 13 - idle, 3, 2, css(shade(pal.acc2, 0.6)));

    // sword: pivot at the hand, blade along the rotated +x axis
    const handX = x + 4;
    const handY = y - 13 - idle;
    ctx.save();
    ctx.translate(Math.round(handX * scale) / scale, Math.round(handY * scale) / scale);
    for (const [i, a] of trail.entries()) {
      ctx.save();
      ctx.rotate(a);
      rect(2, 0, 15, 1, css(pal.text, 0.18 + i * 0.16));
      ctx.restore();
    }
    ctx.rotate(angle);
    rect(0, -1, 3, 3, armorDark); // grip
    rect(3, -1, 13, 2, css(pal.text));
    rect(14, -1, 2, 2, css(pal.acc2)); // tip glint
    ctx.restore();
  };

  const drawSlime = (): void => {
    const amount = reducedMotion ? 0 : params.squash.on ? params.squash.squashAmount : 0;
    const { x: sx, y: sy } = squashScale(world.squash, amount);
    const cx = VICTIM_HOME_X + world.victimX;
    const bottom = GROUND_Y;
    const breathe = reducedMotion || world.phase === "freeze" ? 0 : Math.sin(performance.now() / 520) * 0.03;
    const w = 18 * sx * (1 + breathe);
    const h = 14 * sy * (1 - breathe);
    const body = world.flashOn && params.flash.on ? css(parseColor(flashColorById(params.flash.flashColor).hex, [255, 255, 255])) : css(pal.good);
    const dark = css(shade(pal.good, 0.6));
    const light = css(shade(pal.good, 1.3));

    // speed lines while the launch is still fast
    if (world.victimVX > 260 && !world.flashOn) {
      rect(cx - w / 2 - 12, bottom - h * 0.7, 9, 1, css(pal.text, 0.35));
      rect(cx - w / 2 - 16, bottom - h * 0.45, 12, 1, css(pal.text, 0.25));
    }

    // dome built from four stacked slabs, squashed around the feet
    rect(cx - w / 2, bottom - (h * 8) / 14, w, (h * 8) / 14, body);
    rect(cx - (w * 16) / 36, bottom - (h * 11) / 14, (w * 16) / 18, (h * 3) / 14, body);
    rect(cx - (w * 12) / 36, bottom - (h * 13) / 14, (w * 12) / 18, (h * 2) / 14, body);
    rect(cx - (w * 8) / 36, bottom - h, (w * 8) / 18, h / 14, body);
    rect(cx - (w * 16) / 36, bottom - 1, (w * 16) / 18, 1, dark);
    rect(cx - w * 0.3, bottom - h * 0.78, w * 0.18, h * 0.14, light);

    // eyes (facing the knight) — squeezed shut for a moment after a hit
    const eyeY = bottom - h * 0.52;
    const hurt = world.sinceImpact >= 0 && world.sinceImpact < 0.45;
    const ink = world.flashOn && params.flash.on ? css(pal.bg, 0.35) : css(pal.bg);
    if (hurt) {
      for (const ex of [cx - w * 0.3, cx + w * 0.02]) {
        rect(ex, eyeY - 1, 1, 1, ink);
        rect(ex + 1, eyeY, 1, 1, ink);
        rect(ex, eyeY + 1, 1, 1, ink);
      }
    } else {
      rect(cx - w * 0.3, eyeY, 2, 2, ink);
      rect(cx + w * 0.02, eyeY, 2, 2, ink);
    }
  };

  const drawImpactStar = (): void => {
    // a hit star holds through the freeze — the "impact frame" — then pops away.
    // It belongs to the flash layer: flash off means no flash visuals at all.
    if (world.sinceImpact < 0 || reducedMotion || !params.flash.on) return;
    const held = world.phase === "freeze";
    const age = (world.sinceImpact * 60) / 6;
    if (!held && age > 1) return;
    const size = held ? 11 : Math.round(11 * (1 - age));
    const c = css(parseColor(flashColorById(params.flash.flashColor).hex, [255, 255, 255]));
    rect(IMPACT_X - size, IMPACT_Y, size * 2, 1, c);
    rect(IMPACT_X, IMPACT_Y - size, 1, size * 2, c);
    const d = Math.round(size * 0.6);
    for (let i = 1; i <= d; i++) {
      rect(IMPACT_X + i, IMPACT_Y + i, 1, 1, c);
      rect(IMPACT_X - i, IMPACT_Y + i, 1, 1, c);
      rect(IMPACT_X + i, IMPACT_Y - i, 1, 1, c);
      rect(IMPACT_X - i, IMPACT_Y - i, 1, 1, c);
    }
  };

  const draw = (now: number): void => {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // screen shake moves the whole stage; the background is drawn with overscan
    const shake = !reducedMotion && params.shake.on ? shakePose(world.sinceImpact, params.shake.shakeAmp, params.shake.shakeDecay, params.shake.shakeFreq) : { x: 0, y: 0 };
    ctx.translate(-Math.round(shake.x * scale) / scale, -Math.round(shake.y * scale) / scale);

    // sky: six hard bands, bg → panel
    const bands = 6;
    for (let i = 0; i < bands; i++) {
      rect(-48, -48 + ((VIEW_H + 96) / bands) * i, VIEW_W + 96, (VIEW_H + 96) / bands + 1, css(mix(pal.bg, pal.panel, i / (bands - 1))));
    }
    for (const s of STARS) {
      const tw = 0.55 + 0.45 * Math.sin(now / 700 + s.p);
      rect(s.x, s.y, 1, 1, css(pal.text, reducedMotion ? 0.6 : tw));
    }
    // hills: a ridge line with flat-topped silhouettes behind the arena
    rect(-48, GROUND_Y - 20, VIEW_W + 96, 20, css(mix(pal.bg, pal.line, 0.3)));
    for (const [hx, hw, hh] of [
      [-8, 40, 10],
      [40, 44, 17],
      [92, 34, 8],
      [130, 40, 13],
    ] as const) {
      rect(hx, GROUND_Y - 20 - hh, hw, hh + 20, css(mix(pal.bg, pal.line, 0.3)));
      rect(hx + 6, GROUND_Y - 20 - hh + 4, hw - 12, hh + 20, css(mix(pal.bg, pal.line, 0.42)));
    }
    // ground tiles
    rect(-48, GROUND_Y, VIEW_W + 96, VIEW_H - GROUND_Y + 48, css(pal.panel));
    rect(-48, GROUND_Y, VIEW_W + 96, 1, css(pal.line));
    for (let x = -48; x < VIEW_W + 48; x += 8) rect(x, GROUND_Y + 1, 1, VIEW_H - GROUND_Y + 48, css(pal.panel2));
    rect(-48, GROUND_Y + 9, VIEW_W + 96, 1, css(pal.panel2));

    // the arena wall
    rect(WALL_X + 6, GROUND_Y - 42, 12, 42, css(mix(pal.panel, pal.text, 0.1)));
    for (let y = GROUND_Y - 42; y < GROUND_Y; y += 6) rect(WALL_X + 6, y, 12, 1, css(pal.line));
    rect(WALL_X + 6, GROUND_Y - 42, 1, 42, css(shade(mix(pal.panel, pal.text, 0.1), 1.4)));

    drawSlime();
    drawKnight();

    // sparks
    for (const s of world.sparks) {
      const a = Math.min(1, (s.life / s.max) * 1.6);
      rect(s.x, s.y, s.big ? 2 : 1, s.big ? 2 : 1, css(s.tone === 0 ? pal.acc : pal.acc2, a));
    }
    drawImpactStar();
  };

  let raf = 0;
  let last = performance.now();
  let acc = 0;
  /** A swing asked for while another hit was still landing plays right after it. */
  let queued = false;
  const frame = (now: number): void => {
    if (disposed) return;
    const realDt = Math.min((now - last) / 1000, 0.1);
    last = now;
    acc += realDt;
    let steps = 0;
    while (acc >= FRAME && steps < 5) {
      tick();
      acc -= FRAME;
      steps++;
    }
    if (steps === 5) acc = 0; // back from a hidden tab: never replay the backlog
    if (queued && !world.busy) {
      queued = false;
      world.trigger();
    }
    if (canvas.dataset.phase !== world.phase) canvas.dataset.phase = world.phase;
    draw(now);
    raf = requestAnimationFrame(frame);
  };

  const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
  if (resizeObserver) resizeObserver.observe(canvas);
  window.addEventListener("resize", resize);
  const themeObserver = new MutationObserver(readPalette);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  canvas.addEventListener("pointerdown", (e) => {
    // a tap on the stage is a hit; the page also offers a button and the Space key
    e.preventDefault();
    world.trigger();
  });

  resize();
  raf = requestAnimationFrame(frame);

  return {
    setParams(p) {
      params = p;
    },
    attack() {
      if (world.trigger()) return true;
      queued = true; // a slider released mid-hit still gets its replay
      return false;
    },
    setReducedMotion(on) {
      reducedMotion = on;
    },
    onHit(cb) {
      hitHooks.push(cb);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      themeObserver.disconnect();
    },
  };
}
