import { legacyEffectsTarget } from "./effects-routes";
import { isEffectLanding } from "./effect-landing";
import { getLocale, onLocaleChange, t, LOCALES, setLocale } from "./i18n";
import { renderSiteFooter } from "./site-footer";
import { renderSiteHeader } from "./site-header";
import { initAnalytics } from "./analytics";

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
  initAnalytics();

  const found = document.querySelector<HTMLElement>("header.head");
  if (!found) return;
  const header = found;

  const applyTheme = (): void => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("pixjuice-theme");
    } catch {
      /* private mode */
    }
    // Preserve PixelArtVFX's dark pixel-lab aesthetic by default unless the user explicitly toggles light.
    document.documentElement.dataset.theme = saved || "dark";
  };
  applyTheme();
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", applyTheme);

  function updateToolsMenuHeight(details: HTMLDetailsElement): void {
    const menu = details.querySelector<HTMLElement>(".tools-menu");
    if (!menu) return;
    if (!details.open) {
      menu.style.maxHeight = "";
      return;
    }
    if (typeof menu.getBoundingClientRect !== "function" || !Number.isFinite(window.innerHeight)) return;
    const availableHeight = window.innerHeight - menu.getBoundingClientRect().top - 12;
    menu.style.maxHeight = `${Math.max(0, Math.floor(availableHeight))}px`;
  }

  function render(): void {
    const l = getLocale();
    let path = location.pathname.replace(/^\/(zh|ja|ko|es)(?=\/|$)/, "") || "/";
    if (path !== "/" && !path.endsWith("/")) path += "/";
    const atRoot = path === "/";
    // an effect's landing page (/effects/fireball/) sits inside the library, so Effects stays current
    const effects = path === "/effects/" || isEffectLanding(path);
    const editor = path === "/editor/";
    const crumbText = editor ? header.querySelector("#ed-crumb")?.textContent : null;
    const redirecting = atRoot && legacyEffectsTarget(location.pathname, location.search, location.hash) !== null;
    header.innerHTML = renderSiteHeader(l, path, t, LOCALES, { effects, redirecting });

    const crumb = header.querySelector("#ed-crumb");
    if (crumb && crumbText != null) crumb.textContent = crumbText;

    const details = header.querySelector<HTMLDetailsElement>("details.tools");
    details?.addEventListener("toggle", () => updateToolsMenuHeight(details));

    header.querySelector<HTMLButtonElement>(".cmdk-trigger")?.addEventListener("click", () => {
      void import("./quick-search").then((m) => m.openQuickSearch());
    });

    header.querySelector<HTMLButtonElement>(".theme-toggle")!.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      try {
        localStorage.setItem("pixjuice-theme", next);
      } catch {
        /* private mode */
      }
      document.documentElement.dataset.theme = next;
    });
    header.querySelector("select")!.addEventListener("change", (e) => {
      setLocale((e.target as HTMLSelectElement).value as typeof l);
    });
    document.querySelectorAll(".crumb:not(#ed-crumb)").forEach((el) => {
      (el as HTMLElement).hidden = true;
    });

    syncSiteFooter(l);
  }

  render();
  onLocaleChange(render);
  window.addEventListener("hashchange", render);
  window.addEventListener("popstate", render);
  window.addEventListener("resize", () => {
    const details = header.querySelector<HTMLDetailsElement>("details.tools");
    if (details?.open) updateToolsMenuHeight(details);
  });
  document.addEventListener("click", (e) => {
    const menu = header.querySelector("details");
    if (menu && !menu.contains(e.target as Node)) menu.open = false;
  });
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      void import("./quick-search").then((m) => m.openQuickSearch());
      return;
    }
    const tag = (e.target as HTMLElement)?.tagName ?? "";
    const editable = /^(INPUT|TEXTAREA|SELECT)$/i.test(tag) || Boolean((e.target as HTMLElement)?.isContentEditable);
    if (e.key === "/" && !editable && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const cleanPath = location.pathname.replace(/^\/(zh|ja|ko|es)(?=\/|$)/, "") || "/";
      if (!cleanPath.startsWith("/effects")) {
        e.preventDefault();
        void import("./quick-search").then((m) => m.openQuickSearch());
        return;
      }
    }
    if (e.key === "Escape") {
      const menu = header.querySelector("details");
      if (menu) menu.open = false;
    }
  });
}
