export const effectCollections = [
  ["fire", "fireball"],
  ["lightning", "lightning-strike"],
  ["ice", "frost-nova"],
  ["melee", "sword-slash"],
  ["explosions", "big-explosion"],
  ["critters", "bat"],
];

export const audioCollections = [
  ["hit", "r2.hitSound"],
  ["ui", "r2.uiSound"],
  ["reward", "r2.rewardSound"],
  ["environment", "r2.environmentSound"],
];

export const templateCatalog = [
  ["gacha", "gx.card.h", "gx.card.d"],
  ["save-load", "sv.card.h", "sv.card.d"],
  ["settlement", "se.card.h", "se.card.d"],
  ["upgrade-draft", "r2.draftH", "r2.draftD"],
];

export const feelCatalog = [
  ["#hit-sandbox", "gf.crumbs", "gf.card", "/previews/en/game-feel.jpg", "gf.badgeEngines"],
  ["/damage-numbers/", "r2.damageH", "r2.damageD", "/previews/r2/damage-numbers.webp", "gf.badgeEngines"],
  ["/dash-ghost/", "r2.dashH", "r2.dashD", "/previews/r2/dash-ghost.webp", "gf.badgeEngines"],
  ["/feel/hit/", "feel.recipe.hit.t", "feel.recipe.hit.solves", "/previews/en/feel-hit.jpg", "feel.recipe.hit.webLayers"],
  ["/feel/boss-hp/", "feel.recipe.boss.t", "feel.recipe.boss.solves", "/previews/en/feel-boss.jpg", "feel.recipe.boss.layers"],
  ["/feel/jump/", "jump.h1", "jump.card", "/previews/jump.png", "jump.cardExport"],
  ["/camera-shake/", "nav.cameraShake", "r2.shakeD", "/previews/r2/camera-shake.webp", "r2.web"],
  ["/weapon-switch/", "nav.weaponSwitch", "r2.weaponD", "/previews/r2/weapon-switch.webp", "r2.web"],
  ["/reload/", "nav.reload", "r2.reloadD", "/previews/r2/reload.webp", "r2.web"],
  ["/typewriter/", "nav.typewriter", "r2.typewriterD", "/previews/r2/typewriter.webp", "r2.web"],
];

// Published CC0 props are derived from public/free-assets/manifest.json.
// A new downloadable product can use localized titleKey/descriptionKey in its
// manifest entry. sprite + GLB paths and a thumb are carried directly from it.
