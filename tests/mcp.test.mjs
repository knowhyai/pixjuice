import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import test from "node:test";
import Ajv from "ajv";
import { onRequest } from "../functions/api/mcp.ts";
import { ENDPOINT, PROTOCOL_VERSIONS, SERVER_INFO, TOOLS } from "../src/lib/mcp-contract.ts";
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
test("tools and prompts are discoverable and the resource list is empty", async () => {
  const { result } = await (await rpc("tools/list")).json();
  assert.equal(result.tools.length, 5);
  for (const { annotations } of result.tools) {
    assert.deepEqual(annotations, { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
  }
  const { result: { prompts } } = await (await rpc("prompts/list")).json();
  assert.ok(prompts.length >= 3);
  const { result: { messages } } = await (await rpc("prompts/get", { name: prompts[0].name, arguments: { engine: "phaser" } })).json();
  assert.match(messages[0].content.text, /phaser/);
  assert.deepEqual((await (await rpc("resources/list")).json()).result, { resources: [] });
  assert.deepEqual((await (await rpc("resources/templates/list")).json()).result, { resourceTemplates: [] });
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
test("official MCP registry schema validates server.json and the only Function route is /api/mcp", () => {
  const ajv = new Ajv({ strict: false, allErrors: true });
  ajv.addFormat("uri", value => {
    try { return Boolean(new URL(value).protocol); } catch { return false; }
  });
  const validate = ajv.compile(schema);
  assert.ok(validate(registry), ajv.errorsText(validate.errors));
  assert.equal(registry.name, "com.pixelartvfx/pixelartvfx");
  assert.equal(registry.name.split("/").at(-1), SERVER_INFO.name);
  assert.equal(registry.title, SERVER_INFO.title);
  assert.equal(registry.version, SERVER_INFO.version);
  assert.deepEqual(registry.remotes, [{ type: "streamable-http", url: ENDPOINT }]);
  assert.deepEqual(routes, { version: 1, include: ["/api/mcp"], exclude: [] });
});
test("source, public, Functions and existing build output have zero former-brand strings", async () => {
  const cwd = resolve(new URL(root).pathname);
  const dirs = ["src", "public", "functions"];
  if ((await readdir(cwd)).includes("dist")) dirs.push("dist");
  const scan = spawnSync("grep", ["-rilE", "knowhy|uidesignmd|noaitell", ...dirs], { cwd, encoding: "utf8" });
  assert.ifError(scan.error);
  assert.ok(scan.status === 0 || scan.status === 1, scan.stderr);
  for (const file of scan.stdout.trim().split("\n").filter(Boolean)) {
    const content = await readFile(resolve(cwd, file), "latin1");
    assert.doesNotMatch(content.replaceAll("knowhyai/pixjuice", ""), /knowhy|uidesignmd|noaitell/i, file);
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
