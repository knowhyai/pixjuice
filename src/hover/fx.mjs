// Real pixelfx effects for the effect cards — /game-feel/'s impact row and the guides' featured
// grids. The library's own renderer plays the effect, imported on the first hover of such a card,
// so a page never carries pixelfx for a preview.
import { effectScene } from "./effect-scene.mjs";

export const EFFECTS = {
  "impacts/crit-hit": () => import("pixelfx/fx/impacts/crit-hit"),
  "impacts/blunt-hit": () => import("pixelfx/fx/impacts/blunt-hit"),
  "impacts/hit-spark": () => import("pixelfx/fx/impacts/hit-spark"),
  "impacts/impact-frame": () => import("pixelfx/fx/impacts/impact-frame"),
  "fire/fireball": () => import("pixelfx/fx/fire/fireball"),
  "melee/sword-slash": () => import("pixelfx/fx/melee/sword-slash"),
  "explosions/barrel-explosion": () => import("pixelfx/fx/explosions/barrel-explosion"),
  "explosions/small-explosion": () => import("pixelfx/fx/explosions/small-explosion"),
  "explosions/cartoon-pow": () => import("pixelfx/fx/explosions/cartoon-pow"),
  "explosions/plasma-explosion": () => import("pixelfx/fx/explosions/plasma-explosion"),
  "explosions/implosion": () => import("pixelfx/fx/explosions/implosion"),
  "explosions/smoke-bomb": () => import("pixelfx/fx/explosions/smoke-bomb"),
  "explosions/firework-burst": () => import("pixelfx/fx/explosions/firework-burst"),
  "lightning/lightning-strike": () => import("pixelfx/fx/lightning/lightning-strike"),
  "lightning/zap-hit": () => import("pixelfx/fx/lightning/zap-hit"),
  "lightning/spark-arc": () => import("pixelfx/fx/lightning/spark-arc"),
  "ice/frost-nova": () => import("pixelfx/fx/ice/frost-nova"),
  "ice/ice-shatter": () => import("pixelfx/fx/ice/ice-shatter"),
  "holy/heal": () => import("pixelfx/fx/holy/heal"),
  "shadow/dark-explosion": () => import("pixelfx/fx/shadow/dark-explosion"),
  "water/splash": () => import("pixelfx/fx/water/splash"),
  "water/rain-splash": () => import("pixelfx/fx/water/rain-splash"),
  "scifi/emp-blast": () => import("pixelfx/fx/scifi/emp-blast"),
};

const effectCard = id => stage =>
  EFFECTS[id]().then(mod => effectScene(mod, stage.makeCanvas ?? (() => document.createElement("canvas")), id));

/** The listed effects, by pixelfx id. The rest of the library is the `effect` kind (./effects.mjs). */
export const scenes = Object.fromEntries(Object.keys(EFFECTS).map(id => [id, effectCard(id)]));
