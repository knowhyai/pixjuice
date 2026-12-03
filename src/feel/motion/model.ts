export const damageSliders = [
  ["gravity", 0, 1000, 10], ["punch", 0, 150, 5], ["jitter", 0, 24, 1],
  ["spread", 0, 144, 4], ["fade", 200, 1600, 25],
] as const;
export const dashSliders = [
  ["distance", 32, 280, 4], ["duration", 100, 900, 10], ["curve", 1, 5, .1],
  ["interval", 15, 150, 5], ["ghosts", 0, 16, 1], ["ghostFade", 100, 900, 10],
  ["invincible", 0, 1200, 10], ["blink", 0, 12, .5], ["dustStart", 0, 24, 1], ["dustEnd", 0, 24, 1],
] as const;

export const damagePresets = {
  light: { gravity: 250, punch: 20, jitter: 2, spread: 40, fade: 575, critColor: "#ffe09c" },
  default: { gravity: 400, punch: 60, jitter: 7, spread: 72, fade: 850, critColor: "#ffd06b" },
  heavy: { gravity: 650, punch: 120, jitter: 16, spread: 112, fade: 1150, critColor: "#ff798b" },
};
export const dashPresets = {
  light: { distance: 100, duration: 260, curve: 1.5, interval: 55, ghosts: 4, ghostFade: 190, ghostColor: "#a9d6ff", invincible: 220, blink: 3, dustStart: 3, dustEnd: 5 },
  default: { distance: 172, duration: 340, curve: 2.5, interval: 45, ghosts: 7, ghostFade: 340, ghostColor: "#68e2e4", invincible: 450, blink: 6, dustStart: 8, dustEnd: 11 },
  heavy: { distance: 248, duration: 430, curve: 4, interval: 30, ghosts: 13, ghostFade: 580, ghostColor: "#b294ff", invincible: 670, blink: 9, dustStart: 18, dustEnd: 22 },
};

export type DamageParams = typeof damagePresets.default;
export type DashParams = typeof dashPresets.default;
export type Engine = "godot" | "unity" | "phaser";

export function damagePose(p: DamageParams, ageMs: number, offset: number, critical: boolean) {
  const age = ageMs / 1000;
  const progress = Math.min(1, ageMs / p.fade);
  const decay = 1 - progress;
  return {
    x: offset * (.45 + progress * .55) + (critical ? Math.sin(age * 95) * p.jitter * decay : 0),
    y: -135 * age + p.gravity * age * age / 2,
    scale: 1 + p.punch / 100 * Math.exp(-age * 12),
    alpha: Math.min(1, decay * 2.5),
  };
}

export function dashOffset(p: DashParams, elapsed: number) {
  const progress = Math.min(1, Math.max(0, elapsed / p.duration));
  return p.distance * (1 - Math.pow(1 - progress, p.curve));
}

export function invincibility(p: DashParams, elapsed: number) {
  const active = elapsed < p.invincible;
  return { active, alpha: active && p.blink > 0 && Math.floor(elapsed / 1000 * p.blink * 2) % 2 === 1 ? .35 : 1 };
}
