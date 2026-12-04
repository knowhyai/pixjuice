import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
  defaultEffect, heroEffects, heroPalettes, posterTime, stageEffectRenderer,
  stageHeight, stageLayout, stageWidth,
} from "../src/home-stage.mjs";

test("homepage stage pairs a real 64px prop with four effects and the same five palette keys as the editor", async () => {
  const sprites = await readFile("public/free-assets/barrel-wood/realistic/sprites/pixel-sheet.png");
  assert.equal(sprites.readUInt32BE(16), 8 * 64);
  assert.equal(sprites.readUInt32BE(20), 64);
  assert.equal(stageWidth / stageHeight, 16 / 9);
  assert.deepEqual(heroPalettes.map(([key]) => key), ["", "arcane", "cyber", "poison", "gold"]);
  for (const [id, { hit }] of Object.entries(heroEffects)) {
    const time = hit + .025;
    const normal = stageEffectRenderer(id);
    const gold = stageEffectRenderer(id, "gold");
    assert.notDeepEqual(normal.render(time), gold.render(time), id);
    const impact = stageLayout(id, time, normal);
    const still = stageLayout(id, time, normal, false);
    assert.equal(impact.barrel.flash, true);
    assert.equal(still.barrel.flash, false);
    assert.notEqual(impact.barrel.x, still.barrel.x);
  }
  const fireball = stageEffectRenderer(defaultEffect);
  assert.ok(stageLayout(defaultEffect, 0, fireball).effect.x < stageLayout(defaultEffect, posterTime, fireball).effect.x);
});
