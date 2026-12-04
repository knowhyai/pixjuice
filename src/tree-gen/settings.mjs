import { SPECIES_NAMES } from "@casmo/tree.js/species";
import { defaultGameView, gameViews } from "../lib/assets/game-views.mjs";

export const styles = ["painterly", "stylized", "low-poly", "enchanted", "whimsical", "realistic", "stylized-painterly"];
export const species = [...SPECIES_NAMES, "willow"].sort();
export const seasons = [0.12, 0.38, 0.65, 0.92];
export const sizes = ["256", "512", "64", "128"];
export const backgrounds = ["dark", "checker", "light"];
export const presets = ["oak", "pine", "cherry", "willow", "dead"];

export const defaults = Object.freeze({
  style: "painterly", species: "oak", seed: 42, growth: 0.9, season: 0.62,
  view: defaultGameView.id, mode: "2d", pixel: "256", projection: "orthographic",
  rotation: 0, azimuth: 45, elevation: 24, zoom: 1, bare: false,
});

export function decodeSettings(search) {
  const query = new URLSearchParams(search);
  const choice = (key, choices) => choices.includes(query.get(key)) ? query.get(key) : defaults[key];
  const number = (key, min, max, decimals) => {
    const raw = query.get(key)?.trim();
    const value = Number(raw);
    return raw && Number.isFinite(value)
      ? Number(Math.max(min, Math.min(max, value)).toFixed(decimals))
      : defaults[key];
  };
  return {
    style: choice("style", styles), species: choice("species", species),
    seed: number("seed", 0, 4294967295, 0), growth: number("growth", 0.15, 1, 2),
    season: number("season", 0, 1, 2), view: choice("view", gameViews.map(({ id }) => id)),
    mode: choice("mode", ["2d", "3d"]), pixel: choice("pixel", sizes),
    projection: choice("projection", ["orthographic", "perspective"]),
    rotation: number("rotation", 0, 3, 0), azimuth: number("azimuth", 0, 360, 2),
    elevation: number("elevation", -80, 80, 2), zoom: number("zoom", 0.65, 3, 3),
    bare: query.get("bare") === "1",
  };
}

export function encodeSettings(state) {
  return new URLSearchParams(Object.entries(defaults).map(([key, fallback]) => [
    key, key === "bare" ? Number(Boolean(state[key])) : state[key] ?? fallback,
  ]));
}
