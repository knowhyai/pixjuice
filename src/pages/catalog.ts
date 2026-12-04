import "../style.css";
import "./catalog.css";
import { t } from "../lib/i18n";
import { mountToolsMenu } from "../lib/navmenu";
import { mountPropCards } from "../lib/assets/prop-cards";

mountToolsMenu();
mountPropCards();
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

let activePreview: HTMLAudioElement | undefined;
for (const sample of document.querySelectorAll(".catalog-sample")) {
  const button = sample.querySelector<HTMLButtonElement>("button")!;
  const audio = sample.querySelector<HTMLAudioElement>("audio")!;
  const status = sample.querySelector<HTMLElement>(".catalog-audio-error")!;
  const markPaused = () => button.setAttribute("aria-pressed", "false");
  audio.addEventListener("play", () => button.setAttribute("aria-pressed", "true"));
  audio.addEventListener("pause", markPaused);
  audio.addEventListener("ended", markPaused);
  button.addEventListener("click", async () => {
    status.textContent = "";
    if (!audio.paused) {
      audio.pause();
      return;
    }
    activePreview?.pause();
    activePreview = audio;
    try {
      await audio.play();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        markPaused();
        status.textContent = t("r2.audioFailed");
      }
    }
  });
}
