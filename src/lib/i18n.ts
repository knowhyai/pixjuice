import "../templates/gacha/strings.js";
import "../templates/settlement/strings.js";
// Tiny homemade i18n: nested dictionaries, English as the source of truth and the fallback
// for every missing key. No runtime dependency, no URL routing — the canonical URLs stay
// English (SEO), and a language pick only swaps visible text for that session.

import { r3Text } from "../data/r3-ui";
import { vfxText } from "../vfx-gen/copy";
import { r2Text } from "../data/r2-copy";
import EN, { type Dict } from "./locales/en";
import ZH from "./locales/zh";
import JA from "./locales/ja";
import KO from "./locales/ko";
import ES from "./locales/es";
import fxZh from "./locales/fx-zh.json";
import fxFa from "./locales/fx-ja.json";
import fxKo from "./locales/fx-ko.json";
import fxEs from "./locales/fx-es.json";

export type Locale = "en" | "zh" | "ja" | "ko" | "es";

import { SITE_LOCALES as LOCALES } from "./site-header";

export { LOCALES };

const DICTS: Record<Locale, Partial<Dict>> = { en: EN, zh: ZH, ja: JA, ko: KO, es: ES };

/** Generated effect-name/description dictionaries (may be partial — English covers the gaps). */
type FxEntry = { n: string; d: string };
const FX: Partial<Record<Locale, Record<string, FxEntry>>> = {
  zh: fxZh as Record<string, FxEntry>,
  ja: fxFa as Record<string, FxEntry>,
  ko: fxKo as Record<string, FxEntry>,
  es: fxEs as Record<string, FxEntry>,
};

const STORAGE_KEY = "pixjuice-lang";
const PREFIXED_PAGES = /^\/(templates|tools|unity-pixel-art-vfx|godot-pixel-art-vfx|phaser-pixel-art-vfx|pixel-art-explosion-sprites|damage-numbers|dash-ghost|free-assets|free-resources|free-icons|feel|game-feel|effects|credits|vfx-generator|editor|text-fit|audio-envelope|camera-shake|audio-scenes|weapon-switch|reload|typewriter|about|privacy|terms|contact)(\/|$)/;

function detect(): Locale {
  const prefix = location.pathname.split("/")[1];
  if (["zh", "ja", "ko", "es"].includes(prefix)) return prefix as Locale;
  if (location.pathname === "/" || PREFIXED_PAGES.test(location.pathname)) return "en";
  if (location.pathname === "/sprite-sheet/" || location.pathname === "/pixel-art-upscaler/") {
    const query = new URLSearchParams(location.search);
    const language = LOCALES.find(({ code }) => code === query.get("handoff-lang"));
    if (query.has("handoff") && language) return language.code;
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && saved in DICTS) return saved as Locale;
  } catch {
    /* private mode etc. — fall through to the browser language */
  }
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const l of langs) {
    const head = (l ?? "").toLowerCase().split("-")[0];
    if (head === "zh" || head === "ja" || head === "ko" || head === "es") return head;
  }
  return "en";
}

let locale: Locale = detect();

// Raw HTML ships lang="en" for crawlers; once JS runs with a non-English session language,
// correct the attribute so screen readers match what's on screen.
if (locale !== "en") document.documentElement.lang = locale;

export function getLocale(): Locale {
  return locale;
}

function lookup(dict: unknown, path: string[]): unknown {
  let node: unknown = dict;
  for (const seg of path) {
    if (node && typeof node === "object" && seg in (node as Record<string, unknown>))
      node = (node as Record<string, unknown>)[seg];
    else return undefined;
  }
  return node;
}

/** Translate a dotted key ("ed.pause") with {var} substitution; falls back to English, then
 *  to the key's last segment — a raw dotted path can never leak into the UI. */
export function t(key: string, vars?: Record<string, string | number>): string {
  const path = key.split(".");
  let str = (key.startsWith("vfx.") ? vfxText(locale, key.slice(4)) : undefined) ?? (key.startsWith("r2.") ? r2Text(locale, key.slice(3)) : undefined) ?? (key.startsWith("r3.") ? r3Text(locale, key.slice(3)) : undefined) ?? window.PixStrings[locale]?.[key] ?? lookup(DICTS[locale], path) ?? lookup(EN, path);
  if (typeof str !== "string") str = path[path.length - 1];
  if (vars)
    for (const [k, v] of Object.entries(vars)) str = (str as string).replaceAll(`{${k}}`, String(v));
  return str as string;
}

/** Localized display name / description for an effect (English when not generated). */
export function fxName(fx: { id: string; name: string }): string {
  return FX[locale]?.[fx.id]?.n ?? fx.name;
}
export function fxDesc(fx: { id: string; meta: { desc?: string } }): string {
  return FX[locale]?.[fx.id]?.d ?? fx.meta.desc ?? "";
}

type Listener = () => void;
const listeners = new Set<Listener>();

/** Register a callback that re-renders page-level text when the locale changes. */
export function onLocaleChange(fn: Listener): void {
  listeners.add(fn);
}

/** Pages that exist in fewer languages than the picker offers can send the other picks somewhere
 *  useful instead of a 404: return a URL to go to, or null to keep the default behaviour. */
let localeFallback: ((next: Locale) => string | null) | null = null;
export function setLocaleFallback(fn: (next: Locale) => string | null): void {
  localeFallback = fn;
}

/** Navigate localized pages, preserving the query and hash, or translate in place. */
export function setLocale(next: Locale): void {
  if (!(next in DICTS) || next === locale) return;
  const fallback = localeFallback?.(next);
  if (fallback) {
    location.assign(fallback);
    return;
  }
  const path = location.pathname.replace(/^\/(zh|ja|ko|es)(?=\/)/, "");
  if (path === "/") {
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* Navigation still works with storage disabled. */
    }
    location.assign((next === "en" ? "" : "/" + next) + path + location.search + location.hash);
    return;
  }
  if (PREFIXED_PAGES.test(path)) {
    location.assign((next === "en" ? "" : "/" + next) + path + location.search + location.hash);
    return;
  }
  locale = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* can't persist — this session only */
  }
  document.documentElement.lang = next;
  applyStaticText(document);
  for (const fn of listeners) fn();
}

/**
 * Apply translations to static markup: elements carry
 *   data-i18n="key"        → textContent
 *   data-i18n-html="key"   → innerHTML (keys whose English contains markup/links)
 *   data-i18n-ph="key"     → placeholder
 *   data-i18n-title="key"  → title (tooltip)
 *   data-i18n-aria="key"   → aria-label
 * Safe to call repeatedly (initial paint + every language switch).
 */
export function applyStaticText(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>("[data-i18n]").forEach((e) => {
    let vars: Record<string, string | number> | undefined;
    try { vars = JSON.parse(e.dataset.i18nVars || "null") ?? undefined; } catch { /* static text */ }
    e.textContent = t(e.dataset.i18n!, vars);
  });
  root.querySelectorAll<HTMLElement>("[data-i18n-html]").forEach((e) => {
    e.innerHTML = t(e.dataset.i18nHtml!);
    if (locale === "en") return;
    for (const link of e.querySelectorAll<HTMLAnchorElement>('a[href^="/"]')) {
      const href = link.getAttribute("href")!;
      const path = href.split(/[?#]/, 1)[0];
      if (path === "/" || PREFIXED_PAGES.test(path)) {
        link.setAttribute("href", `/${locale}${href}`);
      }
    }
  });
  root.querySelectorAll<HTMLElement>("[data-i18n-ph]").forEach((e) => {
    e.setAttribute("placeholder", t(e.dataset.i18nPh!));
  });
  root.querySelectorAll<HTMLElement>("[data-i18n-title]").forEach((e) => {
    e.setAttribute("title", t(e.dataset.i18nTitle!));
  });
  root.querySelectorAll<HTMLElement>("[data-i18n-aria]").forEach((e) => {
    e.setAttribute("aria-label", t(e.dataset.i18nAria!));
  });
  root.querySelectorAll<HTMLImageElement>("img[data-i18n-alt]").forEach((img) => {
    img.setAttribute("alt", t(img.dataset.i18nAlt!));
  });
  // per-locale link targets, e.g. an effect landing page (en + zh) vs. the localized editor
  root.querySelectorAll<HTMLElement>("[data-i18n-href]").forEach((e) => {
    e.setAttribute("href", t(e.dataset.i18nHref!));
  });
  root.querySelectorAll<HTMLImageElement>("img[data-preview]").forEach((img) => {
    const name = img.dataset.preview;
    if (!name) return;
    const lang = locale === "zh" ? "zh" : "en";
    const next = `/previews/${lang}/${name}.jpg`;
    if (img.getAttribute("src") !== next) img.src = next;
  });
}


/** Wire the header's <select id="lang"> (present on every page's raw HTML, English-default). */
export function mountLangSwitcher(): void {
  const sel = document.querySelector<HTMLSelectElement>("#lang");
  if (!sel || sel.dataset.sharedLang) return;
  sel.value = locale;
  sel.setAttribute("aria-label", t("lang.aria"));
  sel.addEventListener("change", () => setLocale(sel.value as Locale));
  onLocaleChange(() => {
    sel.value = locale;
    sel.setAttribute("aria-label", t("lang.aria"));
  });
}
