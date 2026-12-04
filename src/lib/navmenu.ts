import { isEffectLanding } from "./effect-landing";
import { getLocale, onLocaleChange, t, LOCALES, setLocale } from "./i18n";
import { renderSiteFooter } from "./site-footer";
import { renderSiteHeader } from "./site-header";
import { mountSiteControls } from "./site-controls";

function syncSiteFooter(locale: string): void {
  if (typeof document.querySelectorAll !== "function") return;
  const footers = Array.from(document.querySelectorAll<HTMLElement>("footer")).filter(
    (f) => f && f.tagName === "FOOTER" && f.id !== "audio-footer" && !f.classList.contains("envelope-footer"),
  );
  const target = footers[footers.length - 1];
  if (!target) return;
  const html = renderSiteFooter(locale, t);
  const existing = target.querySelector<HTMLElement>("[data-site-footer]");
  if (existing) {
    existing.outerHTML = html;
  } else if (typeof target.insertAdjacentHTML === "function") {
    target.insertAdjacentHTML("beforeend", html);
  }
}

/** One site header, shared by every entry point. */
export function mountToolsMenu(): void {
  const found = document.querySelector<HTMLElement>("header.head");
  if (!found) return;
  const header = found;

  function render(): void {
    const l = getLocale();
    let path = location.pathname.replace(/^\/(zh|ja|ko|es)(?=\/|$)/, "") || "/";
    if (path !== "/" && !path.endsWith("/")) path += "/";
    const effects = path === "/effects/" || isEffectLanding(path);
    header.innerHTML = renderSiteHeader(l, path, t, LOCALES, { effects });

    document.querySelectorAll(".crumb").forEach((el) => {
      (el as HTMLElement).hidden = true;
    });

    syncSiteFooter(l);
  }

  render();
  onLocaleChange(render);
  window.addEventListener("hashchange", render);
  window.addEventListener("popstate", render);
  mountSiteControls(header, next => setLocale(next as ReturnType<typeof getLocale>));
}
