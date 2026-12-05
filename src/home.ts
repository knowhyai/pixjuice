import "./style.css";
import "./pages/catalog.css";
import "./home.css";
import { navigateHomeLocale } from "./lib/home-locale";
import { mountSiteControls } from "./lib/site-controls";
import { mountPropShelves } from "./lib/assets/prop-shelf";
import { redirectLegacyEffects } from "./lib/effects-routes";
import { mountSfxPlayers } from "./lib/sfx-player";
import { mountHoverPreviews } from "./lib/hover-preview";

function redirectBookmark(): boolean {
  return redirectLegacyEffects(location);
}

if (!redirectBookmark()) {
  mountHoverPreviews();
  const header = document.querySelector<HTMLElement>("header.head");
  if (header) mountSiteControls(header, next => {
    if (next !== document.documentElement.lang) navigateHomeLocale(next);
  });
  const home = document.querySelector<HTMLElement>(".home-page");
  const stage = home?.querySelector<HTMLElement>("[data-hero-preview]");
  if (home && stage) {
    mountPropShelves(home);
    mountSfxPlayers(home);
    const poster = stage.querySelector("img")!;
    const start = () => void import("./hero-preview").then(({ mountHeroPreview }) => mountHeroPreview(stage))
      .catch(() => { /* The static poster and editor link remain available. */ });
    const defer = () => requestAnimationFrame(() => requestAnimationFrame(start));
    if (poster.complete) defer();
    else {
      poster.addEventListener("load", defer, { once: true });
      poster.addEventListener("error", defer, { once: true });
    }

    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const hover = matchMedia("(hover: hover) and (pointer: fine)");
    for (const card of home.querySelectorAll<HTMLElement>("[data-shelf-preview]")) {
      const image = card.querySelector<HTMLImageElement>("[data-motion]")!;
      const play = () => {
        if (motion.matches) image.src = image.dataset.motion!;
      };
      const stop = () => {
        if (!motion.matches || (!card.matches(":focus-visible") && !(hover.matches && card.matches(":hover")))) {
          image.removeAttribute("src");
        }
      };
      card.addEventListener("pointerenter", () => { if (hover.matches) play(); });
      card.addEventListener("focus", play);
      card.addEventListener("pointerleave", stop);
      card.addEventListener("blur", stop);
      motion.addEventListener("change", stop);
    }
  }
}
window.addEventListener("hashchange", redirectBookmark);
window.addEventListener("popstate", redirectBookmark);
