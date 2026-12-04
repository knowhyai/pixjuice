export const RESOLUTIONS = [48, 64, 96] as const;
export const FRAME_COUNTS = [8, 12, 16, 24] as const;
export const FRAME_RATES = [12, 15, 20, 24] as const;

export const PALETTES = {
  fire: ["#fff1aa", "#ff841f", "#cb364e"],
  arcane: ["#fff0fe", "#dc8fff", "#7846e0"],
  cyan: ["#d9fffc", "#43dfec", "#2878d5"],
  venom: ["#f4ffae", "#a8df45", "#41845d"],
  gold: ["#ffffd9", "#ffd456", "#bd6b32"],
  frost: ["#f5fbff", "#a6dcfa", "#697fce"],
} as const;

export const TEMPLATES = {
  "dash-dust": { palette: "frost", count: 38, speed: 105, gravity: -15, size: 3 },
  "loot-beam": { palette: "gold", count: 34, speed: 90, gravity: -10, size: 2 },
  "coin-burst": { palette: "gold", count: 23, speed: 100, gravity: 45, size: 3 },
  "summon-circle": { palette: "arcane", count: 39, speed: 100, gravity: -20, size: 2 },
  "shield-pulse": { palette: "cyan", count: 29, speed: 90, gravity: 5, size: 2 },
  "poison-cloud": { palette: "venom", count: 40, speed: 80, gravity: -10, size: 4 },
  "ember-fire": { palette: "fire", count: 50, speed: 95, gravity: -25, size: 3 },
  "hit-ring": { palette: "fire", count: 36, speed: 110, gravity: 12, size: 2 },
} as const satisfies Record<string, { palette: keyof typeof PALETTES; count: number; speed: number; gravity: number; size: number }>;

export type Template = keyof typeof TEMPLATES;
export type Colors = readonly [string, string, string];

export interface Settings {
  template: Template;
  resolution: (typeof RESOLUTIONS)[number];
  frames: (typeof FRAME_COUNTS)[number];
  fps: (typeof FRAME_RATES)[number];
  count: number;
  speed: number;
  gravity: number;
  size: number;
  colors: Colors;
  seed: string;
  loop: boolean;
  light: boolean;
}

export const SLIDERS = {
  count: { min: 8, max: 80 },
  speed: { min: 25, max: 175 },
  gravity: { min: -100, max: 100 },
  size: { min: 1, max: 4 },
} as const;
type Slider = keyof typeof SLIDERS;

export function defaults(template: Template = "dash-dust"): Settings {
  const { count, speed, gravity, size, palette } = TEMPLATES[template];
  return {
    template, count, speed, gravity, size, colors: PALETTES[palette],
    resolution: 64, frames: 16, fps: 15, seed: "1217", loop: true, light: false,
  };
}

function option<T extends number>(query: URLSearchParams, key: string, options: readonly T[], fallback: T): T {
  return options.find(value => value === Number(query.get(key))) ?? fallback;
}

function slider(query: URLSearchParams, key: Slider, fallback: number): number {
  const raw = query.get(key);
  const value = raw?.trim() ? Number(raw) : NaN;
  const { min, max } = SLIDERS[key];
  return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
}

export const SEED_LIMIT = 64;
export function readSettings(query: URLSearchParams): Settings {
  const requested = query.get("template") ?? "";
  const settings = defaults(Object.hasOwn(TEMPLATES, requested) ? requested as Template : undefined);
  const colors = settings.colors.map((color, i) => {
    const value = query.get(["core", "mid", "edge"][i]);
    return value && /^[\da-f]{6}$/i.test(value) ? "#" + value.toLowerCase() : color;
  }) as unknown as Colors;
  return {
    ...settings, colors,
    resolution: option(query, "resolution", RESOLUTIONS, settings.resolution),
    frames: option(query, "frames", FRAME_COUNTS, settings.frames),
    fps: option(query, "fps", FRAME_RATES, settings.fps),
    count: slider(query, "count", settings.count),
    speed: slider(query, "speed", settings.speed),
    gravity: slider(query, "gravity", settings.gravity),
    size: slider(query, "size", settings.size),
    seed: Array.from(query.get("seed") ?? settings.seed).slice(0, SEED_LIMIT).join(""),
    loop: query.get("loop") !== "0",
    light: query.get("bg") === "light",
  };
}

export function writeSettings(settings: Settings, query = new URLSearchParams()): URLSearchParams {
  const { template, resolution, frames, fps, count, speed, gravity, size, seed, loop, light, colors } = settings;
  const [core, mid, edge] = colors.map(color => color.slice(1));
  const entries = { template, resolution, frames, fps, count, speed, gravity, size, core, mid, edge, seed, loop: Number(loop), bg: light ? "light" : "dark" };
  for (const [key, value] of Object.entries(entries)) query.set(key, String(value));
  return query;
}
