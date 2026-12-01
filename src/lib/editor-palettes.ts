import { parseHexPalette, rgbToHex, type RGB } from "./pixels";

export const PALETTE_PREFIX = "pixjuice-palette:";
export const PALETTE_NAME_LIMIT = 60;
export const PALETTE_MAX_STOPS = 16; // the existing appearance-link limit

export interface PersonalPalette {
  name: string;
  ramp: string[];
}

/** Validate the entire pasted list, so a slug or malformed token cannot silently turn into colors. */
export function parsePastedPalette(value: string): RGB[] {
  const tokens = value.trim().split(/[\s,]+/);
  if (tokens.length < 2 || !tokens.every((s) => /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(s))) return [];
  return parseHexPalette(tokens.join(" "));
}

function luminance([r, g, b]: RGB): number {
  const linear = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function importedRamp(colors: RGB[]): string[] {
  const ranked = colors.map((rgb) => ({ hex: rgbToHex(rgb), light: luminance(rgb) }));
  ranked.sort((a, b) => a.light - b.light);
  const unique = [...new Set(ranked.map(({ hex }) => hex))];
  const count = Math.min(PALETTE_MAX_STOPS, unique.length);
  if (count < 2) return [];
  return Array.from({ length: count }, (_, i) => unique[Math.round(i * (unique.length - 1) / (count - 1))]);
}

function validRamp(ramp: unknown): ramp is string[] {
  return Array.isArray(ramp) && ramp.length >= 2 && ramp.length <= PALETTE_MAX_STOPS &&
    ramp.every((color) => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color));
}

export function readPalettes(storage: Storage): PersonalPalette[] {
  const palettes: PersonalPalette[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(PALETTE_PREFIX)) continue;
    const name = key.slice(PALETTE_PREFIX.length);
    try {
      const ramp: unknown = JSON.parse(storage.getItem(key) ?? "null");
      if (name && name.length <= PALETTE_NAME_LIMIT && validRamp(ramp)) palettes.push({ name, ramp });
    } catch {
      // Ignore a corrupt entry while keeping the rest of the library.
    }
  }
  return palettes.sort((a, b) => a.name.localeCompare(b.name));
}

export function savePalette(storage: Storage, name: string, ramp: string[]): void {
  if (!name.trim() || name.length > PALETTE_NAME_LIMIT || !validRamp(ramp)) throw new Error("Invalid palette");
  storage.setItem(PALETTE_PREFIX + name.trim(), JSON.stringify(ramp));
}

export function deletePalette(storage: Storage, name: string): void {
  storage.removeItem(PALETTE_PREFIX + name);
}
