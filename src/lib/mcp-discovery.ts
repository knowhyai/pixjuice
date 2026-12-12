import { briefConcepts, soundTerms } from "./mcp-concepts.ts";
import { briefDefaults, briefOptions } from "./mcp-brief-options.mjs";
import { COMBAT_ACTIONS, HUD_ELEMENTS, SPRITE_CATEGORIES } from "./mcp-contract.ts";

type Answers = typeof briefDefaults;
const questionText = {
  perspective: ["Which genre or camera best fits the game?", ["Top-down 2D", "Isometric", "Side-scroller", "3D Low-Poly"]],
  engine: ["Which engine are you shipping in?", ["Godot 4", "Unity", "Phaser", "Web Canvas"]],
  gap: ["What would make the biggest difference?", ["Combat hit-feel & VFX", "Cohesive six-view sprites & props", "UI & HUD feedback", "Audio SFX timing"]],
  density: ["Which art density fits your game?", ["16px–32px crisp retro", "64px–128px dark-fantasy hand-painted pixel"]],
} as const;

const keys = Object.keys(briefDefaults) as Array<keyof Answers>;
const find = (brief: string, options: [string, RegExp][]) => options.find(([, pattern]) => pattern.test(brief))?.[0];
const direct = (brief: string, ids: readonly string[]) => ids.find(id => brief.includes(id.replaceAll("-", " ")));

export function clarifyBrief(explicit: string, supplied: Partial<Answers> = {}) {
  const brief = explicit.trim().toLowerCase().replaceAll(/[-_–]/g, " ");
  const concepts = briefConcepts(soundTerms(brief));
  const audio = ["audio", "sfx", "sound", "sounds", "rain", "campfire", "laser", "dialogue", "chiptune"].some(word => concepts.has(word));
  const object = ["chest", "torch", "barrel", "potion", "shield", "watchtower", "forge", "shrine"].find(word => concepts.has(word));
  const size = brief.match(/(?:^|[^0-9])(16|32|64|128)\s*px/i)?.[1];
  const action = direct(brief, COMBAT_ACTIONS) ?? find(brief, [
    ["boss-slam", /boss|ground pound|首领|ボス/], ["parry-block", /parry|block|格挡/],
    ["projectile-hit", /projectile|arrow|bullet|弹丸/], ["magic-burst", /spell|magic|魔法/],
    ["dash-dodge", /dash|dodge|闪避/], ["melee-slash", /melee|sword|近战/],
  ]) ?? (concepts.has("slash") ? "melee-slash" : undefined);
  const element = direct(brief, HUD_ELEMENTS) ?? find(brief, [
    ["boss-hp-bar", /health bar|hp bar|boss hp|血条|体力バー|체력 바|barra de vida/],
    ["loot-pickup", /loot|pickup|拾取/],
    ["level-up-banner", /level up|xp bar|banner|升级|经验条|レベルアップ/],
    ["inventory-slot", /inventory|slot|背包|インベントリ|인벤토리|ranura/],
    ["damage-numbers", /damage (number|text)|伤害数字/],
    ["button-press", /button|按钮|ボタン|버튼|bot[oó]n/],
  ]);
  const uiKitIntent = Boolean(element) || /9\s*slice|ui\s*kit|ui\s*套件|uiキット|ui\s*키트|kit\s*ui|弹窗|对话框|九宫格|dialog\s*panel|hud\s*bar|health\s*bar|hp\s*bar|血条|体力バー|背包|hotbar/i.test(brief);
  const category = direct(brief, SPRITE_CATEGORIES) ?? find(brief, [
    ["buildings", /building|watchtower|forge|shrine|建筑/], ["mounts", /\bmount|骑乘/], ["plants-herbs", /\b(plant|herb)|草药/],
    ["apparel-armor", /\b(armor|armour|apparel)|盔甲/], ["pets", /\bpets?\b|宠物/],
    ["creatures", /\b(creature|monster)|怪物/], ["props", /\b(prop|sprite|chest)|精灵|道具/],
  ]) ?? (object ? "props" : undefined);
  const inferred: Partial<Answers> = {
    perspective: find(brief, [
      ["isometric", /isometric|等距/], ["side-scroller", /side scroll|platformer|横版/],
      ["3d-low-poly", /\b3d\b|low poly/], ["top-down-2d", /top down|俯视/],
    ]),
    engine: find(brief, [
      ["godot", /\bgodot\b/], ["unity", /\bunity\b/], ["phaser", /\bphaser\b/], ["canvas", /\b(canvas|three\.js)\b/],
    ]),
    gap: audio ? "audio"
      : element || uiKitIntent ? "hud"
      : /\b(hud|ui)\b|界面/.test(brief) ? "hud"
      : action || /\bcombat\b|打击感/.test(brief) ? "combat"
      : category ? "sprites" : undefined,
    density: find(brief, [
      ["dark-fantasy", /dark fantasy|hand painted|暗黑/],
      ["retro", /retro|复古/],
    ]),
  };
  const known = Object.fromEntries(keys.map(key => [key, supplied[key] ?? inferred[key]])) as Partial<Answers>;
  const specific = Boolean(known.engine && known.gap &&
    (audio || action || element || category || (known.perspective && known.density)));
  const questions = !specific && !keys.every(key => known[key]);
  const spriteSize = size ?? (known.density === "retro" ? "32" : "128");
  const guidance = (category || known.gap === "sprites") && (known.density === "retro" || Number(spriteSize) < 64)
    ? { guidance: "No exact native match. Native sprites are Dark Fantasy Hand-Painted Semi-Realistic at 64/128px. Optionally downscale and redraw for retro art." } : {};
  const resolved = { ...briefDefaults, density: "dark-fantasy", ...Object.fromEntries(keys.filter(key => known[key]).map(key => [key, known[key]])) };
  const { engine, gap, perspective } = resolved;
  const view = { "top-down-2d": "topdown-30", isometric: "iso-standard", "side-scroller": "front-ortho", "3d-low-poly": "iso-low-20" }[perspective];
  const sprite = { name: "plan_cohesive_sprite_pack", arguments: {
    category: category ?? "props", view, size: spriteSize, ...(object && { query: object }),
    ...(known.density === "retro" && { style: "retro" }),
  } };
  const slash = { name: "get_vfx_recipe", arguments: { query: "slash", ...(known.engine && { engine }) } };
  const soundQuery = ["rain", "campfire", "laser", "dialogue", "chiptune", "loot", "boss", "chest", "level", "coin", "pickup", "footstep", "slash", "explosion", "hit"].filter(word => concepts.has(word)).join(" ") || brief.slice(0, 100);
  const sound = { name: "search_free_assets", arguments: { type: "sfx", ...(soundQuery && { query: soundQuery }) } };
  const uiQuery = ["hp", "mp", "xp", "boss", "dialog", "panel", "slot", "inventory", "hotbar", "button", "badge", "9-slice", "ui-kit"].filter(word => concepts.has(word)).join(" ") || "ui-kit";
  const uiAssetsCall = { name: "search_free_assets", arguments: { type: "2d", query: uiQuery } };
  const extra = [
    ...(audio && gap !== "audio" ? [sound] : []),
    ...(uiKitIntent && gap !== "hud" ? [uiAssetsCall] : []),
    ...(category && gap !== "sprites" ? [sprite] : []),
    ...(action === "melee-slash" ? [slash] : []),
  ];
  if (questions) {
    const missing = keys.filter(key => !known[key]);
    // Keep discovery short. A partly filled brief may only need one follow-up.
    return {
      stage: "questions", ...guidance,
      calls: [...(known.gap === "sprites" ? [sprite] : []), ...(known.gap === "audio" ? [sound] : []), ...(known.gap === "hud" && uiKitIntent ? [uiAssetsCall] : []), ...extra],
      answers: Object.fromEntries(keys.filter(key => known[key]).map(key => [key, known[key]])),
      questions: missing.map(key => ({
        id: key,
        question: questionText[key][0],
        options: briefOptions[key].map((id, i) => ({ id, label: questionText[key][1][i] })),
        recommendedDefault: briefDefaults[key],
      })),
    };
  }

  const combat = { name: "design_combat_hit_feel", arguments: { action: action ?? "melee-slash", engine } };
  const craft = (slug: string) => ({ name: "get_pixel_vfx_craft", arguments: { slug } });
  const plans = {
    combat: [combat, craft("audio-hitstop-sync")],
    sprites: [sprite, craft("pixel-perfect-scaling")],
    hud: [{ name: "design_ui_hud_juice", arguments: { element: element ?? "damage-numbers", engine } }, ...(uiKitIntent ? [uiAssetsCall] : []), craft("pixel-perfect-scaling")],
    audio: [sound, craft("audio-hitstop-sync")],
  };
  return {
    stage: "plan", answers: resolved, assumed: keys.filter(key => !known[key]),
    ...guidance,
    calls: [...plans[gap as keyof typeof plans], ...extra],
  };
}
