import type { Settings, Template } from "./settings";

const TAU = Math.PI * 2;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

function seedRandom(seed: string) {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

type Tone = 0 | 1 | 2;
type Particle = { a: number; b: number; c: number; d: number };
type Point = readonly [number, number];

class Raster {
  readonly rgba: Uint8ClampedArray<ArrayBuffer>;
  private readonly pixels: Uint32Array;
  private readonly tones: Uint32Array;

  constructor(readonly size: number, colors: Settings["colors"]) {
    this.rgba = new Uint8ClampedArray(size * size * 4);
    this.pixels = new Uint32Array(this.rgba.buffer);
    // Build packed RGBA through a byte view so it also works on big-endian hosts.
    const rgba = new Uint8Array(colors.flatMap(hex => [
      parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 255,
    ]));
    this.tones = new Uint32Array(rgba.buffer);
  }

  dot(x: number, y: number, tone: Tone, size = 1) {
    const left = Math.round(x - (size - 1) / 2);
    const top = Math.round(y - (size - 1) / 2);
    for (let row = Math.max(0, top); row < Math.min(this.size, top + size); row++) {
      for (let col = Math.max(0, left); col < Math.min(this.size, left + size); col++) {
        this.pixels[row * this.size + col] = this.tones[tone];
      }
    }
  }

  line(start: Point, end: Point, tone: Tone, size = 1) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(start[0] - end[0]), Math.abs(start[1] - end[1]))));
    for (let i = 0; i <= steps; i++) {
      this.dot(start[0] + (end[0] - start[0]) * i / steps, start[1] + (end[1] - start[1]) * i / steps, tone, size);
    }
  }

  oval(x: number, y: number, rx: number, ry: number, tone: Tone) {
    for (let dy = -Math.floor(ry); dy <= ry; dy++) {
      const halfWidth = rx * Math.sqrt(1 - (dy / ry) ** 2);
      for (let dx = -Math.floor(halfWidth); dx <= halfWidth; dx++) this.dot(x + dx, y + dy, tone);
    }
  }

  star(x: number, y: number, size: number) {
    this.line([x - size, y], [x + size, y], 1);
    this.line([x, y - size], [x, y + size], 1);
    this.dot(x, y, 0);
  }
}

interface Scene {
  draw: Raster;
  particles: Particle[];
  s: number;
  t: number;
  t2: number;
  speed: number;
  gravity: number;
  size: number;
  x: number;
  y: number;
}

function dashDust({ draw, particles, s, t, t2, speed, gravity, size, x, y }: Scene) {
  const lift = t * (2 - t);
  const ground = y + s * .18;
  for (const { a, b, c, d } of particles) {
    if (t > .57 + d * .48) continue;
    const px = x + s * (.2 + (b - .5) * .22 * (1 + t) - lift * speed * (.12 + a * .43));
    const py = ground - s * (c * .07 + lift * (.02 + b * .21)) + gravity * t2
      + Math.sin(a * TAU + t * 8) * size;
    const radius = Math.max(1, size * (.55 + c * .85) * (1 - t * .52));
    draw.oval(px, py, radius, radius * .65, 2);
    draw.oval(px, py - .6, radius * .74, radius * .42, t < .52 && d > .82 ? 0 : 1);
    if (a > .86 && t < .44) draw.line([px + radius, py], [px + radius + 3 + b * 5, py + 1], 1);
  }
}

function lootBeam({ draw, particles, s, t, speed, gravity, size, x, y }: Scene) {
  const base = y + s * .31;
  const top = base - s * (.57 + .07 * Math.cos(t * TAU));
  const spread = s * .09;
  for (let row = Math.ceil(top); row <= base; row++) {
    const progress = (row - top) / (base - top);
    const half = spread * (.2 + progress * .8);
    const shift = Math.sin(row * .2 + t * TAU) * .8;
    for (let col = -Math.round(half); col <= Math.round(half); col++) {
      const ratio = Math.abs(col) / half;
      if (ratio > .75 && (row + col) % 2) continue;
      draw.dot(x + col + shift, row, ratio < .25 ? 0 : ratio < .65 ? 1 : 2);
    }
  }
  draw.oval(x, base, spread * 1.7, spread * .35, 2);
  draw.oval(x, base - 1, spread, spread * .25, 1);
  for (const { a, b, c, d } of particles) {
    const rise = (t * speed + a) % 1;
    const px = x + s * (b - .5) * (.24 + .43 * rise);
    const py = base - rise * s * (.3 + c * .49) + gravity * rise ** 2;
    if (d > .8 && Math.sin(rise * TAU * 2) > 0) draw.star(px, py, size);
    else draw.dot(px, py, rise < .6 ? 1 : 2);
  }
}

function coinBurst({ draw, particles, s, t, speed, gravity, size, x, y }: Scene) {
  const floor = y + s * .26;
  for (const { a, b, c, d } of particles) {
    const age = Math.max(0, t - a * .16);
    const acceleration = Math.max(s * .12, s * 1.05 + gravity * 5);
    const flight = (.52 + b * .42) * s / acceleration;
    const bounce = age - flight;
    const height = bounce < 0
      ? acceleration * age * (flight - age)
      : Math.max(0, acceleration * bounce * (flight * .42 - bounce));
    if (age > flight + .23 + d * .2) continue;
    const px = x + (c - .5) * s * (.12 + Math.min(age, flight + .13) * speed * .98);
    const py = floor - height - Math.min(age, .08) * s * .13;
    const radius = Math.max(1, size * (.55 + d * .45));
    if (d > .76) {
      for (let row = -Math.floor(radius); row <= radius; row++) {
        const half = Math.floor(radius - Math.abs(row));
        draw.line([px - half, py + row], [px + half, py + row], row < 0 ? 1 : 2);
      }
    } else {
      const width = Math.max(.6, radius * Math.abs(Math.cos(age * TAU * (2 + b * 2) + d)));
      draw.oval(px, py, width, radius, 2);
      draw.oval(px, py - .45, width * .7, radius * .7, 1);
    }
    if (Math.cos(age * TAU * 4 + a * TAU) > .76) draw.star(px, py - 1, Math.max(1, size - 1));
    else draw.dot(px, py - 1, 0);
  }
}

function polygon(draw: Raster, point: (angle: number) => Point, count: number, phase: number, tone: Tone, size = 1) {
  for (let i = 0; i < count; i++) draw.line(point(phase + i * TAU / count), point(phase + (i + 1) * TAU / count), tone, size);
}

function summonCircle({ draw, particles, s, t, speed, gravity, size, x, y }: Scene) {
  const center = y + s * .17;
  const radius = s * (.34 + .015 * Math.sin(t * TAU));
  const turn = t * TAU * speed / 4;
  const point = (angle: number, factor = 1): Point => [
    x + Math.cos(angle) * radius * factor, center + Math.sin(angle) * radius * factor * .48,
  ];
  polygon(draw, point, 42, 0, 1);
  polygon(draw, angle => point(angle, .86), 40, 0, 2);
  polygon(draw, angle => point(angle, .70), 4, turn, 1);
  polygon(draw, angle => point(angle, .70), 4, turn + Math.PI / 4, 2);
  for (let i = 0; i < 12; i++) {
    const angle = turn + i * TAU / 12;
    draw.line(point(angle, .88), point(angle, 1.12), i % 3 === 0 ? 0 : 1);
    if (i % 3 === 0) draw.line(point(angle - .06, 1.11), point(angle + .06, 1.11), 0);
  }
  for (const { a, b, c, d } of particles) {
    const age = (t * .8 * speed + d) % 1;
    const [px, py] = point(a * TAU + turn - age, .26 + c * .7);
    draw.dot(px, py - s * age * (.19 + b * .38) + gravity * age ** 2, age < .2 ? 0 : age < .7 ? 1 : 2, age < .4 && d > .5 ? size : 1);
  }
}

function shieldPulse({ draw, particles, s, t, speed, gravity, size, x, y }: Scene) {
  const radius = s * Math.min(.42, .12 + t * .30 * speed);
  const turn = Math.PI / 6 + t * .25;
  const point = (angle: number, r = radius): Point => [x + Math.cos(angle) * r, y + Math.sin(angle) * r];
  polygon(draw, point, 6, turn, t < .55 ? 1 : 2, t < .28 ? 2 : 1);
  polygon(draw, angle => point(angle, radius * .79), 36, 0, 2);
  for (let i = 0; i < 6; i++) {
    const [px, py] = point(turn + i * TAU / 6);
    if ((t * 12 + i) % 4 < 2) draw.star(px, py, size);
  }
  for (const { a, b, c, d } of particles) {
    const angle = a * TAU + .4 * t * (b - .5);
    const [px, py] = point(angle, radius * (.48 + c * .66));
    if ((t * 2 + d) % 1 < .65) draw.dot(px, py + gravity * t ** 2 * .6, b < .25 ? 0 : 1, b < .25 ? size : 1);
  }
}

function poisonCloud({ draw, particles, s, t, speed, gravity, size, x, y }: Scene) {
  for (const { a, b, c, d } of particles) {
    const wave = t * TAU * speed + a * TAU;
    const px = x + (b - .5) * s * .69 + Math.sin(wave) * s * .05;
    const py = y + s * (.14 + (c - .5) * .25 + Math.cos(wave + b) * .053) + gravity * t ** 2 * .35;
    const radius = Math.max(1, size * (.7 + d * 1.1 + Math.sin(wave) * .24));
    draw.oval(px, py, radius, radius * .66, 2);
    if (c > .31) draw.oval(px - .5, py - 1, radius * .67, radius * .39, 1);
  }
  for (const { a, b, c, d } of particles) {
    if (d < .66) continue;
    const age = (t * speed + a) % 1;
    const px = x + (b - .5) * s * .63 + Math.sin(age * TAU + c) * size;
    const py = y + s * (.12 - age * (.25 + c * .19)) + gravity * age ** 2;
    if (age > .85) draw.star(px, py, Math.max(1, size - 2));
    else if (age < .76) {
      const r = 1 + age * size * .52;
      polygon(draw, angle => [px + Math.cos(angle) * r, py + Math.sin(angle) * r], 12, 0, 1);
      draw.dot(px - .7, py - r, 0);
    }
  }
}

function emberFire({ draw, particles, s, t, speed, gravity, size, x, y }: Scene) {
  const base = y + s * .28;
  for (let row = 0; row < s * .27; row++) {
    const u = row / (s * .27);
    const sway = Math.sin(t * TAU * 2 + u * 5) * u * size;
    const half = s * .16 * (1 - u);
    draw.line([x + sway - half, base - row], [x + sway + half, base - row], 2);
    if (u < .78) draw.line([x + sway - half * .73, base - row], [x + sway + half * .73, base - row], 1);
    if (u < .45) draw.line([x - half * .44, base - row], [x + half * .44, base - row], 0);
  }
  for (const { a, b, c, d } of particles) {
    const age = (a + t * speed * (.72 + b * .38)) % 1;
    const px = x + (d - .5) * s * (.22 + age * .62) + Math.sin(age * 8 + b * TAU) * size;
    const py = base - s * age * (.18 + c * .58) + gravity * age ** 2;
    const tone = age < .24 ? 0 : age < .51 ? 1 : 2;
    draw.dot(px, py, tone, Math.max(1, Math.round(size * (1 - age))));
    if (d > .91 && age > .52) draw.star(px, py, 1);
  }
}

function hitRing({ draw, particles, s, t, speed, gravity, size, x, y }: Scene) {
  const travel = 1 - (1 - t) ** 3;
  const radius = s * Math.min(.43, .035 + travel * speed * .31);
  for (let segment = 0; segment < 48; segment++) {
    if (t > .39 && (segment * 13 % 23) / 23 < (t - .39) * 1.37) continue;
    const point = (i: number): Point => [x + Math.cos(i * TAU / 48) * radius, y + Math.sin(i * TAU / 48) * radius];
    draw.line(point(segment), point(segment + 1), t < .19 ? 0 : t < .43 ? 1 : 2, t < .27 ? size : 1);
  }
  for (const { a, b, c, d } of particles) {
    if (t > .38 + d * .62) continue;
    const angle = Math.floor(a * 4) * TAU / 4 + (b - .5) * .37;
    const r = radius * (.58 + c * .63);
    const px = x + Math.cos(angle) * r, py = y + Math.sin(angle) * r + gravity * t ** 2;
    const tail = (1 - t) * (2 + d * size * 3);
    draw.line([px, py], [px - Math.cos(angle) * tail, py - Math.sin(angle) * tail], t < .54 ? 1 : 2);
    if (d > .6 && t < .55) draw.dot(px, py, 0);
  }
}

const SCENES: Record<Template, (scene: Scene) => void> = {
  "dash-dust": dashDust,
  "loot-beam": lootBeam,
  "coin-burst": coinBurst,
  "summon-circle": summonCircle,
  "shield-pulse": shieldPulse,
  "poison-cloud": poisonCloud,
  "ember-fire": emberFire,
  "hit-ring": hitRing,
};

export function createEffect(settings: Settings) {
  const { seed, template, resolution: s, count, size } = settings;
  const random = seedRandom(seed);
  // Draw order and random parameters remain stable between frames and when adding particles.
  const particles = Array.from({ length: count }, () => ({ a: random(), b: random(), c: random(), d: random() }));
  const speed = settings.speed / 100;
  const gravity = settings.gravity / 100 * s * .23;
  const x = (s - 1) / 2;
  return (frame: number) => {
    const t = clamp01(frame / settings.frames);
    const draw = new Raster(s, settings.colors);
    SCENES[template]({ draw, particles, s, t, t2: t * t, speed, gravity, size, x, y: x });
    return draw.rgba;
  };
}

export function renderSequence(settings: Settings) {
  const render = createEffect(settings);
  return Array.from({ length: settings.frames }, (_, frame) => render(frame));
}
