// The single source of truth for the /game-feel/ sandbox: six juice layers on
// one 2D hit. The canvas demo (sandbox-sim.ts), the sliders, the share link and
// the Godot 4 / Unity / Phaser 3 code all read this shape, so a preset switch
// moves everything at once. Pure data — no DOM, no canvas.
//
// Every number here genuinely drives the demo: hitstopMs is the length of the
// simulation freeze, shakeAmp / shakeDecay / shakeFreq shape the camera offset,
// flashFrames counts real frames of solid silhouette, knockForce / knockDamp are
// the launch impulse and its exponential damping, squashAmount the deformation,
// sparkCount the directional burst.

export type FlashColorId = "white" | "yellow" | "red" | "cyan";

export interface SandboxParams {
  /** 1 — hit stop: the whole simulation freezes at the moment of impact. */
  hitStop: { on: boolean; hitstopMs: number };
  /** 2 — screen shake: smooth decaying offset, measured on the real clock. */
  shake: { on: boolean; shakeAmp: number; shakeDecay: number; shakeFreq: number };
  /** 3 — hit flash: the victim reads as a solid silhouette for N real frames. */
  flash: { on: boolean; flashFrames: number; flashColor: FlashColorId };
  /** 4 — knockback: a launch impulse along the hit direction, damped per second. */
  knockback: { on: boolean; knockForce: number; knockDamp: number };
  /** 5 — squash & stretch: the victim compresses, then springs back with overshoot. */
  squash: { on: boolean; squashAmount: number };
  /** 6 — directional sparks that travel with the force. */
  sparks: { on: boolean; sparkCount: number };
}

export type SandboxPresetId = "subtle" | "crisp" | "heavy";

/** Slider metadata: range, step and the unit shown next to the value. */
export const SANDBOX_SLIDERS = {
  hitstopMs: { min: 0, max: 300, step: 5, unit: "ms" },
  shakeAmp: { min: 0, max: 30, step: 1, unit: "px" },
  shakeDecay: { min: 1, max: 20, step: 0.5, unit: "/s" },
  shakeFreq: { min: 5, max: 80, step: 1, unit: "Hz" },
  flashFrames: { min: 0, max: 12, step: 1, unit: "f" },
  knockForce: { min: 0, max: 600, step: 10, unit: "px/s" },
  knockDamp: { min: 0, max: 30, step: 0.5, unit: "/s" },
  squashAmount: { min: 0, max: 1, step: 0.05, unit: "" },
  sparkCount: { min: 0, max: 80, step: 2, unit: "" },
} as const;

export type SandboxSliderKey = keyof typeof SANDBOX_SLIDERS;

/** Every slider in the model, as a param path — the share token and the tests walk this list. */
export const SANDBOX_SLIDER_PATHS: { path: string; key: SandboxSliderKey }[] = [
  { path: "hitStop.hitstopMs", key: "hitstopMs" },
  { path: "shake.shakeAmp", key: "shakeAmp" },
  { path: "shake.shakeDecay", key: "shakeDecay" },
  { path: "shake.shakeFreq", key: "shakeFreq" },
  { path: "flash.flashFrames", key: "flashFrames" },
  { path: "knockback.knockForce", key: "knockForce" },
  { path: "knockback.knockDamp", key: "knockDamp" },
  { path: "squash.squashAmount", key: "squashAmount" },
  { path: "sparks.sparkCount", key: "sparkCount" },
];

/** The six layer switches, in page order. */
export const SANDBOX_FLAG_PATHS = [
  "hitStop.on",
  "shake.on",
  "flash.on",
  "knockback.on",
  "squash.on",
  "sparks.on",
] as const;

export interface FlashColor {
  id: FlashColorId;
  /** CSS hex, used by the canvas and the Phaser snippet. */
  hex: string;
  /** Normalized RGB for the Godot and Unity snippets. */
  rgb: [number, number, number];
}

/** Order matters: the share token stores the index. */
export const FLASH_COLORS: FlashColor[] = [
  { id: "white", hex: "#ffffff", rgb: [1, 1, 1] },
  { id: "yellow", hex: "#ffe45c", rgb: [1, 0.894, 0.361] },
  { id: "red", hex: "#ff4d6d", rgb: [1, 0.302, 0.427] },
  { id: "cyan", hex: "#4cd7ff", rgb: [0.298, 0.843, 1] },
];

export const flashColorById = (id: FlashColorId): FlashColor => FLASH_COLORS.find((c) => c.id === id) ?? FLASH_COLORS[0];

export const PRESETS: Record<SandboxPresetId, SandboxParams> = {
  /** 轻：短顿帧、几乎不震、1 帧闪白、短击退——连段与普通攻击。 */
  subtle: {
    hitStop: { on: true, hitstopMs: 40 },
    shake: { on: true, shakeAmp: 3, shakeDecay: 14, shakeFreq: 44 },
    flash: { on: true, flashFrames: 1, flashColor: "white" },
    knockback: { on: true, knockForce: 110, knockDamp: 12 },
    squash: { on: true, squashAmount: 0.15 },
    sparks: { on: true, sparkCount: 8 },
  },
  /** 页面默认：清晰、有分量但不吵——大多数动作游戏的“标准手感”。 */
  crisp: {
    hitStop: { on: true, hitstopMs: 70 },
    shake: { on: true, shakeAmp: 6, shakeDecay: 9, shakeFreq: 34 },
    flash: { on: true, flashFrames: 2, flashColor: "white" },
    knockback: { on: true, knockForce: 240, knockDamp: 7 },
    squash: { on: true, squashAmount: 0.3 },
    sparks: { on: true, sparkCount: 18 },
  },
  /** 重：长顿帧、大幅低频震动、黄色闪白、远击退——重武器与终结技。 */
  heavy: {
    hitStop: { on: true, hitstopMs: 160 },
    shake: { on: true, shakeAmp: 14, shakeDecay: 5, shakeFreq: 22 },
    flash: { on: true, flashFrames: 5, flashColor: "yellow" },
    knockback: { on: true, knockForce: 520, knockDamp: 4.5 },
    squash: { on: true, squashAmount: 0.6 },
    sparks: { on: true, sparkCount: 40 },
  },
};

/** Reset returns here. */
export const DEFAULT_PRESET: SandboxPresetId = "crisp";
export const DEFAULT_PARAMS: SandboxParams = structuredClone(PRESETS[DEFAULT_PRESET]);

export const cloneParams = (p: SandboxParams): SandboxParams => structuredClone(p);

export const getPath = (obj: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((v, k) => (v as Record<string, unknown>)?.[k], obj);

export function setPath(obj: unknown, path: string, value: unknown): void {
  const parts = path.split(".");
  let node: unknown = obj;
  for (let i = 0; i < parts.length - 1; i++) node = (node as Record<string, unknown>)[parts[i]];
  (node as Record<string, unknown>)[parts[parts.length - 1]] = value;
}

/** True when v sits on the slider grid, inside its range. */
export function onGrid(v: number, key: SandboxSliderKey): boolean {
  const m = SANDBOX_SLIDERS[key];
  if (!Number.isFinite(v) || v < m.min - 1e-9 || v > m.max + 1e-9) return false;
  const steps = (v - m.min) / m.step;
  return Math.abs(steps - Math.round(steps)) < 1e-6;
}

/** Which named preset equals these params, or null for a custom tune. */
export function matchingPreset(p: SandboxParams): SandboxPresetId | null {
  for (const id of Object.keys(PRESETS) as SandboxPresetId[]) {
    if (JSON.stringify(p) === JSON.stringify(PRESETS[id])) return id;
  }
  return null;
}
