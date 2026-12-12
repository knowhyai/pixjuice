import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { TOOLS } from "../src/lib/mcp-contract.ts";
import { callTool } from "../src/lib/mcp-tools.ts";
import { mcpGuideCopy } from "../src/lib/mcp-copy.mjs";
import baseline from "./fixtures/mcp-v1-baseline.json";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const indexes = async key => JSON.parse(await readFile(`dist/api/mcp-${key}.json`, "utf8"));

test.each(Object.entries({ ...baseline.source, ...baseline.build }))(
  "%s is byte-identical to PR #22",
  async (file, expected) => {
    expect(hash(await readFile(file))).toBe(expected);
  },
);

test("the original tool descriptions, input schemas and annotations are unchanged", () => {
  expect(hash(JSON.stringify(TOOLS.slice(0, 5)))).toBe(baseline.toolsSha256);
});

test.each(Object.entries(baseline.outputs))("v1 tool %s preserves its original payload", async (name, { args, sha256 }) => {
  expect(hash(JSON.stringify(await callTool(name, args, indexes)))).toBe(sha256);
});

test.each(Object.entries(mcpGuideCopy))("%s renders the guide and all ten tools in static HTML", async (lang, copy) => {
  const prefix = lang === "en" ? "" : lang + "/";
  const html = await readFile(`dist/${prefix}mcp/index.html`, "utf8");
  expect(html).toContain(copy.title);
  for (const tool of TOOLS) expect(html).toContain(`data-tool="${tool.name}"`);
  expect(html.match(/data-tool="/g)).toHaveLength(10);
});

test("Pages routes exactly four Functions and keeps MCP indexes static", async () => {
  const built = await readFile("dist/_routes.json", "utf8");
  expect(built).toBe(await readFile("public/_routes.json", "utf8"));
  const routes = JSON.parse(built);
  expect(routes).toEqual({
    version: 1, exclude: [],
    include: ["/api/mcp", "/api/waffo/checkout", "/api/waffo/webhook", "/api/waffo/download"],
  });
  for (const key of ["assets", "feel", "pages", "vfx"]) {
    expect(routes.include).not.toContain(`/api/mcp-${key}.json`);
    expect(await indexes(key)).toBeTruthy();
  }
});

test("sprite supply is counted before search and empty categories are blueprints", async () => {
  const plan = args => callTool("plan_cohesive_sprite_pack", args, indexes);
  const buildings = await plan({ category: "buildings", query: "stone-watchtower", limit: 1 });
  expect(buildings.matches[0].id).toBe("stone-watchtower");
  expect(buildings.publishedCounts).toEqual({
    props: 8, buildings: 4, "apparel-armor": 1, mounts: 0, "plants-herbs": 0, pets: 0, creatures: 0,
  });
  for (const category of ["pets", "creatures", "plants-herbs", "mounts"]) {
    expect(await plan({ category })).toMatchObject({ availability: "planning blueprint only", matches: [] });
  }
});

test("bilingual discovery preserves simultaneous intents and native sizes", async () => {
  const run = (name, args) => callTool(name, args, indexes);
  const discover = (brief, answers = {}) => run("clarify_game_juice_brief", { brief, answers });
  const brief = "做一款暗黑奇幻 2.5D 等距 RPG 的宝箱和砍击特效";
  const partial = await discover(brief);
  expect(partial.questions.map(q => q.id)).toEqual(["engine"]);
  for (const plan of [partial, await discover(brief, { engine: "godot" })]) {
    expect(plan.answers).toMatchObject({ perspective: "isometric", density: "dark-fantasy" });
    expect(plan.calls).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "plan_cohesive_sprite_pack", arguments: expect.objectContaining({ query: "chest", view: "iso-standard" }) }),
      expect.objectContaining({ name: "get_vfx_recipe", arguments: expect.objectContaining({ query: "slash" }) }),
    ]));
    for (const call of plan.calls) await run(call.name, call.arguments);
  }
  for (const event of ["砍击", "劈砍", "斩击"]) {
    const recipes = await run("get_vfx_recipe", { query: event });
    expect(recipes.results[0].id).toMatch(/slash/);
    expect((await run("compose_juice_pack", { genre: "暗黑奇幻", event, engine: "godot" })).vfx.id).toMatch(/slash/);
  }
  const audio = await discover("Godot isometric 64px coin pickup sound");
  expect(audio.calls.some(c => c.name === "design_ui_hud_juice")).toBe(false);
  const first = audio.calls[0];
  expect(first).toEqual({ name: "search_free_assets", arguments: { type: "sfx", query: "coin pickup" } });
  expect((await run(first.name, first.arguments)).results[0].downloads.sfx).toBeTruthy();
  for (const size of ["64", "128", "16", "32"]) {
    const retro = +size < 64;
    const plan = await discover(`Godot ${size}px ${retro ? "retro side-scroller" : "isometric"} chest`);
    const call = plan.calls[0];
    expect(call.arguments.size).toBe(size);
    const result = await run(call.name, call.arguments);
    expect(result.nativeMatch).toBe(!retro);
    if (retro) {
      expect(plan.guidance).toContain("64/128px");
      expect(result.matches).toEqual([]);
      expect(result.optionalSources[0].sizePx).toBe(64);
      expect(result.downscale).toContain(size);
    }
  }
});

test.each(Object.entries(baseline.recovery))("%s preserves the checkout recovery snapshot", async (file, expected) => {
  expect(hash(await readFile(file))).toBe(expected);
});

test.each([
  ["", "Paid Pack Checkout", "two-hour cookie"], ["zh/", "付费套装结账", "两小时"],
  ["ja/", "有料パック", "2時間"], ["ko/", "유료 팩", "2시간"], ["es/", "Pago de paquetes", "dos horas"],
])("%s privacy discloses checkout separately from ads", async (prefix, heading, lifetime) => {
  const html = await readFile(`dist/${prefix}privacy/index.html`, "utf8");
  for (const text of [heading, lifetime, "Waffo", "Cloudflare D1", "mailto:support@pixelartvfx.com", "AdSense", "noads=1"]) {
    expect(html).toContain(text);
  }
});

test("v2.1 finds all 120 CC0 clips by ID and routes multilingual cues", async () => {
  const assets = await indexes("assets");
  const clips = assets.filter(row => row.downloads.sfx?.includes("/sfx-library/") && row.license === "CC0-1.0");
  expect(clips).toHaveLength(120);
  const run = (name, args) => callTool(name, args, async key => key === "assets" ? assets : indexes(key));
  const search = async query => (await run("search_free_assets", { type: "sfx", query })).results;
  for (const clip of clips) expect((await search(clip.id))[0].id).toBe(clip.id);
  for (const [query, category] of Object.entries({
    "8-bit": "retro-8bit", 复古: "retro-8bit", boss: "boss-monsters", 激光: "scifi-laser",
    宝箱: "loot-progression", 升级: "loot-progression", 对话: "dialogue-voices", 下雨: "ambience-weather",
    篝火: "ambience-weather", 焚き火: "ambience-weather", 레이저: "scifi-laser", diálogo: "dialogue-voices",
  })) {
    expect((await search(query)).map(row => row.category)).toContain(category);
  }
  expect((await run("design_combat_hit_feel", { action: "boss-slam", engine: "godot" })).suggestedSfx[0].id).toBe("heavy-stomp");
  expect((await run("design_ui_hud_juice", { element: "loot-pickup", engine: "unity" })).suggestedSfx[0].id).toBe("legendary-drop");
  expect((await run("clarify_game_juice_brief", { brief: "Godot 篝火音效" })).suggestedSfx[0].id).toBe("campfire-crackle");
  expect((await run("compose_juice_pack", { genre: "RPG", event: "下雨", engine: "phaser" })).assets[0].id).toBe("rain-patter");
});

test("v2.2 indexes all 36 CC0 Pixel UI Kit sprites with 9-Slice margins and multilingual routing", async () => {
  const assets = await indexes("assets");
  const uiItems = assets.filter(row => row.style === "dark-fantasy-pixel" && row.nineSlice);
  expect(uiItems).toHaveLength(36);
  const run = (name, args) => callTool(name, args, async key => key === "assets" ? assets : indexes(key));
  const searchUi = async query => (await run("search_free_assets", { type: "2d", query, limit: 6 })).results;

  for (const item of uiItems) {
    const top = (await searchUi(item.id))[0];
    expect(top.id).toBe(item.id);
    expect(top.nineSlice).toEqual(item.nineSlice);
    expect(top.license).toBe("CC0-1.0");
  }

  for (const [query, expectedCat] of Object.entries({
    "health bar": "ui-bars",
    "hp bar": "ui-bars",
    "9-slice": "ui-panels",
    "inventory slot": "ui-slots",
    "血条": "ui-bars",
    "背包": "ui-slots",
    "弹窗": "ui-panels",
    "UI 套件": "ui-panels",
    "体力バー": "ui-bars",
    "체력 바": "ui-bars",
    "barra de vida": "ui-bars",
  })) {
    const results = await searchUi(query);
    expect(results.length).toBeGreaterThan(0);
    expect(results.map(row => row.category)).toContain(expectedCat);
  }

  const bossHud = await run("design_ui_hud_juice", { element: "boss-hp-bar", engine: "godot" });
  expect(bossHud.suggestedUiAssets[0].id).toBe("ui-boss-hp-bar");
  expect(bossHud.suggestedUiAssets[0].nineSlice).toEqual({ left: 18, right: 18, top: 8, bottom: 8 });

  const slotHud = await run("design_ui_hud_juice", { element: "inventory-slot", engine: "unity" });
  expect(slotHud.suggestedUiAssets.map(row => row.id)).toContain("ui-slot-selected");

  const brief = await run("clarify_game_juice_brief", { brief: "Godot 暗黑奇幻 RPG 血条与 9-slice 弹窗 UI 套件" });
  expect(brief.stage).toBe("plan");
  expect(brief.calls.some(call => call.name === "design_ui_hud_juice")).toBe(true);
  expect(brief.calls.some(call => call.name === "search_free_assets" && call.arguments.type === "2d")).toBe(true);
  expect(brief.suggestedUiAssets.length).toBeGreaterThan(0);

  const pack = await run("compose_juice_pack", { genre: "dark-fantasy RPG", event: "血条", engine: "godot" });
  expect(pack.assets.some(row => row.id.startsWith("ui-"))).toBe(true);
});

test("v2.3 indexes all 30 realistic dark-fantasy SFX under Apache-2.0 with multilingual routing", async () => {
  const assets = await indexes("assets");
  const realistic = assets.filter(row => row.origin === "realistic" && row.downloads.sfx?.includes("/sfx-library/realistic/"));
  expect(realistic).toHaveLength(30);
  expect(assets.filter(row => row.downloads.sfx?.includes("/sfx-library/"))).toHaveLength(150);

  const run = (name, args) => callTool(name, args, async key => key === "assets" ? assets : indexes(key));
  const searchSfx = async query => (await run("search_free_assets", { type: "sfx", query, limit: 6 })).results;

  for (const clip of realistic) {
    const top = (await searchSfx(clip.id))[0];
    expect(top.id).toBe(clip.id);
    expect(top.license).toBe("Apache-2.0");
    expect(top.origin).toBe("realistic");
    expect(top.licenseUrl).toContain("/licenses/MOSS-SoundEffect-v2.0-Apache-2.0.txt");
    expect(top.bundleUrl).toContain("pixelartvfx-realistic-sfx-batch1-apache2.zip");
  }

  for (const [query, expectedId] of Object.entries({
    "dragon roar": "dragon-roar-deep",
    "巨龙吼叫": "dragon-roar-deep",
    "sword clash": "steel-sword-clash-heavy",
    "armor clank": "iron-armor-clank",
    "stone door": "heavy-stone-door-slide",
    "potion break": "glass-potion-break",
    "footstep gravel": "footstep-gravel-crunch",
    "tavern hearth": "tavern-hearth-ambience",
    "石门": "heavy-stone-door-slide",
    "铁甲": "iron-armor-clank",
    "药水瓶": "glass-potion-break",
    "冰晶": "ice-crystal-shatter",
  })) {
    const results = await searchSfx(query);
    expect(results.map(row => row.id), query).toContain(expectedId);
    const match = results.find(row => row.id === expectedId);
    expect(match.license).toBe("Apache-2.0");
    expect(match.origin).toBe("realistic");
  }

  const campfireResults = await searchSfx("campfire");
  expect(campfireResults.map(row => row.id)).toContain("campfire-crackle");
  expect(campfireResults.map(row => row.id)).toContain("tavern-hearth-ambience");

  const footstepResults = await searchSfx("footstep");
  expect(footstepResults.some(row => row.license === "CC0-1.0")).toBe(true);
  expect(footstepResults.some(row => row.license === "Apache-2.0")).toBe(true);

  const brief = await run("clarify_game_juice_brief", { brief: "Godot 巨龙吼叫写实音效" });
  expect(brief.suggestedSfx.some(row => row.id === "dragon-roar-deep" && row.license === "Apache-2.0")).toBe(true);

  const pack = await run("compose_juice_pack", { genre: "dark-fantasy RPG", event: "dragon roar deep", engine: "godot" });
  expect(pack.assets[0].id).toBe("dragon-roar-deep");
  expect(pack.assets[0].license).toBe("Apache-2.0");
});
