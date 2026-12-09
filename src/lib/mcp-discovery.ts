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
  const action = direct(brief, COMBAT_ACTIONS) ?? find(brief, [
    ["boss-slam", /boss|ground pound|首领|ボス/], ["parry-block", /parry|block|格挡/],
    ["projectile-hit", /projectile|arrow|bullet|弹丸/], ["magic-burst", /spell|magic|魔法/],
    ["dash-dodge", /dash|dodge|闪避/], ["melee-slash", /melee|sword|slash|近战|斩击/],
  ]);
  const element = direct(brief, HUD_ELEMENTS) ?? find(brief, [
    ["boss-hp-bar", /health bar|boss hp|血条/], ["loot-pickup", /loot|pickup|拾取/],
    ["level-up-banner", /level up|升级/], ["inventory-slot", /inventory|背包/],
    ["damage-numbers", /damage (number|text)|伤害数字/], ["button-press", /button|按钮/],
  ]);
  const category = direct(brief, SPRITE_CATEGORIES) ?? find(brief, [
    ["mounts", /\bmount|骑乘/], ["plants-herbs", /\b(plant|herb)|草药/],
    ["apparel-armor", /\b(armor|armour|apparel)|盔甲/], ["pets", /\bpets?\b|宠物/],
    ["creatures", /\b(creature|monster)|怪物/], ["props", /\b(prop|sprite|chest)|精灵|道具/],
  ]);
  const inferred: Partial<Answers> = {
    perspective: find(brief, [
      ["isometric", /isometric|等距/], ["side-scroller", /side scroll|platformer|横版/],
      ["3d-low-poly", /\b3d\b|low poly/], ["top-down-2d", /top down|俯视/],
    ]),
    engine: find(brief, [
      ["godot", /\bgodot\b/], ["unity", /\bunity\b/], ["phaser", /\bphaser\b/], ["canvas", /\b(canvas|three\.js)\b/],
    ]),
    gap: element ? "hud"
      : /\b(audio|sfx|sound)\b|音效/.test(brief) ? "audio"
      : /\b(hud|ui)\b|界面/.test(brief) ? "hud"
      : action || /\bcombat\b|打击感/.test(brief) ? "combat"
      : category ? "sprites" : undefined,
    density: find(brief, [
      ["dark-fantasy", /\b(?:64|128)\s*(?:px)?\b|dark fantasy|hand painted|暗黑/],
      ["retro", /\b(?:16|32)\s*(?:px)?\b|retro|复古/],
    ]),
  };
  const known = Object.fromEntries(keys.map(key => [key, supplied[key] ?? inferred[key]])) as Partial<Answers>;
  const specific = Boolean(known.engine && known.gap &&
    (action || element || category || (known.perspective && known.density)));
  if (!specific && !keys.every(key => known[key])) {
    const missing = keys.filter(key => !known[key]);
    // Keep discovery short. A partly filled brief may only need one follow-up.
    return {
      stage: "questions",
      answers: Object.fromEntries(keys.filter(key => known[key]).map(key => [key, known[key]])),
      questions: missing.map(key => ({
        id: key,
        question: questionText[key][0],
        options: briefOptions[key].map((id, i) => ({ id, label: questionText[key][1][i] })),
        recommendedDefault: briefDefaults[key],
      })),
    };
  }

  const resolved = Object.fromEntries(keys.map(key => [key, known[key] ?? briefDefaults[key]])) as Answers;
  const { engine, gap, perspective, density } = resolved;
  const view = { "top-down-2d": "topdown-30", isometric: "iso-standard", "side-scroller": "front-ortho", "3d-low-poly": "iso-low-20" }[perspective];
  const combat = { name: "design_combat_hit_feel", arguments: { action: action ?? "melee-slash", engine } };
  const craft = (slug: string) => ({ name: "get_pixel_vfx_craft", arguments: { slug } });
  const plans = {
    combat: [combat, craft("audio-hitstop-sync")],
    sprites: [
      { name: "plan_cohesive_sprite_pack", arguments: { category: category ?? "props", view, size: density === "retro" ? "64" : "128" } },
      craft("pixel-perfect-scaling"),
    ],
    hud: [{ name: "design_ui_hud_juice", arguments: { element: element ?? "damage-numbers", engine } }, craft("pixel-perfect-scaling")],
    audio: [craft("audio-hitstop-sync"), combat],
  };
  return {
    stage: "plan", answers: resolved, assumed: keys.filter(key => !known[key]),
    calls: plans[gap as keyof typeof plans],
  };
}
