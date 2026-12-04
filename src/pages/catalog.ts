import "../style.css";
import "./catalog.css";
import "./sfx-library.css";
import { mountToolsMenu } from "../lib/navmenu";
import { mountPropCards } from "../lib/assets/prop-cards";
import { mountSfxPlayers, stopHiddenSfx } from "../lib/sfx-player";

mountToolsMenu();
mountPropCards();
mountSfxPlayers();
const filters = document.querySelector<HTMLElement>(".catalog-filters");
const cards = [...document.querySelectorAll<HTMLElement>("[data-asset-category]")];
if (filters) {
  filters.hidden = false;
  const buttons = [...filters.querySelectorAll<HTMLButtonElement>("button")];
  function select(button: HTMLButtonElement): void {
    const category = button.dataset.filter;
    for (const option of buttons) option.setAttribute("aria-pressed", String(option === button));
    for (const card of cards) {
      card.hidden = category !== "all" && card.dataset.assetCategory !== category;
      if (card.hidden) card.querySelector("audio")?.pause();
    }
  }
  for (const button of buttons) button.addEventListener("click", () => select(button));
  const requested = new URLSearchParams(location.search).get("type");
  const initial = buttons.find(button => button.dataset.filter === requested);
  if (initial) select(initial);
}

const library = document.querySelector<HTMLElement>("[data-sfx-library]");
if (library) {
  const soundCards = [...library.querySelectorAll<HTMLElement>("[data-sfx-card]")];
  const chips = [...library.querySelectorAll<HTMLButtonElement>("[data-sfx-filter]")];
  const search = library.querySelector<HTMLInputElement>("[data-sfx-search]")!;
  const count = library.querySelector<HTMLElement>("[data-sfx-count]")!;
  const empty = library.querySelector<HTMLElement>("[data-sfx-empty]")!;
  const locale = document.documentElement.lang;
  const format = new Intl.NumberFormat(locale);
  const normalize = (value: string) => value.toLocaleLowerCase(locale).normalize("NFD").replace(/\p{M}/gu, "");
  const searchLabels = soundCards.map(card => normalize(card.dataset.search!));
  let category = "all";
  let style = "any-style";
  function apply(): void {
    const words = normalize(search.value.trim()).split(/\s+/);
    let shown = 0;
    for (const [index, card] of soundCards.entries()) {
      const match = (category === "all" || category === card.dataset.category)
        && (style === "any-style" || style === card.dataset.style)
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
      if (["any-style", "retro", "hybrid"].includes(filter)) style = filter;
      else category = filter;
      apply();
    });
  }
}
