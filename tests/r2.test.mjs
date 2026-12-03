import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { feelCatalog, templateCatalog } from "../src/data/assets-catalog.mjs";
import { runnerImport } from "./r4b-helpers.mjs";

const load = async file => (await runnerImport(file)).module;
const { searchKeyAction } = await load("./src/lib/quick-search-keys.ts");
const { restoreSoundVariant } = await load("./src/lib/sfx-url.ts");
const { damagePose, dashOffset, invincibility, damagePresets, dashPresets, damageSliders, dashSliders } = await load("./src/feel/motion/model.ts");
const { damageCode } = await load("./src/feel/motion/damage-code.ts");
const { dashCode } = await load("./src/feel/motion/dash-code.ts");

test("Escape dismisses search from any focus and Tab wraps both ways", () => {
  for (const index of [0, 1, 2, 3]) assert.equal(searchKeyAction("Escape", index, 4, false), "close");
  assert.equal(searchKeyAction("Tab", 0, 4, true), "last-focus");
  assert.equal(searchKeyAction("Tab", 3, 4, false), "first-focus");
  assert.equal(searchKeyAction("Tab", 1, 4, false), undefined);
  assert.equal(searchKeyAction("Tab", 2, 4, true), undefined);
});

test("search Enter and arrows retain native behavior outside the search field", () => {
  assert.equal(searchKeyAction("Enter", 0, 4, false), "open");
  assert.equal(searchKeyAction("ArrowDown", 0, 4, false), "next");
  assert.equal(searchKeyAction("ArrowUp", 0, 4, false), "previous");
  for (const index of [1, 2, 3]) {
    assert.equal(searchKeyAction("Enter", index, 4, false), undefined);
    assert.equal(searchKeyAction("ArrowDown", index, 4, false), undefined);
  }
});

test("Reset Look can clear inherited seeds and retains distinct sound variations", () => {
  assert.equal(restoreSoundVariant("321", 321), null);
  assert.equal(restoreSoundVariant("654", 321), 654);
  assert.equal(restoreSoundVariant("654", null), 654);
  assert.equal(restoreSoundVariant(null, 321), null);
  assert.equal(restoreSoundVariant("Infinity", 321), null);
  const source = readFileSync("src/editor.ts", "utf8");
  const handler = source.slice(source.indexOf('$("#look-reset").addEventListener'), source.indexOf('$("#look-link").addEventListener'));
  assert.match(handler, /seed: null[\s\S]+writeSfxUrl\(\)/);
  assert.match(source, /if \(e.key !== "Escape" \|\| e.defaultPrevented/);
});

test("favorites refresh the active batch controls immediately", () => {
  const source = readFileSync("src/main.ts", "utf8");
  const start = source.indexOf("onFavChange(() => {");
  const end = source.indexOf("\n});", start);
  let refreshed = 0;
  runInNewContext(source.slice(start, end + 4), {
    onFavChange: callback => callback(), tiles: [], favCountEl: null, filter() {},
    syncBatch: () => refreshed++,
  });
  assert.equal(refreshed, 1);
});

test("damage numbers honor arc, scale, critical jitter and expiry", () => {
  const p = damagePresets.default;
  assert.equal(damagePose(p, 0, 0, false).scale, 1 + p.punch / 100);
  assert.ok(damagePose(p, 120, 0, false).y < 0);
  assert.notEqual(damagePose(p, 120, 20, true).x, damagePose(p, 120, 20, false).x);
  assert.equal(damagePose(p, p.fade, 0, true).alpha, 0);
});

test("dash eases to its configured endpoint and ends its i-frames independently", () => {
  const p = dashPresets.default;
  assert.equal(dashOffset(p, 0), 0);
  assert.ok(dashOffset(p, p.duration / 2) > p.distance / 2);
  assert.equal(dashOffset(p, p.duration + 50), p.distance);
  assert.deepEqual(invincibility(p, 110), { active: true, alpha: .35 });
  assert.deepEqual(invincibility(p, p.invincible), { active: false, alpha: 1 });
});

test("every motion parameter reaches all three snippets", () => {
  for (const [code, specs, original, colorKey] of [
    [damageCode, damageSliders, damagePresets.default, "critColor"],
    [dashCode, dashSliders, dashPresets.default, "ghostColor"],
  ]) {
    for (const engine of ["godot", "unity", "phaser"]) {
      const before = code(original, engine);
      for (const [key, , , step] of specs) {
        assert.notEqual(code({ ...original, [key]: original[key] + step }, engine), before, engine + " " + key);
      }
      assert.notEqual(code({ ...original, [colorKey]: "#00aaff" }, engine), before, engine + " color");
    }
    assert.doesNotThrow(() => new Function(code(original, "phaser")));
  }
});

test("catalog links expose 10 distinct feel labs and 4 playable templates", () => {
  assert.equal(new Set(feelCatalog.map(([href]) => href)).size, 10);
  assert.equal(new Set(templateCatalog.map(([slug]) => slug)).size, 4);
});

test("Unity dash ghosts apply the renderer's world transform once and clean up detached sprites", () => {
  const code = dashCode(dashPresets.default, "unity");
  assert.match(code, /NewSprite\("Dash ghost", player\.sprite, position\)/);
  assert.match(code, /ghost\.transform\.rotation = player\.transform\.rotation/);
  assert.match(code, /ghost\.transform\.localScale = player\.transform\.lossyScale/);
  assert.match(code, /image\.transform\.position = position/);
  assert.doesNotMatch(code, /SetParent|\.parent\s*=/);
  assert.match(code, /effects\.Add\(image\)/);
  assert.match(code, /foreach \(var effect in effects\)\s+if \(effect\) Destroy\(effect\.gameObject\)/);
});
