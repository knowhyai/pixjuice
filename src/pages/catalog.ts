import { mountStudio } from "../lib/sfx-studio";
import "../style.css";
import "./catalog.css";
import "./sfx-library.css";
import { getCatalogSelection, matchesAssetFilters, modelCategories } from "../lib/assets/prop-formats.mjs";
import { mountToolsMenu } from "../lib/navmenu";
import { mountPropShelves } from "../lib/assets/prop-shelf";
import { mountSfxPlayers, stopHiddenSfx } from "../lib/sfx-player";
import { mountHoverPreviews } from "../lib/hover-preview";

mountToolsMenu();
mountHoverPreviews();
const updatePropVisibility = mountPropShelves();
mountSfxPlayers();
const tabs = [...document.querySelectorAll<HTMLButtonElement>("[data-filter]")];
const formats = [...document.querySelectorAll<HTMLButtonElement>("[data-format-filter]")];
const kinds = [...document.querySelectorAll<HTMLButtonElement>("[data-kind-filter]")];
const formatBar = document.querySelector<HTMLElement>("[data-catalog-formats]");
const filterToggle = document.querySelector<HTMLButtonElement>("[data-catalog-filter-toggle]");
const cards = [...document.querySelectorAll<HTMLElement>("[data-asset-category]")].map(element => ({
  element,
  category: element.dataset.assetCategory,
  formats: element.dataset.assetFormats?.split(" ") ?? [],
  kind: element.dataset.assetKind,
}));
if (tabs.length || formats.length) {
  let { category, format, kind } = getCatalogSelection(tabs, formats, kinds, new URLSearchParams(location.search));

  function syncUrl() {
    const url = new URL(location.href);
    const showFormats = category === "all" || modelCategories.includes(category);
    if (tabs.length && category !== "all") url.searchParams.set("type", category);
    else url.searchParams.delete("type");
    if (showFormats && format !== "all") url.searchParams.set("format", format);
    else url.searchParams.delete("format");
    if (showFormats && kind !== "all") url.searchParams.set("kind", kind);
    else url.searchParams.delete("kind");
    history.replaceState(history.state, "", url);
  }

  function apply() {
    const showFormats = category === "all" || modelCategories.includes(category);
    if (formatBar) formatBar.hidden = !showFormats;
    if (filterToggle) {
      filterToggle.hidden = !showFormats;
      filterToggle.dataset.active = String(showFormats && (format !== "all" || kind !== "all"));
    }
    for (const [buttons, key, selected] of [
      [tabs, "filter", category], [formats, "formatFilter", format], [kinds, "kindFilter", kind],
    ] as const) {
      for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset[key] === selected));
    }
    for (const card of cards) {
      const visible = matchesAssetFilters(card, { category, format: showFormats ? format : "all", kind: showFormats ? kind : "all" });
      if (!visible && !card.element.hidden) stopHiddenSfx(card.element);
      card.element.hidden = !visible;
    }
    updatePropVisibility();
  }

  filterToggle?.addEventListener("click", () => {
    const open = filterToggle.getAttribute("aria-expanded") === "true";
    filterToggle.setAttribute("aria-expanded", String(!open));
  });
  for (const button of tabs) button.addEventListener("click", () => {
    category = button.dataset.filter!;
    kind = "all";
    if (category === "all") format = "all";
    apply();
    syncUrl();
  });
  for (const button of formats) button.addEventListener("click", () => {
    format = button.dataset.formatFilter!;
    apply();
    syncUrl();
  });
  for (const button of kinds) button.addEventListener("click", () => {
    kind = button.dataset.kindFilter!;
    apply();
    syncUrl();
  });
  window.addEventListener("popstate", () => {
    ({ category, format, kind } = getCatalogSelection(tabs, formats, kinds, new URLSearchParams(location.search)));
    apply();
  });
  apply();
}

const library = document.querySelector<HTMLElement>("[data-sfx-library]");
if (library) {
  mountStudio(library);
  const soundCards = [...library.querySelectorAll<HTMLElement>("[data-sfx-card]")];
  const chips = [...library.querySelectorAll<HTMLButtonElement>("[data-sfx-filter]")];
  const search = library.querySelector<HTMLInputElement>("[data-sfx-search]")!;
  const count = library.querySelector<HTMLElement>("[data-sfx-count]")!;
  const empty = library.querySelector<HTMLElement>("[data-sfx-empty]")!;
  const locale = document.documentElement.lang;
  const format = new Intl.NumberFormat(locale);
  const normalize = (value: string) => value.toLocaleLowerCase(locale).normalize("NFD").replace(/\p{M}/gu, "");
  const searchLabels = soundCards.map(card => normalize(card.dataset.search!));
  const styleFilters = new Set(["any-style", "code-dsp", "retro", "hybrid", "realistic"]);
  const validFilters = new Set(chips.map(chip => chip.dataset.sfxFilter!));
  const params = new URLSearchParams(location.search);
  let category = "all";
  let style = "any-style";
  const paramStyle = params.get("style");
  if (paramStyle && styleFilters.has(paramStyle) && validFilters.has(paramStyle)) style = paramStyle;
  function apply(): void {
    const words = normalize(search.value.trim()).split(/\s+/);
    let shown = 0;
    for (const [index, card] of soundCards.entries()) {
      const styleMatch = style === "any-style"
        || (style === "code-dsp" ? card.dataset.origin === "code-dsp" : style === card.dataset.style);
      const match = (category === "all" || category === card.dataset.category)
        && styleMatch
        && words.every(word => searchLabels[index].includes(word));
      if (!match && !card.hidden) stopHiddenSfx(card);
      card.hidden = !match;
      if (match) shown++;
    }
    for (const chip of chips) chip.setAttribute("aria-pressed", String([category, style].includes(chip.dataset.sfxFilter!)));
    count.textContent = count.dataset.template!.replace("{count}", format.format(shown));
    empty.hidden = shown > 0;
  }
  search.disabled = false;
  search.addEventListener("input", apply);
  for (const chip of chips) {
    chip.disabled = false;
    chip.addEventListener("click", () => {
      const filter = chip.dataset.sfxFilter!;
      if (styleFilters.has(filter)) style = filter;
      else category = filter;
      apply();
    });
  }
  if (style !== "any-style") apply();
}
