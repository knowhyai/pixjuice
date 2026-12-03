// Shareable recipe for the /game-feel/ sandbox. The whole tune — six layer
// switches and nine numbers — packs into one short `?recipe=` token, so a
// dialed-in hit can be bookmarked or sent to a teammate and the page opens on
// exactly those sliders. Pure data in/out: the page owns replaceState and the
// copy button.
//
// Token grammar:
//   <preset-id>                 shorthand when the tune equals a named preset (subtle / crisp / heavy)
//   1-<flags>-<n1>-…-<n10>      v1: base36 bit mask of the switches, then every
//                               slider in a fixed order at its own step precision,
//                               plus the flash color as its index. "-" separates
//                               fields — the numbers are plain non-negative
//                               decimals, so it can never collide.
// Parsing is defensive by contract: anything malformed, non-numeric or off the
// slider grid rejects the whole token (null) and the page keeps its defaults.
// Numbers snap back onto the grid, so float noise never survives a round-trip.

import {
  cloneParams,
  DEFAULT_PARAMS,
  FLASH_COLORS,
  getPath,
  matchingPreset,
  PRESETS,
  SANDBOX_FLAG_PATHS,
  SANDBOX_SLIDER_PATHS,
  SANDBOX_SLIDERS,
  setPath,
  type FlashColorId,
  type SandboxParams,
  type SandboxPresetId,
  type SandboxSliderKey,
} from "./sandbox-params";

const dec = (step: number): number => {
  const s = String(step);
  const i = s.indexOf(".");
  return i < 0 ? 0 : s.length - i - 1;
};

/** Format at the slider's step precision; decimal grids trim their trailing zeros. */
function numToStr(v: number, step: number): string {
  const d = dec(step);
  if (d === 0) return String(Math.round(v));
  return v.toFixed(d).replace(/0+$/, "").replace(/\.$/, "") || "0";
}

/** Plain decimal literal only — rejects "", "1e3", "0x10", "-1", "NaN", "Infinity". */
const PLAIN_NUM = /^[0-9]+(\.[0-9]+)?$/;

/** Snap onto the slider grid (min-anchored) and quantize — or null if invalid. */
function snap(raw: string, meta: { min: number; max: number; step: number }): number | null {
  if (!PLAIN_NUM.test(raw)) return null;
  const v = Number(raw);
  if (!Number.isFinite(v) || v < meta.min - 1e-9 || v > meta.max + 1e-9) return null;
  const k = Math.round((v - meta.min) / meta.step);
  return Number((k * meta.step + meta.min).toFixed(dec(meta.step) + 1));
}

const toB36 = (n: number): string => (n === 0 ? "0" : n.toString(36));
const fromB36 = (s: string): number | null => (/^[0-9a-z]+$/.test(s) ? parseInt(s, 36) : null);

const COLOR_META = { min: 0, max: FLASH_COLORS.length - 1, step: 1 };

const flagsToInt = (p: SandboxParams): number => {
  let n = 0;
  SANDBOX_FLAG_PATHS.forEach((path, i) => {
    if (Boolean(getPath(p, path))) n |= 1 << i;
  });
  return n;
};

export function serializeSandbox(p: SandboxParams): string {
  const preset = matchingPreset(p);
  if (preset) return preset;
  const flags = toB36(flagsToInt(p));
  const color = FLASH_COLORS.findIndex((c) => c.id === p.flash.flashColor);
  const nums = SANDBOX_SLIDER_PATHS.map((s) => numToStr(Number(getPath(p, s.path)), SANDBOX_SLIDERS[s.key].step));
  return `1-${flags}-${[...nums.slice(0, 5), color, ...nums.slice(5)].join("-")}`;
}

export interface SandboxState {
  params: SandboxParams;
  /** The named preset this token equals, or null for a custom tune. */
  preset: SandboxPresetId | null;
}

export function parseSandbox(raw: string): SandboxState | null {
  const token = raw.trim();
  if (Object.prototype.hasOwnProperty.call(PRESETS, token)) return { params: cloneParams(PRESETS[token as SandboxPresetId]), preset: token as SandboxPresetId };
  const parts = token.split("-");
  // version + flags + 9 sliders + the flash color index
  if (parts.length !== 2 + SANDBOX_SLIDER_PATHS.length + 1 || parts[0] !== "1") return null;
  const bits = fromB36(parts[1]);
  if (bits === null || bits >= 1 << SANDBOX_FLAG_PATHS.length) return null;
  const params = cloneParams(DEFAULT_PARAMS);
  SANDBOX_FLAG_PATHS.forEach((path, i) => setPath(params, path, Boolean(bits & (1 << i))));
  // field order: five sliders, the color, the remaining four
  const fields: (SandboxSliderKey | "flashColor")[] = [
    ...SANDBOX_SLIDER_PATHS.slice(0, 5).map((s) => s.key),
    "flashColor",
    ...SANDBOX_SLIDER_PATHS.slice(5).map((s) => s.key),
  ];
  for (let i = 0; i < fields.length; i++) {
    const field = fields[i];
    const rawValue = parts[2 + i];
    if (field === "flashColor") {
      const idx = snap(rawValue, COLOR_META);
      if (idx === null) return null;
      params.flash.flashColor = FLASH_COLORS[idx].id as FlashColorId;
      continue;
    }
    const spec = SANDBOX_SLIDER_PATHS.find((s) => s.key === field)!;
    const v = snap(rawValue, SANDBOX_SLIDERS[field]);
    if (v === null) return null;
    setPath(params, spec.path, v);
  }
  return { params, preset: matchingPreset(params) };
}

// ---- URL plumbing ------------------------------------------------------------------------

export const RECIPE_PARAM = "recipe";

/** The `?recipe=` value of a query string, or null when absent or obviously not a token. */
export function readRecipeParam(search: string): string | null {
  const v = new URLSearchParams(search).get(RECIPE_PARAM);
  return v && v.length > 0 && v.length <= 128 && !/[^\w.-]/.test(v) ? v : null;
}

/** The share URL for a token: same page, ?recipe= replaced, other params and the hash kept. */
export function buildRecipeUrl(origin: string, pathname: string, search: string, hash: string, token: string): string {
  const sp = new URLSearchParams(search);
  sp.delete(RECIPE_PARAM);
  if (token) sp.set(RECIPE_PARAM, token);
  const q = sp.toString();
  return `${origin}${pathname}${q ? `?${q}` : ""}${hash}`;
}
