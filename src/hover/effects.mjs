// Any effect in the library, for the related-effect cards on the effect pages. Vite's glob reaches
// all 244 modules and shares the chunks those pages already load on demand. It is a kind of its
// own (./scenes.mjs), so /game-feel/ and the guides only ever fetch the short list in ./fx.mjs.
import { effectScene } from "./effect-scene.mjs";

const LIBRARY = "/node_modules/pixelfx/src/fx";
let library = {};
try {
  library = import.meta.glob("/node_modules/pixelfx/src/fx/**/*.js", { exhaustive: true });
} catch {
  /* outside a build (the tests) there is no glob */
}

/** The preview for an effect by pixelfx id, or undefined when the library has no such effect. */
export const sceneFor = id => {
  const load = library[`${LIBRARY}/${id}.js`];
  return load ? stage => load().then(mod => effectScene(mod, stage.makeCanvas ?? (() => document.createElement("canvas")), id)) : undefined;
};
