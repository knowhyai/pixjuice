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

  function render(): void {
    const l = getLocale();
    let path = location.pathname.replace(/^\/(zh|ja|ko|es)(?=\/|$)/, "") || "/";
    if (path !== "/" && !path.endsWith("/")) path += "/";
    const effects = path === "/effects/" || isEffectLanding(path);
    header.innerHTML = renderSiteHeader(l, path, t, LOCALES, { effects });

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
    document.querySelectorAll(".crumb").forEach((el) => {
      (el as HTMLElement).hidden = true;
    });

    syncSiteFooter(l);
  }

  render();
  onLocaleChange(render);
  window.addEventListener("hashchange", render);
  window.addEventListener("popstate", render);
  const desktopHover = matchMedia("(min-width: 901px) and (hover: hover) and (pointer: fine)");
  const menus = () => Array.from(header.querySelectorAll<HTMLDetailsElement>("[data-channel]"));
  let pinned: HTMLDetailsElement | undefined;
  function showMenu(next?: HTMLDetailsElement): void {
    for (const menu of menus()) menu.open = menu === next;
    if (pinned !== next) pinned = undefined;
  }
  function closeNavigation(): boolean {
    const toggle = header.querySelector(".nav-toggle");
    const expanded = toggle?.getAttribute("aria-expanded") === "true";
    toggle?.setAttribute("aria-expanded", "false");
    showMenu();
    return expanded;
  }
  header.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const toggle = target.closest(".nav-toggle");
    if (toggle) {
      if (!closeNavigation()) toggle.setAttribute("aria-expanded", "true");
      return;
    }
    const summary = target.closest("summary");
    const menu = summary?.parentElement as HTMLDetailsElement | undefined;
    if (!menu?.hasAttribute("data-channel")) return;
    event.preventDefault();
    const close = menu.open && (pinned === menu || !desktopHover.matches || event.detail === 0);
    showMenu(close ? undefined : menu);
    if (!close) pinned = menu;
  });
  header.addEventListener("pointerover", (event) => {
    if (!desktopHover.matches || event.pointerType !== "mouse") return;
    const menu = (event.target as HTMLElement).closest<HTMLDetailsElement>("[data-channel]");
    if (menu && !menu.open) showMenu(menu);
  });
  header.addEventListener("pointerout", (event) => {
    if (!desktopHover.matches || event.pointerType !== "mouse") return;
    const menu = (event.target as HTMLElement).closest<HTMLDetailsElement>("[data-channel]");
    if (menu && menu !== pinned && !menu.contains(event.relatedTarget as Node) && !menu.contains(document.activeElement)) {
      showMenu();
    }
  });
  header.addEventListener("focusout", (event) => {
    const channels = header.querySelector(".nav-channels");
    if (channels?.contains(event.target as Node) && !channels.contains(event.relatedTarget as Node)) closeNavigation();
  });
  desktopHover.addEventListener("change", closeNavigation);
  document.addEventListener("click", (event) => {
    if (!(event.target as HTMLElement).closest(".nav-channels, .nav-toggle")) closeNavigation();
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
      const menu = menus().find(menu => menu.open);
      if (menu) {
        showMenu();
        menu.querySelector("summary")?.focus();
      } else if (closeNavigation()) {
        header.querySelector<HTMLButtonElement>(".nav-toggle")?.focus();
      }
    }
  });
}
