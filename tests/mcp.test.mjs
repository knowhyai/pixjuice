import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import test from "node:test";
import Ajv from "ajv";
import { onRequest } from "../functions/api/mcp.ts";
import { COMBAT_ACTIONS, CRAFTS, ENDPOINT, HUD_ELEMENTS, PROTOCOL_VERSIONS, SERVER_INFO, SPRITE_CATEGORIES, TOOLS } from "../src/lib/mcp-contract.ts";
import { PRESETS, SANDBOX_SLIDERS, FLASH_COLORS } from "../src/feel/sandbox-params.ts";
import { readDictionary } from "../scripts/lib/site-copy.mjs";
import { callTool } from "../src/lib/mcp-tools.ts";
import { dungeonProps } from "../src/data/dungeon-props.mjs";

const root = new URL("../", import.meta.url);
const readJson = path => readFile(new URL(path, root), "utf8").then(JSON.parse);
const [manifest, sfx, schema, registry, routes] = await Promise.all([
  readJson("public/free-assets/manifest.json"), readJson("public/sfx-library/manifest.json"),
  readJson("tests/fixtures/mcp-server.schema.json"), readJson("public/server.json"), readJson("public/_routes.json"),
]);
const local = "http://127.0.0.1:4186/api/mcp";
const canonical = "https://pixelartvfx.com";
const chest = manifest.assets.find(asset => asset.id === "chest-wood-realistic-wood-intact");
const sword = sfx.items.find(item => item.id === "sword-hit");
const slash = {
  id: "melee/sword-slash", title: "Sword slash", tags: ["melee", "sword", "slash"], kind: "effect",
  parameters: { fps: 24 }, pageUrl: canonical + "/effects/sword-slash/",
};
const sampleIndexes = {
  assets: [{
    id: chest.id, title: chest.name.en, zh: chest.name.zh, tags: chest.tags, license: "CC0-1.0",
    downloads: { "2d": canonical + manifest.base + chest.sprites.pixel, "3d": canonical + manifest.base + chest.glb.lod0 },
    views: { "iso-standard": canonical + manifest.base + chest.game_views.presets["iso-standard"][64] },
    viewsBySize: { "128": { "iso-standard": canonical + manifest.base + chest.game_views.presets["iso-standard"][128] } },
    category: "props", style: "realistic",
  }, {
    id: sword.id, title: "Sword hit", tags: sword.tags, license: sword.license,
    downloads: { sfx: canonical + sword.files.wav.url }, previewUrl: canonical + sword.files.ogg.url,
  }],
  vfx: [slash],
  pages: [{ id: "godot-pixel-art-vfx", title: "Godot pixel art VFX guide", type: "guide", pageUrl: canonical + "/godot-pixel-art-vfx/" }],
  feel: {
    presets: PRESETS, sliders: SANDBOX_SLIDERS, flashColors: Object.fromEntries(FLASH_COLORS.map(item => [item.id, item.hex])),
    referenceFps: 60, shakeFloor: 0.01, squashSpring: { stiffness: 230, damping: 12.5 },
    pitchJitterRatio: [0.98, 1.02], pageUrl: canonical + "/game-feel/#hit-sandbox",
  },
};
const requested = [];
const env = { ASSETS: { fetch: async request => {
  const path = new URL(request.url).pathname;
  requested.push(path);
  const name = path.match(/^\/api\/mcp-(\w+)\.json$/)?.[1];
  return sampleIndexes[name] ? Response.json(sampleIndexes[name]) : new Response(null, { status: 404 });
} } };
function request(method, { headers, body, url = local } = {}) {
  return onRequest({ request: new Request(url, { method, headers, body }), env });
}
function rpc(method, params, { version, id = 0, notification = false, origin } = {}) {
  return request("POST", {
    headers: { "Content-Type": "application/json", ...(version ? { "MCP-Protocol-Version": version } : {}), ...(origin ? { Origin: origin } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: notification ? undefined : id, method, params }),
  });
}
async function tool(name, args) {
  const request = await rpc("tools/call", { name, arguments: args });
  const { result, error } = await request.json();
  assert.ifError(error);
  assert.ok(!result.isError, result.content[0].text);
  return JSON.parse(result.content[0].text);
}
for (const version of PROTOCOL_VERSIONS) {
  test(`initialize and list succeed with protocol ${version}`, async () => {
    const response = await rpc("initialize", { protocolVersion: version }, { version });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("MCP-Protocol-Version"), version);
    const { id, result } = await response.json();
    assert.equal(id, 0);
    assert.equal(result.protocolVersion, version);
    assert.ok(result.capabilities.tools);
    assert.ok(result.capabilities.prompts);
    assert.equal((await rpc("notifications/initialized", undefined, { version, notification: true })).status, 202);
    assert.equal((await rpc("tools/list", undefined, { version })).status, 200);
  });
}
test("initialize negotiates a fallback, including clients without a version header", async () => {
  assert.equal((await (await rpc("initialize", { protocolVersion: "1999-01-01" })).json()).result.protocolVersion, PROTOCOL_VERSIONS[0]);
  assert.equal((await (await rpc("initialize", undefined, { version: PROTOCOL_VERSIONS[2] })).json()).result.protocolVersion, PROTOCOL_VERSIONS[2]);
  const pong = await rpc("ping", {}, { id: "ping" });
  assert.equal(pong.headers.get("MCP-Protocol-Version"), "2025-03-26");
  assert.deepEqual(await pong.json(), { jsonrpc: "2.0", id: "ping", result: {} });
  assert.equal((await rpc("ping", {}, { version: "1999-01-01" })).status, 400);
});
test("GET discovery, SSE refusal, allowed origins and CORS preflight", async () => {
  const discovery = await (await request("GET")).json();
  assert.equal(discovery.endpoint, ENDPOINT);
  assert.match(discovery.install.claude, /--transport http/);
  assert.match(discovery.install.codex, /--url/);
  assert.deepEqual(discovery.tools, TOOLS);
  assert.equal((await request("GET", { headers: { Accept: "application/json, text/event-stream" } })).status, 405);
  assert.equal((await request("DELETE")).status, 405);
  assert.equal((await rpc("ping", {}, { origin: canonical })).status, 200);
  assert.equal((await rpc("ping", {}, { origin: "http://127.0.0.1:4186" })).status, 200);
  assert.equal((await rpc("ping", {}, { origin: "https://unrelated.example" })).status, 403);
  assert.equal((await request("GET", { url: "http://unrelated.example/api/mcp", headers: { Origin: "http://unrelated.example" } })).status, 403);
  const options = await request("OPTIONS");
  assert.equal(options.status, 204);
  assert.equal(options.headers.get("Access-Control-Allow-Origin"), "*");
  assert.match(options.headers.get("Access-Control-Allow-Headers"), /MCP-Protocol-Version.*Mcp-Session-Id/i);
});
test("ten read-only tools, five prompts and twelve resources are discoverable", async () => {
  const { result } = await (await rpc("tools/list")).json();
  assert.equal(result.tools.length, 10);
  for (const { annotations } of result.tools) {
    assert.deepEqual(annotations, { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
  }
  const { result: { prompts } } = await (await rpc("prompts/list")).json();
  assert.equal(prompts.length, 5);
  const { result: { messages } } = await (await rpc("prompts/get", { name: prompts[0].name, arguments: { engine: "phaser" } })).json();
  assert.match(messages[0].content.text, /phaser/);
  const { result: { resources } } = await (await rpc("resources/list")).json();
  const { result: { resourceTemplates } } = await (await rpc("resources/templates/list")).json();
  assert.equal(resources.length, 12);
  assert.deepEqual(resourceTemplates.map(item => item.uriTemplate), ["pixelartvfx://crafts/{slug}", "pixelartvfx://perspectives/{view}"]);
  for (const { uri, mimeType } of resources) {
    const { result: { contents } } = await (await rpc("resources/read", { uri })).json();
    assert.equal(contents[0].uri, uri);
    assert.equal(contents[0].mimeType, mimeType);
    const value = JSON.parse(contents[0].text);
    if (uri.includes("/crafts/")) assert.deepEqual(value, await tool("get_pixel_vfx_craft", { slug: value.slug }));
    else assert.equal(uri, `pixelartvfx://perspectives/${value.id}`);
  }
  assert.equal((await (await rpc("resources/read", { uri: "pixelartvfx://crafts/unsupported" })).json()).error.code, -32002);
  for (const [name, signatures] of [
    ["socratic_game_juice_kickoff", [/clarify_game_juice_brief/, /phaser/]],
    ["polish_boss_combat", [/design_combat_hit_feel/, /design_ui_hud_juice/, /get_pixel_vfx_craft/, /phaser/]],
  ]) {
    const { result } = await (await rpc("prompts/get", { name, arguments: { engine: "phaser" } })).json();
    for (const signature of signatures) assert.match(result.messages[0].content.text, signature);
  }
});
test("reject malformed, oversized, unsupported and invalid method requests", async () => {
  const headers = { "Content-Type": "application/json" };
  const errors = [
    [await request("POST", { headers, body: "{" }), 400, -32700],
    [await request("POST", { headers, body: "[" + " ".repeat(17_000) }), 413, -32600],
    [await request("POST", { headers, body: "[]" }), 400, -32600],
    [await request("POST", { body: "{}" }), 415, -32600],
    [await rpc("missing", {}), 200, -32601],
    [await rpc("ping", []), 200, -32602],
    [await rpc("prompts/get", { name: "missing" }), 200, -32602],
    [await rpc("tools/call", { name: "toString" }), 200, -32602],
  ];
  for (const [response, status, code] of errors) {
    assert.equal(response.status, status);
    assert.equal((await response.json()).error.code, code);
  }
  for (const args of [{ limit: 0 }, { limit: 1.5 }, { view: "unsupported" }, null, JSON.parse('{"__proto__":{}}')]) {
    const { result } = await (await rpc("tools/call", { name: "search_free_assets", arguments: args })).json();
    assert.equal(result.isError, true);
  }
});
test("asset search ranks Chinese, English, typo, and partial matches with view/type filters", async () => {
  for (const query of ["wooden treasure chest storage unusualword", "宝箱图标", "treasuer chset"]) {
    const { results } = await tool("search_free_assets", { query, type: "2d", view: "iso-standard" });
    assert.equal(results[0].id, chest.id);
    assert.match(results[0].viewDownloadUrl, /iso-standard-64px\.png$/);
  }
  const { results } = await tool("search_free_assets", { query: "剑 命中 音效", type: "sfx" });
  assert.equal(results[0].id, sword.id);
  assert.match(results[0].downloads.sfx, /sword-hit\.wav$/);
  assert.equal((await tool("search_free_assets", { query: "unsupportedrandomword" })).total, 0);
});
test("VFX and guide tools return the published editor facts", async () => {
  const { results } = await tool("get_vfx_recipe", { query: "剑 斩击", engine: "canvas" });
  assert.equal(results[0].id, slash.id);
  assert.match(results[0].usage, /image smoothing/);
  assert.match((await tool("get_vfx_recipe", { query: "sword slash", engine: "css" })).results[0].usage, /background-position/);
  assert.match((await tool("get_vfx_recipe", { query: "sword slash", engine: "shader" })).results[0].usage, /normalized atlas UVs/);
  assert.equal((await tool("search_templates_and_guides", { query: "Godot", type: "guide" })).results[0].id, "godot-pixel-art-vfx");
});
test("compose_juice_pack returns compact, engine-specific parameters, VFX and CC0 audio", async () => {
  const codeSignatures = { godot: "func play_hit", unity: "IEnumerator PlayHit", phaser: "scene.physics.world", canvas: "function startHit" };
  for (const [engine, signature] of Object.entries(codeSignatures)) {
    const args = { genre: "action-roguelike", event: "melee sword hit", engine };
    const pack = await tool("compose_juice_pack", args);
    assert.equal(pack.vfx.id, slash.id);
    assert.equal(pack.assets[0].license, "CC0-1.0");
    assert.deepEqual(pack.feel.parameters, PRESETS.crisp);
    assert.ok(pack.feel.code.includes(signature));
    const size = Buffer.byteLength(JSON.stringify(pack));
    assert.ok(size >= 2500 && size <= 6000, `unexpected pack size: ${size}`);
  }
  const recipe = await tool("get_game_feel_recipe", { query: "重击 打击感" });
  assert.equal(recipe.preset, "heavy");
  assert.deepEqual(recipe.parameters, PRESETS.heavy);
  assert.ok(recipe.ranges.hitstopMs.max >= 160);
  assert.ok(requested.includes("/api/mcp-feel.json"));
});
test("official MCP registry schema validates server.json and Pages routes only MCP and Waffo endpoints", () => {
  const ajv = new Ajv({ strict: false, allErrors: true });
  ajv.addFormat("uri", value => {
    try { return Boolean(new URL(value).protocol); } catch { return false; }
  });
  const validate = ajv.compile(schema);
  assert.ok(validate(registry), ajv.errorsText(validate.errors));
  assert.equal(registry.name, "com.pixelartvfx/pixelartvfx");
  assert.equal(registry.name.split("/").at(-1), SERVER_INFO.name);
  assert.equal(registry.title, SERVER_INFO.title);
  assert.equal(registry.version, "2.0.0");
  assert.equal(registry.version, SERVER_INFO.version);
  assert.deepEqual(registry.remotes, [{ type: "streamable-http", url: ENDPOINT }]);
  assert.deepEqual(routes, { version: 1, include: ["/api/mcp", "/api/waffo/checkout", "/api/waffo/webhook", "/api/waffo/download"], exclude: [] });
});
test("source, public, Functions and existing build output have zero former-brand strings", async () => {
  const cwd = resolve(new URL(root).pathname);
  const dirs = ["src", "public", "functions"];
  if ((await readdir(cwd)).includes("dist")) dirs.push("dist");
  const scan = spawnSync("grep", ["-rilE", "knowhy|uidesignmd|noaitell|videopromptmaker", ...dirs], { cwd, encoding: "utf8" });
  assert.ifError(scan.error);
  assert.ok(scan.status === 0 || scan.status === 1, scan.stderr);
  for (const file of scan.stdout.trim().split("\n").filter(Boolean)) {
    const content = await readFile(resolve(cwd, file), "latin1");
    assert.doesNotMatch(content.replaceAll("knowhyai/pixjuice", ""), /knowhy|uidesignmd|noaitell|videopromptmaker/i, file);
  }
});
test("VFX generator presets and share parameters round-trip", async () => {
  const { TEMPLATES, defaults, writeSettings, readSettings } = await readDictionary("src/vfx-gen/settings.ts");
  for (const preset of Object.keys(TEMPLATES)) assert.deepEqual(readSettings(writeSettings(defaults(preset))), defaults(preset));
});

test("the built MCP index finds all twelve dungeon downloads by slug and preserves buildings", async t => {
  const assets = await readJson("dist/api/mcp-assets.json").catch(error => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  if (!assets) return t.skip("Run the site build to generate the MCP index");
  for (const { id, assetKind } of [{ id: "chest-wood" }, ...dungeonProps]) {
    const { results } = await callTool("search_free_assets", { query: id, type: "3d" }, async () => assets);
    const result = results.find(asset => asset.id === id);
    assert.equal(result?.category, assetKind === "building" ? "buildings" : "props", id);
    assert.match(result.bundleUrl, new RegExp(`/downloads/${id}\\.zip$`));
  }
});

test("Socratic discovery returns choices and routes complete answers through callable arguments", async () => {
  const defaults = await tool("clarify_game_juice_brief", {});
  assert.equal(defaults.stage, "questions");
  assert.deepEqual(defaults.questions.map(question => question.options.length), [4, 4, 4, 2]);
  for (const question of defaults.questions) {
    assert.ok(question.options.some(option => option.id === question.recommendedDefault));
  }
  const vague = await tool("clarify_game_juice_brief", { brief: "my 2D game combat feels flat" });
  assert.equal(vague.stage, "questions");
  assert.equal(vague.questions.length, 3);
  const routed = await tool("clarify_game_juice_brief", { brief: "Godot 4 isometric game, 64px boss slam" });
  assert.equal(routed.stage, "plan");
  assert.deepEqual(routed.calls[0], { name: "design_combat_hit_feel", arguments: { action: "boss-slam", engine: "godot" } });
  assert.deepEqual(routed.assumed, ["density"]);
  const first = {
    combat: "design_combat_hit_feel", sprites: "plan_cohesive_sprite_pack",
    hud: "design_ui_hud_juice", audio: "search_free_assets",
  };
  for (const [gap, expected] of Object.entries(first)) {
    const answers = { perspective: "isometric", engine: "phaser", gap, density: "dark-fantasy" };
    const plan = await tool("clarify_game_juice_brief", { answers });
    assert.deepEqual(plan.answers, answers);
    assert.equal(plan.calls[0].name, expected);
    for (const call of plan.calls) assert.ok(await tool(call.name, call.arguments));
  }
});

test("each combat action has a deterministic exact impact timeline and published sound", async () => {
  const adapters = { godot: "Callable", unity: "realtimeSinceStartupAsDouble", phaser: "scene.events", canvas: "requestAnimationFrame" };
  for (const action of COMBAT_ACTIONS) {
    for (const [engine, signature] of Object.entries(adapters)) {
      const input = { action, engine };
      const data = await tool("design_combat_hit_feel", input);
      assert.deepEqual(await tool("design_combat_hit_feel", input), data);
      assert.ok(data.code.includes(signature));
      assert.ok(sfx.items.some(item => item.id === data.sfxEnvelope.clip));
      assert.equal(data.timeline.filter(frame => frame.triggerSfx).length, 1);
      assert.equal(data.timeline[0].emitParticles, data.particleBurst.count);
      assert.equal(data.timeline.filter(frame => frame.flash).length, data.flashFrames);
      assert.ok(Math.abs(data.timeline.filter(frame => frame.freezeSimulation).length * 1000 / 60 - data.hitstopMs) < .001);
      assert.equal(data.timeline.at(-1).freezeSimulation, false);
      assert.equal(data.timeline.at(-1).knockbackOffsetPx, data.knockbackCurve.distancePx);
      assert.deepEqual(data.timeline.at(-1).cameraOffsetPx, [0, 0]);
    }
  }
});

test("HUD recipes cover six independent actions with ordered tracks and snapping for every engine", async () => {
  for (const element of HUD_ELEMENTS) {
    for (const engine of ["godot", "unity", "phaser", "canvas"]) {
      const data = await tool("design_ui_hud_juice", { element, engine });
      assert.equal(data.element, element);
      assert.match(data.clock, /unscaled/);
      assert.ok(data.reducedMotion.length > 20);
      assert.equal(data.pixelSnapping.filter, "nearest");
      assert.match(data.pixelSnapping.formula, /Math.round/);
      for (const track of Object.values(data.tracks)) {
        assert.equal(track[0].atMs, 0);
        for (let i = 1; i < track.length; i++) assert.ok(track[i].atMs > track[i - 1].atMs);
      }
    }
  }
});

test("sprite planning matches requested angle, resolution and style with no synthetic catalog matches", async () => {
  for (const category of SPRITE_CATEGORIES) {
    const plan = await tool("plan_cohesive_sprite_pack", { category, size: "128", view: "iso-standard" });
    assert.equal(plan.category, category);
    assert.equal(plan.style.keyLight.screenDirection, "top-left");
    assert.equal(plan.outputs.icon.paddingPx, 12);
    assert.equal(plan.perspectives.length, 6);
    assert.ok(plan.roadmap.subjects.length >= 3);
    assert.equal(plan.selectedPerspective.azimuth, 45);
    if (category === "props") {
      assert.equal(plan.totalMatches, 1);
      assert.match(plan.matches[0].spriteUrl, /iso-standard-128px\.png$/);
      assert.equal(plan.matches[0].license, "CC0-1.0");
    } else assert.deepEqual(plan.matches, []);
  }
  assert.deepEqual((await tool("plan_cohesive_sprite_pack", {
    category: "props", query: "no-such-item", size: "128", view: "iso-standard",
  })).matches, []);
});

test("specialist tools reject unsupported options and malformed nested answers", async () => {
  for (const [name, args] of [
    ["clarify_game_juice_brief", { answers: [] }], ["clarify_game_juice_brief", { answers: { engine: "other" } }],
    ["clarify_game_juice_brief", { answers: JSON.parse('{"__proto__":"evil"}') }],
    ["clarify_game_juice_brief", { brief: "x".repeat(601) }],
    ["design_combat_hit_feel", { action: "unknown" }], ["design_combat_hit_feel", {}],
    ["design_ui_hud_juice", { element: "boss-hp-bar", engine: "unknown" }],
    ["plan_cohesive_sprite_pack", { category: "props", size: "256" }],
    ["get_pixel_vfx_craft", { slug: "constructor" }],
  ]) {
    const { result } = await (await rpc("tools/call", { name, arguments: args })).json();
    assert.equal(result.isError, true, name);
  }
});

test("all craft techniques supply numeric settings, code, and a guard without reading the catalog", async () => {
  const reads = requested.length;
  for (const slug of CRAFTS) {
    const data = await tool("get_pixel_vfx_craft", { slug });
    assert.equal(data.slug, slug);
    assert.match(JSON.stringify(data.parameters), /[0-9]/);
    assert.ok(data.guard.length > 20);
    assert.ok(data.code.length > 20);
  }
  assert.equal(requested.length, reads);
});
