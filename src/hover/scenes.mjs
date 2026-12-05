// Which preview modules exist and how a card's `data-hover-preview="kind:slug"` finds its scene.
// Each kind is a dynamic import, so hovering a tool card never downloads the feel scenes.
// A module lists its scenes in `scenes`; it may also answer ids it does not list through
// `sceneFor` (the `effect` kind reaches the whole library that way).
export const KINDS = {
  feel: () => import("./feel.mjs"),
  template: () => import("./templates.mjs"),
  tool: () => import("./tools.mjs"),
  fx: () => import("./fx.mjs"),
  effect: () => import("./effects.mjs"),
};

/** @param {string} spec `kind:slug` */
export async function loadScene(spec, stage) {
  const colon = spec.indexOf(":");
  const kind = spec.slice(0, colon), slug = spec.slice(colon + 1);
  const module = colon < 0 || !KINDS[kind] ? null : await KINDS[kind]();
  const factory = module?.scenes?.[slug] ?? (await module?.sceneFor?.(slug));
  if (!factory) throw new Error(`No hover preview for "${spec}"`);
  return factory(stage);
}
