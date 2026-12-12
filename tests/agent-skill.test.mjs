import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { dungeonProps } from "../src/data/dungeon-props.mjs";
import { gameViews } from "../src/lib/assets/game-views.mjs";
import { TOOLS } from "../src/lib/mcp-contract.ts";
import { callTool } from "../src/lib/mcp-tools.ts";
import { mcpSkillCopy } from "../scripts/lib/mcp-skill-copy.mjs";
import { skillPath } from "../scripts/lib/mcp-page.mjs";

const read = file => readFileSync(file, "utf8");
const json = file => JSON.parse(read(file));
const hash = data => createHash("sha256").update(data).digest("hex");
const docs = ["game-feel-recipes", "vfx-sfx-pairing", "six-view-sprites"];
const references = docs.map(name => `references/${name}.md`);
const entrypoint = read(`${skillPath}/SKILL.md`);
const distBuilt = existsSync("dist/mcp/index.html");

test("the skill discovers its three references and documents the current MCP tools and views", () => {
  assert.match(entrypoint, /^---\nname: pixelartvfx\ndescription: \S.+\n---\n/);
  assert.equal([...entrypoint.matchAll(/^## \d+\./gm)].length, 4);
  const lengths = filename => read(`${skillPath}/${filename}`).trimEnd().split("\n").length;
  assert.ok(lengths("SKILL.md") >= 120 && lengths("SKILL.md") <= 150);
  for (const ref of references) {
    assert.ok(lengths(ref) >= 25 && lengths(ref) <= 45, ref);
    assert.ok(entrypoint.includes(`](${ref})`), ref);
  }
  const toolNames = [...new Set([...entrypoint.matchAll(/`([a-z]+(?:_[a-z]+){2,})`/g)].map(([, name]) => name))];
  assert.deepEqual(toolNames.sort(), TOOLS.map(tool => tool.name).sort());
  const viewDocs = read(`${skillPath}/references/six-view-sprites.md`);
  for (const { id } of gameViews) assert.ok(viewDocs.includes(`\`${id}\``), id);
});

test("skill assets, categories and VFX/SFX examples resolve in the built MCP catalog", { skip: !distBuilt }, async () => {
  const indexes = Object.fromEntries(["assets", "vfx"].map(name => [name, json(`dist/api/mcp-${name}.json`)]));
  const readIndex = async name => indexes[name];
  const assets = [{ id: "chest-wood" }, ...dungeonProps];
  assert.equal(assets.length, 12);
  for (const { id, assetKind } of assets) {
    assert.ok(entrypoint.includes(`\`${id}\``), id);
    const { results } = await callTool("search_free_assets", { query: id, type: "3d" }, readIndex);
    const asset = results.find(match => match.id === id);
    assert.equal(asset?.category, assetKind === "building" ? "buildings" : "props", id);
    assert.equal(asset.license, "CC0-1.0", id);
    assert.ok(asset.downloads["3d"].endsWith(".glb"), id);
    assert.match(asset.bundleUrl, new RegExp(`/downloads/${id}\\.zip$`));
  }
  for (const [type, query] of [["2d", "dungeon-stone-arch"], ["icon", "potion-health"], ["sfx", "sword-hit"]]) {
    const args = { query, type, ...(type === "2d" ? { view: "iso-standard" } : {}) };
    const { results } = await callTool("search_free_assets", args, readIndex);
    assert.equal(results[0]?.id, query);
    assert.ok(results[0].downloads[type], type);
    if (type === "2d") assert.match(results[0].viewDownloadUrl, /iso-standard-64px\.png$/);
  }

  const effects = indexes.vfx.filter(row => row.kind === "effect");
  const library = json("public/sfx-library/manifest.json");
  const realisticLibrary = json("public/sfx-library/realistic-manifest.json");
  assert.equal(effects.length, 244);
  assert.equal(library.items.length, 120);
  assert.equal(realisticLibrary.items.length, 30);
  assert.ok(entrypoint.includes("Apache-2.0"));
  assert.ok(entrypoint.includes("/free-assets/sounds/realistic/"));
  const pairs = [...read(`${skillPath}/references/vfx-sfx-pairing.md`).matchAll(/^\| [^|]+ \| `([^`]+)` \| `([^`]+)` \|/gm)];
  assert.equal(pairs.length, 6);
  for (const [, effect, clip] of pairs) {
    assert.equal((await callTool("get_vfx_recipe", { query: effect, kind: "effect" }, readIndex)).results[0]?.id, effect);
    const { results } = await callTool("search_free_assets", { query: clip, type: "sfx" }, readIndex);
    assert.equal(results[0]?.id, clip);
    assert.equal(results[0]?.license, "CC0-1.0");
    assert.ok(library.items.some(item => item.id === clip));
  }
});

test("all five localized MCP builds offer the installation command, prompts and exact reference files", { skip: !distBuilt }, () => {
  for (const [lang, copy] of Object.entries(mcpSkillCopy)) {
    const html = read(`dist/${lang === "en" ? "" : lang + "/"}mcp/index.html`);
    assert.ok(html.includes(copy.title), lang);
    assert.ok(html.includes(copy.promptsTitle), lang);
    assert.match(html, /<code id="mcp-skill-command">npx skills add knowhyai\/pixjuice<\/code>/);
    assert.equal([...html.matchAll(/data-mcp-copy="agent-prompt-\d"/g)].length, 3);
    for (const ref of references) assert.ok(html.includes(`href="/${skillPath}/${ref}"`), `${lang}: ${ref}`);
  }
  for (const doc of ["SKILL.md", ...references]) {
    assert.deepEqual(readFileSync(`dist/${skillPath}/${doc}`), readFileSync(`${skillPath}/${doc}`));
  }
});

const compliance = json("tests/fixtures/agent-skill-compliance.json");
test("ads.txt and AdSense script preserve the origin/main source bytes", () => {
  for (const file of ["ads.txt", "adsense.js"]) {
    assert.equal(hash(readFileSync(`public/${file}`)), compliance.files[file], file);
  }
});

const waffoLaunch = json("tests/fixtures/waffo-launch-compliance.json");
test("compliance pages, support footers and AdSense match their reviewed build snapshots", { skip: !distBuilt }, () => {
  for (const [path, expected] of Object.entries(compliance.files)) {
    assert.equal(hash(readFileSync(`dist/${path}`)), expected, `${path} against ${compliance.baseline}`);
  }
  const changedPages = ["", "zh/", "ja/", "ko/", "es/"].flatMap(prefix =>
    ["pricing", "refund", "terms", "privacy"].map(page => `${prefix}${page}/index.html`));
  assert.deepEqual(Object.keys(waffoLaunch).sort(), changedPages.sort());
  for (const [path, baseline] of Object.entries(compliance.pages)) {
    const expected = waffoLaunch[path] ?? baseline;
    const html = read(`dist/${path}`);
    // A shared UI edit changes Vite's fingerprints. Keep the rest of the document byte-exact.
    const normalized = html.replace(/<head>[\s\S]*?<\/head>/, head =>
      head.replace(/((?:src|href)=")((\/assets\/[^"/]+)-[\w-]{8}(\.(?:css|js)))"/g, (_, prefix, url, stem, extension) => {
        assert.ok(existsSync(`dist${url}`), `${path} references ${url}`);
        return `${prefix}${stem}-[fingerprint]${extension}"`;
      }),
    );
    assert.equal(hash(normalized), expected, `${path} against ${waffoLaunch[path] ? "Waffo checkout snapshot" : compliance.baseline}`);
  }
  for (const [path, expected] of Object.entries(compliance.mcp)) {
    const html = read(`dist/${path}`);
    const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
    const adsense = html.match(/<script\b[^>]*src="\/adsense\.js"[^>]*><\/script>/)?.[0];
    assert.match(footer, /href="mailto:support@pixelartvfx\.com"/);
    assert.equal(hash(footer), expected.footer, path);
    assert.equal(hash(adsense), expected.adsense, path);
  }
});
