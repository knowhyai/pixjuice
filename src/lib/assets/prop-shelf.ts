import { defaultGameView, gameViews, viewSizes } from "./game-views.mjs";
import { mountPropCards } from "./prop-cards";
import type { mountPropOrbit } from "./prop-orbit";

type Orbit = NonNullable<Awaited<ReturnType<typeof mountPropOrbit>>>;

export function mountPropShelves(root: ParentNode = document) {
  const shelves = [...root.querySelectorAll<HTMLElement>("[data-prop-shelf]")].map(mountShelf);
  return () => shelves.forEach(updateVisibility => updateVisibility());
}

function mountShelf(shelf: HTMLElement) {
  const params = new URLSearchParams(location.search);
  const modes = [...shelf.querySelectorAll<HTMLButtonElement>("[data-prop-mode]")];
  const views = [...shelf.querySelectorAll<HTMLButtonElement>("[data-prop-view]")];
  const styles = [...shelf.querySelectorAll<HTMLButtonElement>("[data-prop-size]")];
  const exit = shelf.querySelector<HTMLButtonElement>("[data-prop-shelf-exit]")!;
  const cards = [...shelf.querySelectorAll<HTMLElement>(".prop-card")].map(card => ({
    card,
    images: JSON.parse(card.dataset.propImages ?? "{}") as Record<string, string[]>,
    model: card.querySelector<HTMLImageElement>(".prop-card-model")!,
    sprite: card.querySelector<HTMLImageElement>(".prop-card-sprite")!,
    quick: card.querySelector<HTMLButtonElement>(".prop-card-switch")!,
    override: undefined as number | undefined,
  }));

  let mode = params.get("propMode") === "3d" ? "3d" : "2d";
  let view = gameViews.find(item => item.id === params.get("propView")) ?? defaultGameView;
  let size = 256;
  let active: { card: HTMLElement; close: (focus?: boolean) => void; orbit?: Orbit } | undefined;

  function refreshImages() {
    for (const item of cards) {
      const paths = item.images[view.id];
      const selected = mode === "2d" ? item.override ?? size : 256;
      // The legacy per-card button and hover use the same 64px image as the style picker.
      const overlay = selected === 64 && size !== 64;
      if (paths) {
        const source = paths[viewSizes.indexOf(overlay ? 256 : selected)];
        if (item.model.getAttribute("src") !== source) item.model.src = source;
        if (item.sprite.getAttribute("src") !== paths[1]) item.sprite.src = paths[1];
      }
      item.card.classList.toggle("is-pixel", mode === "2d" && (overlay || (!paths && selected === 64)));
      item.card.classList.toggle("can-hover-pixel", mode === "2d" && selected === 256);
      item.model.classList.toggle("is-pixel", Boolean(paths) && !overlay && selected !== 256);
      item.quick.setAttribute("aria-pressed", String(selected === 64));
    }
  }

  function applyMode() {
    shelf.dataset.mode = mode;
    for (const button of modes) {
      const selected = button.dataset.propMode === mode;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
      document.getElementById(button.getAttribute("aria-controls")!)!.inert = !selected;
    }
    if (mode === "2d") {
      for (const status of shelf.querySelectorAll(".prop-card-status:not(:empty)")) status.textContent = "";
    }
    refreshImages();
  }

  function saveSelection() {
    const url = new URL(location.href);
    if (mode === "3d") url.searchParams.set("propMode", mode);
    else url.searchParams.delete("propMode");
    if (view !== defaultGameView) url.searchParams.set("propView", view.id);
    else url.searchParams.delete("propView");
    history.replaceState(history.state, "", url);
  }

  for (const button of modes) button.addEventListener("click", () => {
    if (mode === button.dataset.propMode) return;
    active?.close();
    mode = button.dataset.propMode!;
    applyMode();
    saveSelection();
  });
  for (const button of views) button.addEventListener("click", () => {
    view = gameViews.find(item => item.id === button.dataset.propView)!;
    selectPressed(views, button);
    refreshImages();
    saveSelection();
  });
  for (const button of styles) button.addEventListener("click", () => {
    size = Number(button.dataset.propSize);
    for (const item of cards) item.override = undefined;
    selectPressed(styles, button);
    refreshImages();
  });
  for (const buttons of [modes, views, styles]) {
    for (const [index, button] of buttons.entries()) button.addEventListener("keydown", event => {
      const step = ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1;
      let target;
      if (event.key === "Home") target = buttons[0];
      else if (event.key === "End") target = buttons.at(-1)!;
      else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        target = buttons[(index + step + buttons.length) % buttons.length];
      } else return;
      event.preventDefault();
      target.focus();
      target.click();
    });
  }

  mountPropCards(shelf, (button, pressed) => {
    const item = cards.find(item => item.quick === button)!;
    item.override = pressed ? 64 : size === 64 ? 256 : undefined;
    refreshImages();
  });

  for (const { card } of cards) {
    const open = card.querySelector<HTMLButtonElement>("[data-prop-orbit]");
    if (!open) continue;
    const stage = open.parentElement!;
    const host = stage.querySelector<HTMLElement>("[data-prop-viewport]")!;
    const status = stage.querySelector<HTMLElement>(".prop-card-status")!;
    const controls = stage.querySelector<HTMLElement>("[data-prop-controls]")!;
    const reset = controls.querySelector<HTMLButtonElement>("[data-prop-reset]")!;
    const closeButton = controls.querySelector<HTMLButtonElement>("[data-prop-close]")!;
    open.addEventListener("click", async () => {
      if (mode !== "3d" || card.hidden) return;
      active?.close();
      const abort = new AbortController();
      const close = (focus = false) => {
        abort.abort();
        active = undefined;
        status.textContent = "";
        stage.dataset.orbitState = "";
        controls.hidden = host.hidden = true;
        reset.disabled = exit.disabled = true;
        open.hidden = false;
        if (focus) open.focus({ preventScroll: true });
      };

      const current: NonNullable<typeof active> = { card, close };
      active = current;
      stage.dataset.orbitState = "loading";
      status.textContent = status.dataset.loading!;
      open.hidden = true;
      controls.hidden = host.hidden = exit.disabled = false;
      // Move focus off the hidden trigger during the load and onto the canvas when ready.
      closeButton.focus({ preventScroll: true });
      function failed() {
        const restoreFocus = stage.contains(document.activeElement);
        close(restoreFocus);
        status.textContent = status.dataset.error!;
      }
      try {
        const { mountPropOrbit } = await import("./prop-orbit");
        if (abort.signal.aborted) return;
        const orbit = await mountPropOrbit(host, stage.dataset.shelfModel!, card.dataset.propId!, view, abort.signal, failed);
        if (!orbit || abort.signal.aborted) return;
        current.orbit = orbit;
        stage.dataset.orbitState = "ready";
        status.textContent = "";
        reset.disabled = false;
        if (document.activeElement === closeButton) orbit.canvas.focus({ preventScroll: true });
      } catch {
        if (!abort.signal.aborted) failed();
      }
    });
    reset.addEventListener("click", () => active?.orbit?.reset());
    closeButton.addEventListener("click", () => active?.close(true));
  }
  exit.addEventListener("click", () => active?.close(true));
  shelf.addEventListener("keydown", event => {
    if (event.key === "Escape" && active) {
      event.preventDefault();
      active.close(true);
    }
  });
  window.addEventListener("pagehide", () => active?.close());
  selectPressed(views, views.find(button => button.dataset.propView === view.id)!);
  applyMode();

  return () => {
    shelf.hidden = cards.every(({ card }) => card.hidden);
    if (active?.card.hidden) active.close();
  };
}

function selectPressed(buttons: HTMLButtonElement[], selected: HTMLButtonElement) {
  for (const button of buttons) button.setAttribute("aria-pressed", String(button === selected));
}
