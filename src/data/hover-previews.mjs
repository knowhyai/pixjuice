// Which hover preview (src/hover/) each showcase card plays, keyed by the card's link target.
// The build stamps `data-hover-preview` from here, so a card and its preview cannot drift apart:
// tests/hover-previews.test.mjs checks that every catalog entry resolves to a registered scene.
const BY_PATH = {
  // game feel
  "#hit-sandbox": "feel:hit-sandbox",
  "/game-feel/": "feel:hit-sandbox",
  "/damage-numbers/": "feel:damage-numbers",
  "/dash-ghost/": "feel:dash-ghost",
  "/feel/hit/": "feel:feel-hit",
  "/feel/boss-hp/": "feel:boss-hp",
  "/feel/jump/": "feel:feel-jump",
  "/feel/move/": "feel:feel-move",
  "/feel/camera/": "feel:feel-camera",
  "/feel/spring/": "feel:feel-spring",
  "/camera-shake/": "feel:camera-shake",
  "/weapon-switch/": "feel:weapon-switch",
  "/reload/": "feel:reload",
  "/typewriter/": "feel:typewriter",
  // game UI templates
  "/templates/gacha/": "template:gacha",
  "/templates/save-load/": "template:save-load",
  "/templates/settlement/": "template:settlement",
  "/templates/upgrade-draft/": "template:upgrade-draft",
  // tools
  "/vfx-generator/": "tool:vfx-generator",
  "/editor/": "tool:editor",
  "/image-to-pixel-art/": "tool:image-to-pixel-art",
  "/sprite-sheet/": "tool:sprite-sheet",
  "/pixel-art-upscaler/": "tool:pixel-art-upscaler",
  "/normal-map/": "tool:normal-map",
  "/tree-generator/": "tool:tree-generator",
  "/audio-envelope/": "tool:audio-envelope",
  "/text-fit/": "tool:text-fit",
};

/** The preview id for a card link (`kind:slug`), or null for a card that has none. */
export function previewFor(href) {
  // a hash outranks a query: "/editor/?fx=…" is the editor card, "/#hit-sandbox" a home tile
  const [path, hash] = String(href).split("#");
  return BY_PATH[path === "" && hash !== undefined ? `#${hash}` : path.replace(/\?.*$/, "")] ?? null;
}
