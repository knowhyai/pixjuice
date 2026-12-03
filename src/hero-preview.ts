import { PAL } from "pixelfx";
import * as fireball from "pixelfx/fx/fire/fireball";
import * as slash from "pixelfx/fx/melee/sword-slash";
import * as lightning from "pixelfx/fx/lightning/lightning-strike";
import * as explosion from "pixelfx/fx/explosions/small-explosion";
import { getLocale } from "./lib/i18n";
import { normalizeEntry } from "./lib/fxinfo";
import { defaultStyle, Player } from "./lib/player";

const effects = new Map<string, { mod: import("pixelfx").FxModule; time: number }>([
  ["fire/fireball", { mod: fireball, time: 0 }],
  ["melee/sword-slash", { mod: slash, time: 0.1 }],
  ["lightning/lightning-strike", { mod: lightning, time: 0.1 }],
  ["explosions/small-explosion", { mod: explosion, time: 0.1 }],
]);

export function mountHeroPreview(root: HTMLElement): void {
  const canvas = root.querySelector("canvas")!;
  const fallback = root.querySelector("img")!;
  const editor = document.querySelector<HTMLAnchorElement>("[data-hero-editor]")!;
  const fxButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-hero-fx]")];
  const palButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-hero-pal]")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let id = fxButtons[0].dataset.heroFx!;
  let palette = "";
  let player: Player;
  let visible = true;
  let animation = 0;
  let last = 0;

  function loop(now: number): void {
    player.tick(last ? (now - last) / 1000 : 0);
    last = now;
    animation = requestAnimationFrame(loop);
  }

  function syncMotion(): void {
    cancelAnimationFrame(animation);
    last = 0;
    if (visible && !document.hidden && !reduced.matches) animation = requestAnimationFrame(loop);
  }

  function syncControls(): void {
    for (const button of fxButtons) button.setAttribute("aria-pressed", String(button.dataset.heroFx === id));
    for (const button of palButtons) button.setAttribute("aria-pressed", String(button.dataset.heroPal === palette));
    const prefix = getLocale() === "en" ? "" : `/${getLocale()}`;
    editor.href = `${prefix}/editor/?fx=${id}${palette ? `&pal=${palette}` : ""}`;
  }

  function selectEffect(): void {
    const { mod, time } = effects.get(id)!;
    const entry = normalizeEntry(id, mod);
    const style = defaultStyle(entry);
    style.palette = palette ? PAL[palette] : null;
    player = new Player(canvas, entry, 1.8, 1.05, style);
    player.seek(time);
    syncControls();
  }

  selectEffect();
  fallback.hidden = true;
  canvas.hidden = false;
  for (const button of [...fxButtons, ...palButtons]) {
    button.disabled = false;
    button.addEventListener("click", () => {
      if (button.dataset.heroFx !== undefined) {
        id = button.dataset.heroFx;
        selectEffect();
      } else {
        palette = button.dataset.heroPal!;
        player.style.palette = palette ? PAL[palette] : null;
        player.seek(player.t);
        syncControls();
      }
    });
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  }).observe(canvas);
  reduced.addEventListener("change", syncMotion);
  document.addEventListener("visibilitychange", syncMotion);
}
