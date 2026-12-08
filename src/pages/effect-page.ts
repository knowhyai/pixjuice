// An effect's landing page (/effects/<slug>/). The whole page is static HTML written at build time
// (scripts/gen-effect-pages.mjs); this module only adds what needs JavaScript: the shared header, the
// engine tabs, and a live preview that replaces the preview still once its first frame is on screen —
// so a visitor without JavaScript, a crawler, or a failed module load still sees the real picture.

import "../style.css";
import "./effect-page.css";
import type { FxModule } from "pixelfx";
import { normalizeEntry, isScreen } from "../lib/fxinfo";
import { Player, defaultStyle } from "../lib/player";
import { getLocale, setLocaleFallback, t } from "../lib/i18n";
import { effectEditorPath } from "../lib/effect-landing";
import { mountToolsMenu } from "../lib/navmenu";
import { mountEngineTabs } from "../lib/engine-tabs";
import { mountHoverPreviews } from "../lib/hover-preview";
import { syncHeaderOffset } from "../lib/header-offset";

// the effect modules, lazy: the page fetches only the one it describes (same chunks the editor uses)
const fxMods = import.meta.glob("/node_modules/pixelfx/src/fx/**/*.js", { exhaustive: true });

mountToolsMenu();
mountEngineTabs();
syncHeaderOffset();
mountHoverPreviews();

const id = document.body.dataset.fx ?? "";

// The landing pages exist in English and 简体中文; the other picks open the same effect in the
// editor, which does have those languages (name, description and every control translated).
setLocaleFallback((next) => (next === "en" || next === "zh" ? null : effectEditorPath(id, next)));

const load = id ? fxMods[`/node_modules/pixelfx/src/fx/${id}.js`] : undefined;
if (!load) {
  // a stale or hand-typed URL for an effect that does not exist goes back to the library
  const prefix = getLocale() === "en" ? "" : `/${getLocale()}`;
  location.replace(`${prefix}/effects/`);
} else {
  load()
    .then((mod) => mountLivePreview(normalizeEntry(id, mod as FxModule)))
    .catch((err: unknown) => {
      // the static still stays on screen; say why in the console for whoever is debugging
      console.warn(`[pixjuice] live preview unavailable for ${id}:`, err);
    });
}

function mountLivePreview(entry: ReturnType<typeof normalizeEntry>): void {
  const stage = document.querySelector<HTMLElement>(".fxp-stage");
  const still = stage?.querySelector<HTMLImageElement>(".fxp-still");
  if (!stage || !still) return;
  const wide = isScreen(entry.meta);
  const vars = {
    w: entry.meta.size[0],
    h: entry.meta.size[1],
    n: Math.max(1, Math.round(entry.meta.duration * (entry.meta.fps ?? 30)) + (entry.meta.loop ? 0 : 1)),
    fps: entry.meta.fps ?? 30,
    type: t(entry.meta.loop ? "fxp.typeLoop" : "fxp.typeOnce"),
  };
  const canvas = document.createElement("canvas");
  canvas.className = "fxp-live";
  // Keep the generated preview's dimensions when swapping in the live canvas.
  canvas.style.aspectRatio = `${still.getAttribute("width")} / ${still.getAttribute("height")}`;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", t("fxp.liveCaption", vars));
  canvas.hidden = true;
  still.after(canvas);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const style = defaultStyle(entry);
  if (reduced) style.playing = false;
  const player = new Player(canvas, entry, wide ? 16 / 9 : 6 / 5, wide ? 1 : 1.25, style);
  if (reduced) player.seek(entry.meta.duration * 0.4);
  // the still is only swapped out once a real frame is on the canvas — never an empty box
  player.tick(0);
  still.hidden = true;
  canvas.hidden = false;
  const caption = stage.querySelector<HTMLElement>(".fxp-caption");
  if (caption) caption.textContent = t("fxp.liveCaption", vars);
  let last = performance.now();
  const loop = (now: number) => {
    player.tick(Math.min(0.1, (now - last) / 1000));
    last = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
