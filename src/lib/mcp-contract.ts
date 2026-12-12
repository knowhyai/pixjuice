import { briefOptions } from "./mcp-brief-options.mjs";
import { gameViews } from "./assets/game-views.mjs";
import { SITE_URL } from "./site-origin.mjs";

export const ENDPOINT = `${SITE_URL}/api/mcp`;
export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;
export const SERVER_INFO = { name: "pixelartvfx", title: "PixelArtVFX", version: "2.3.0" };
export const INSTALL = {
  claude: `claude mcp add --transport http pixelartvfx ${ENDPOINT}`,
  codex: `codex mcp add pixelartvfx --url ${ENDPOINT}`,
};

const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const text = (description: string) => ({ type: "string", maxLength: 160, description });
const choice = (...values: string[]) => ({ type: "string", enum: values });
const limit = (maximum: number) => ({ type: "integer", minimum: 1, maximum, description: "Maximum number of results." });
export const ENGINES = ["godot", "unity", "phaser", "canvas"] as const;
export type Engine = typeof ENGINES[number];
const VFX_TARGETS = [...ENGINES, "css", "shader"] as const;
export type VfxTarget = typeof VFX_TARGETS[number];

type Field = {
  type: string; description?: string; enum?: string[]; minimum?: number; maximum?: number; maxLength?: number;
  properties?: Record<string, Field>; additionalProperties?: false;
};
const answers = Object.fromEntries(Object.entries(briefOptions).map(([key, values]) => [key, choice(...values)]));

export const COMBAT_ACTIONS = ["melee-slash", "projectile-hit", "boss-slam", "parry-block", "magic-burst", "dash-dodge"] as const;
export const HUD_ELEMENTS = ["boss-hp-bar", "damage-numbers", "loot-pickup", "level-up-banner", "inventory-slot", "button-press"] as const;
export const SPRITE_CATEGORIES = ["props", "buildings", "mounts", "plants-herbs", "apparel-armor", "pets", "creatures"] as const;
export const CRAFTS = ["palette-ramp-hue-shift", "pixel-perfect-scaling", "additive-glow-discipline", "sprite-outline-contrast",
  "looping-frame-cadence", "audio-hitstop-sync"] as const;
function tool(name: string, description: string, properties: Record<string, Field>, required: string[] = []) {
  return { name, description, annotations, inputSchema: { type: "object", properties, required, additionalProperties: false } };
}

export const TOOLS = [
  tool("search_free_assets", "Find published CC0 sprites, GLBs, inventory icons, and SFX. Supports English and Chinese keywords.", {
    query: text("Asset or event, e.g. 宝箱, stone footstep, sword hit."),
    type: choice("2d", "3d", "sfx", "icon", "all"),
    view: choice("front-ortho", "low-angle", "topdown-30", "iso-standard", "iso-low-20", "iso-high-60"),
    limit: limit(8),
  }),
  tool("get_vfx_recipe", "Find pixel effects, generator presets, or recolor palettes with export settings and engine usage.", {
    query: text("Effect ID, title, tag, generator preset, or palette name."),
    kind: choice("effect", "generator", "palette", "all"),
    engine: choice(...VFX_TARGETS),
    limit: limit(5),
  }),
  tool("get_game_feel_recipe", "Get a Game Feel hit preset, its numeric parameters, and a copyable engine example.", {
    query: text("Hit-feel keyword or preset name, e.g. heavy, 打击感, or hitstop."),
    preset: choice("subtle", "crisp", "heavy"),
    engine: choice(...ENGINES),
  }),
  tool("search_templates_and_guides", "Find playable templates, engine guides, game-feel labs, and browser tools.", {
    query: text("Topic, template, or engine, e.g. save system, Godot, or tree."),
    type: choice("template", "guide", "tool", "all"),
    limit: limit(8),
  }),
  tool("compose_juice_pack", "Combine a matching CC0 sound or prop, a pixel VFX recipe, and Game Feel code for an in-game event.", {
    genre: text("Game genre, e.g. action roguelike."),
    event: text("In-game event, e.g. melee sword hit."),
    engine: choice(...ENGINES),
  }, ["genre", "event", "engine"]),
  tool("clarify_game_juice_brief", "Start with four multiple-choice questions for vague requests. Pass all answers or a specific brief to get ready-to-call specialist arguments.", {
    brief: { ...text("Describe the game, engine, camera, polish gap and pixel scale."), maxLength: 600 },
    answers: { type: "object", properties: answers, additionalProperties: false },
  }),
  tool("design_combat_hit_feel", "Get a contact-frame combat timeline, particle burst, knockback curve, SFX envelope and engine snippet.", {
    action: choice(...COMBAT_ACTIONS),
    engine: choice(...ENGINES),
  }, ["action"]),
  tool("design_ui_hud_juice", "Get timed keyframes, easing, pixel snapping and reduced-motion settings for a pixel-game HUD element.", {
    element: choice(...HUD_ELEMENTS),
    engine: choice(...ENGINES),
  }, ["element"]),
  tool("plan_cohesive_sprite_pack", "Plan a dark-fantasy sprite kit with six camera specs, 64/128 px outputs and matching published CC0 assets.", {
    category: choice(...SPRITE_CATEGORIES),
    view: choice(...gameViews.map(view => view.id)),
    size: choice("16", "32", "64", "128"),
    style: choice("retro", "dark-fantasy"),
    query: text("Optional asset name or theme for catalog matches."),
    limit: limit(8),
  }, ["category"]),
  tool("get_pixel_vfx_craft", "Get pixel-art production rules with numeric settings, code and checks for one craft technique.", {
    slug: choice(...CRAFTS),
  }, ["slug"]),
];

export const PROMPTS = [
  { name: "melee_impact", title: "Melee impact", description: "Add melee hitstop, a sword slash, and a CC0 impact sound.", event: "melee sword hit" },
  { name: "loot_pickup", title: "Loot pickup", description: "Pair a coin burst with a CC0 pickup sound.", event: "coin pickup" },
  { name: "explosion_impact", title: "Explosion", description: "Pair a pixel explosion with screen shake and a CC0 explosion sound.", event: "big explosion" },
  { name: "socratic_game_juice_kickoff", title: "Socratic game juice kickoff", description: "Clarify the game, target engine, gap, and art density." },
  { name: "polish_boss_combat", title: "Polish boss combat", description: "Coordinate a boss impact, health bar, and hit sound." },
];
