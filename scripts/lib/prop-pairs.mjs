const presets = (id, label) => [`/vfx-generator/?template=${id}`, label];
const coin = presets("coin-burst", "r2.coinBurst");
const sandbox = ["/game-feel/", "nav.feel"];
const pairs = {
  "barrel-wood": [["/effects/barrel-explosion/", "r2.barrelExplosion"], ["/pixel-art-explosion-sprites/", "r3.explosions"], sandbox],
  "chest-wood": [coin, ["/templates/gacha/", "gx.card.h"]],
  "gold-pile": [coin, ["/damage-numbers/", "r2.damageH"]],
  "torch-wall": [presets("ember-fire", "r2.emberFire"), ["/effects/fireball/", "r2.fireballFx"]],
  "potion-health": [presets("shield-pulse", "r2.shieldPulse"), ["/feel/boss-hp/", "feel.recipe.boss.t"]],
  "knight-shield": [presets("hit-ring", "r2.hitRing"), sandbox],
  "stone-watchtower": [presets("ember-fire", "r2.emberFire"), ["/effects/fireball/", "r2.fireballFx"]],
  "blacksmith-forge-hut": [presets("ember-fire", "r2.emberFire"), presets("hit-ring", "r2.hitRing")],
  "dungeon-stone-arch": [presets("hit-ring", "r2.hitRing"), presets("shield-pulse", "r2.shieldPulse")],
  "rune-altar-shrine": [presets("shield-pulse", "r2.shieldPulse"), ["/feel/boss-hp/", "feel.recipe.boss.t"]],
  "potion-mana": [presets("shield-pulse", "r2.shieldPulse"), ["/feel/boss-hp/", "feel.recipe.boss.t"]],
  "dungeon-iron-sword": [presets("hit-ring", "r2.hitRing"), sandbox],
};

export function renderPropPairs(id, lang, t, esc, sounds = []) {
  if (!pairs[id]) return "";
  const related = sounds.filter(item => item.id === item.theme && item.pairs_with.includes(id));
  return `<section class="prop-pairs" data-prop-pairs>
    <h2>${esc(t("r2.pairs"))}</h2>
    <ul>${pairs[id].map(([href, key]) => {
      // Individual effect pages exist in English and Chinese.
      const localized = lang !== "en" && (!href.startsWith("/effects/") || lang === "zh");
      const target = localized ? `/${lang}${href}` : href;
      return `<li><a href="${esc(target)}"><span>${esc(t(key))}</span><span class="prop-pair-arrow" aria-hidden="true">→</span></a></li>`;
    }).join("")}</ul>
    ${related.length ? `<div class="sfx-pairs">${related.map(item => renderSfxPair(item, lang)).join("")}</div>` : ""}
  </section>`;
}
import { renderSfxPair } from "./sfx-library.mjs";
