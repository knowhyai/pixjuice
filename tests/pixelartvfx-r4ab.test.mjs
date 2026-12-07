import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { runnerImport } from "./r4b-helpers.mjs";
import { renderPropPairs } from "../scripts/lib/prop-pairs.mjs";
import { dungeonProducts } from "../scripts/lib/asset-products.mjs";
import sharp from "sharp";

const { mountPropCards } = (await runnerImport("./src/lib/assets/prop-cards.ts")).module;
const { isPublicListing } = (await runnerImport("./src/lib/assets/manifest.ts")).module;
const manifest = JSON.parse(await readFile("public/free-assets/manifest.json", "utf8"));
const props = dungeonProducts(manifest.assets, isPublicListing);

test("all twelve shelf assets have a usable 64px sheet, transparent icon and independent preview toggle", async () => {
  assert.equal(props.length, 12);
  for (const prop of props) {
    const pixel = await sharp(`public/free-assets/${prop.sprites.pixel}`).metadata();
    assert.deepEqual([pixel.width, pixel.height], [512, 64], prop.id);
    const icon = await sharp(`public/free-assets/${prop.icon}`).metadata();
    assert.deepEqual([icon.width, icon.height, icon.hasAlpha], [128, 128, true], prop.id);
  }
  class Switch extends EventTarget {
    state = "false";
    card = new Set();
    setAttribute(key, value) { assert.equal(key, "aria-pressed"); this.state = value; }
    getAttribute(key) { assert.equal(key, "aria-pressed"); return this.state; }
    closest(selector) {
      assert.equal(selector, ".prop-card");
      return { classList: { toggle: (token, set) => set ? this.card.add(token) : this.card.delete(token) } };
    }
  }
  const buttons = props.map(() => new Switch());
  mountPropCards({ querySelectorAll: () => buttons });
  for (const button of buttons) {
    button.dispatchEvent(new Event("click"));
    assert.equal(button.state, "true");
    assert.equal(button.card.has("is-pixel"), true);
    assert.equal(buttons.filter(other => other.state === "true").length, 1);
    button.dispatchEvent(new Event("click"));
    assert.equal(button.state, "false");
    assert.equal(button.card.has("is-pixel"), false);
  }
});

test("the initial six props pair with the requested recipes, templates and effects in each language", () => {
  const expected = {
    "barrel-wood": ["/effects/barrel-explosion/", "/pixel-art-explosion-sprites/", "/game-feel/"],
    "chest-wood": ["/vfx-generator/?template=coin-burst", "/templates/gacha/"],
    "gold-pile": ["/vfx-generator/?template=coin-burst", "/damage-numbers/"],
    "torch-wall": ["/vfx-generator/?template=ember-fire", "/effects/fireball/"],
    "potion-health": ["/vfx-generator/?template=shield-pulse", "/feel/boss-hp/"],
    "knight-shield": ["/vfx-generator/?template=hit-ring", "/game-feel/"],
  };
  assert.deepEqual(Object.keys(expected).every(id => props.some(prop => prop.id === id)), true);
  for (const lang of ["en", "zh", "ja", "ko", "es"]) for (const [id, urls] of Object.entries(expected)) {
    const html = renderPropPairs(id, lang, key => key, value => value);
    const actual = [...html.matchAll(/href="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(actual, urls.map(url =>
      lang === "en" || (url.startsWith("/effects/") && lang !== "zh") ? url : `/${lang}${url}`));
  }
});
