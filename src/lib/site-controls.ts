import { copyText } from "./clipboard";
import { initAnalytics } from "./analytics";

/** Hydrate the shared header, whether it came from HTML or the runtime renderer. */
export function mountSiteControls(header: HTMLElement, changeLocale: (next: string) => void): void {
  initAnalytics();
  for (const button of document.querySelectorAll<HTMLButtonElement>(".code-panel [data-copy-code]")) {
    const panel = button.closest(".code-panel")!;
    // resolved per click: a tabbed panel copies whichever snippet is on screen
    const shownCode = () =>
      panel.querySelector<HTMLElement>('[role="tabpanel"]:not([data-off]) code') ?? panel.querySelector<HTMLElement>("code")!;
    const status = panel.querySelector<HTMLElement>(".code-panel-status")!;
    let resetTimer = 0;
    button.addEventListener("click", async () => {
      clearTimeout(resetTimer);
      const code = shownCode();
      const result = await copyText(code.textContent ?? "", code);
      button.toggleAttribute("data-copy-success", result !== "manual");
      status.textContent = (result === "manual" ? button.dataset.manual : button.dataset.copied) ?? "";
      status.classList.toggle("visually-hidden", result !== "manual");
      resetTimer = window.setTimeout(() => {
        button.removeAttribute("data-copy-success");
        status.textContent = "";
      }, 3000);
    });
  }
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

  const search = () => void import("./quick-search").then(module => module.openQuickSearch());
  header.addEventListener("change", event => {
    const picker = event.target as HTMLSelectElement;
    if (picker.id === "lang") changeLocale(picker.value);
  });
  const desktopHover = matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)");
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
    if (target.closest(".cmdk-trigger")) {
      search();
      return;
    }
    if (target.closest(".theme-toggle")) {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      try {
        localStorage.setItem("pixjuice-theme", next);
      } catch {
        /* private mode */
      }
      document.documentElement.dataset.theme = next;
      return;
    }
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
      search();
      return;
    }
    const tag = (e.target as HTMLElement)?.tagName ?? "";
    const editable = /^(INPUT|TEXTAREA|SELECT)$/i.test(tag) || Boolean((e.target as HTMLElement)?.isContentEditable);
    if (e.key === "/" && !editable && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const cleanPath = location.pathname.replace(/^\/(zh|ja|ko|es)(?=\/|$)/, "") || "/";
      if (!cleanPath.startsWith("/effects")) {
        e.preventDefault();
        search();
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
