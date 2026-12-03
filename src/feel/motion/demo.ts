import { damagePose, dashOffset, invincibility, type DamageParams, type DashParams } from "./model";

const W = 480;
const H = 270;
const FLOOR = 206;
const runner = [
  "  AAAA  ", " AABBBA ", " AABCCA ", "  ABDD  ", "  BBBB  ",
  " ABKBBA ", "AB KBB A", "   BB   ", "  A  A  ", " AA  AA ",
];
const target = ["   AAAA   ", "  ABBBB A ", " ABBBCBBBA", " ABBBCBBBA", "ABBBCCBBBBA", "ABBABBBABBA", "ABBBBBBBBBA", " AAAAAAAAA "];
const heroColors: Record<string, string> = { A: "#222640", B: "#7994e6", C: "#f4e0c7", D: "#4edcdc", K: "#f1b972" };
const targetColors: Record<string, string> = { A: "#244550", B: "#45bcb0", C: "#9cedc1" };
type Pop = { t: number; x: number; offset: number; amount: number; critical: boolean };
type Ghost = { t: number; x: number; dir: number };
type Dust = { t: number; x: number; vx: number; vy: number; size: number };
type Dash = { t: number; origin: number; dir: number; nextGhost: number; landed: boolean; params: DashParams };

export function createMotionDemo(canvas: HTMLCanvasElement, mode: "damage" | "dash",
  damage: () => DamageParams, dash: () => DashParams, onIFrames: (active: boolean) => void) {
  const context = canvas.getContext("2d")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let pops: Pop[] = [];
  let ghosts: Ghost[] = [];
  let dust: Dust[] = [];
  let activeDash: Dash | undefined;
  let x = 130;
  let faced = 1;
  let combo = 0;
  let previousHit = -Infinity;
  let frame = 0;

  function sprite(rows: string[], colors: Record<string, string>, x: number, dir: number, tint?: string) {
    for (const [row, pixels] of rows.entries()) {
      for (const [col, key] of [...pixels].entries()) {
        if (!colors[key]) continue;
        context.fillStyle = tint ?? colors[key];
        context.fillRect(Math.round(x + (col - pixels.length / 2) * 5 * dir), FLOOR - (rows.length - row) * 5, 5, 5);
      }
    }
  }

  function stage() {
    context.fillStyle = "#121625";
    context.fillRect(0, 0, W, H);
    context.fillStyle = "#1d243a";
    for (let i = 0; i < 16; i++) {
      const height = 24 + (i * 53 % 75);
      context.fillRect(i * 34, FLOOR - height, 25, height);
    }
    context.fillStyle = "#292f49";
    context.fillRect(0, FLOOR, W, H - FLOOR);
    context.fillStyle = "#555f83";
    context.fillRect(0, FLOOR, W, 2);
    context.strokeStyle = "#3b4566";
    context.beginPath();
    for (let i = -120; i <= W + 120; i += 44) {
      context.moveTo(i, FLOOR);
      context.lineTo(W / 2 + (i - W / 2) * 1.7, H);
    }
    for (const y of [217, 234, 259]) {
      context.moveTo(0, y);
      context.lineTo(W, y);
    }
    context.stroke();
  }

  function emitDust(count: number, origin: number, direction: number, now: number) {
    for (let i = 0; i < count; i++) {
      dust.push({ t: now, x: origin, vx: -direction * (24 + Math.random() * 78), vy: -25 - Math.random() * 62, size: 2 + i % 4 });
    }
  }

  function draw(now: number) {
    frame = 0;
    stage();
    if (mode === "damage") {
      const p = damage();
      const stunned = !reduced.matches && now - previousHit < 70;
      sprite(target, targetColors, 289, 1, stunned ? "#efffff" : undefined);
      sprite(runner, heroColors, 175, 1);
      pops = pops.filter(pop => now - pop.t < p.fade);
      for (const pop of pops) {
        const age = now - pop.t;
        const pose = damagePose(p, age, pop.offset, pop.critical);
        context.globalAlpha = pose.alpha;
        context.font = `bold ${Math.round((pop.critical ? 29 : 20) * (reduced.matches ? 1 : pose.scale))}px monospace`;
        context.textAlign = "center";
        context.strokeStyle = "#111329";
        context.lineWidth = 4;
        context.fillStyle = pop.critical ? p.critColor : "#f5f5ff";
        const posX = pop.x + (reduced.matches ? pop.offset : pose.x);
        const posY = Math.max(30, 151 + (reduced.matches ? 0 : pose.y));
        context.strokeText(String(pop.amount), posX, posY);
        context.fillText(String(pop.amount), posX, posY);
      }
    } else {
      const p = activeDash?.params ?? dash();
      let alpha = 1;
      if (activeDash) {
        const elapsed = now - activeDash.t;
        const position = (age: number) => activeDash!.origin + activeDash!.dir * dashOffset(p, age);
        x = position(elapsed);
        const limit = Math.min(elapsed, p.duration);
        while (activeDash.nextGhost < limit) {
          const age = activeDash.nextGhost;
          if (p.ghosts && !reduced.matches) ghosts.push({ x: position(age), t: activeDash.t + age, dir: activeDash.dir });
          activeDash.nextGhost += p.interval;
        }
        ghosts = p.ghosts > 0 ? ghosts.slice(-p.ghosts) : [];
        if (!activeDash.landed && elapsed >= p.duration) {
          activeDash.landed = true;
          if (!reduced.matches) emitDust(p.dustEnd, x, -activeDash.dir, now);
        }
        const state = invincibility(p, elapsed);
        alpha = reduced.matches ? 1 : state.alpha;
        onIFrames(state.active);
        if (activeDash.landed && !state.active) activeDash = undefined;
      }
      ghosts = ghosts.filter(ghost => now - ghost.t < p.ghostFade);
      for (const ghost of ghosts) {
        context.globalAlpha = .48 * (1 - (now - ghost.t) / p.ghostFade);
        sprite(runner, heroColors, ghost.x, ghost.dir, p.ghostColor);
      }
      dust = dust.filter(particle => now - particle.t < 290);
      for (const particle of dust) {
        const age = (now - particle.t) / 1000;
        context.globalAlpha = 1 - age / .29;
        context.fillStyle = "#d5b5a0";
        context.fillRect(particle.x + particle.vx * age, FLOOR + particle.vy * age + 160 * age * age, particle.size, particle.size);
      }
      context.globalAlpha = alpha;
      sprite(runner, heroColors, x, faced);
    }
    context.globalAlpha = 1;
    if (pops.length || activeDash || ghosts.length || dust.length) schedule();
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  draw(performance.now());
  return {
    trigger(critical = false) {
      const now = performance.now();
      if (mode === "damage") {
        combo = now - previousHit < 420 ? combo + 1 : 0;
        previousHit = now;
        const offset = combo ? Math.sin(combo * 2.4) * damage().spread / 2 : 0;
        pops.push({ t: now, x: 289, offset, amount: 24 + combo * 3 + (critical ? 52 : 0), critical });
        pops = pops.slice(-24);
      } else {
        if (activeDash) return;
        const p = { ...dash() };
        if (x + faced * p.distance < 28 || x + faced * p.distance > W - 28) faced *= -1;
        if (x + faced * p.distance < 28 || x + faced * p.distance > W - 28) x = faced === 1 ? 50 : W - 50;
        ghosts = [];
        dust = [];
        activeDash = { t: now, origin: x, dir: faced, nextGhost: 0, landed: false, params: p };
        if (!reduced.matches) emitDust(p.dustStart, x, faced, now);
      }
      schedule();
    },
    face(direction: number) {
      if (activeDash || mode !== "dash") return;
      faced = direction;
      schedule();
    },
    reset() {
      pops = [];
      ghosts = [];
      dust = [];
      x = 130;
      faced = 1;
      activeDash = undefined;
      combo = 0;
      previousHit = -Infinity;
      onIFrames(false);
      schedule();
    },
  };
}
