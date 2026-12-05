// R11 hover previews. A card opts in with `data-hover-preview="kind:slug"` on the card itself and
// `data-hover-stage` on its fixed-ratio media box, which the canvas overlays (scenes: src/hover/).
// Where a card's own markup has to stay exactly as it is, both go on the media box instead, and
// the link or article around it is taken to be the card.
//
// This entry is all a page loads up front: it decides which single card is engaged — mouse entry
// on a precise pointer, or keyboard focus — and fetches the engine the first time one is. A page
// where nothing is hovered schedules no animation frame and downloads no engine.

type Engine = typeof import("../hover/engine.mjs");
interface Engagement { hover: boolean; focus: boolean }

const engaged = new WeakMap<HTMLElement, Engagement>();
const fine = matchMedia("(hover: hover) and (pointer: fine)");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let current: HTMLElement | null = null;
let engine: Engine | null = null;
let loading: Promise<void> | null = null;
let listening = false;
let tapped = -Infinity;

function load(): Promise<void> {
  return (loading ??= import("../hover/engine.mjs").then(
    module => { engine = module; },
    () => { /* offline or blocked: the static preview stays */ },
  ));
}

function holds(card: HTMLElement): boolean {
  const state = engaged.get(card);
  return Boolean(state?.hover || state?.focus);
}

function update(card: HTMLElement): void {
  const on = holds(card);
  if (on && current === card) return;
  current?.setAttribute("data-hover-state", "off");
  if (!on) {
    current = null;
    engine?.setActive(null);
    return;
  }
  current = card;
  card.setAttribute("data-hover-state", "on");
  // reduced motion: the border and the status dot only — no loop starts and no engine is fetched
  if (reduce.matches) return;
  void load().then(() => engine?.setActive(current));
}

/** The pointer or focus may have left while the page could not deliver the event. */
function revalidate(): void {
  const card = current;
  if (!card) return;
  if (engaged.get(card)?.hover && !card.matches(":hover")) engaged.get(card)!.hover = false;
  update(card);
}

export function mountHoverPreviews(root: ParentNode = document): void {
  for (const mark of root.querySelectorAll<HTMLElement>("[data-hover-preview]")) {
    const card = mark.closest<HTMLElement>("a, article") ?? mark;
    if (engaged.has(card)) continue;
    engaged.set(card, { hover: false, focus: false });
    card.addEventListener("pointerenter", event => {
      if (!fine.matches || event.pointerType === "touch") return; // a tap is not a hover
      engaged.get(card)!.hover = true;
      update(card);
    });
    card.addEventListener("pointerleave", () => {
      engaged.get(card)!.hover = false;
      update(card);
    });
    card.addEventListener("pointerdown", event => {
      if (event.pointerType && event.pointerType !== "mouse") tapped = performance.now();
    });
    card.addEventListener("focusin", () => {
      if (performance.now() - tapped < 800) return; // focus from a tap on a touch screen: let the link be a link
      engaged.get(card)!.focus = true;
      update(card);
    });
    card.addEventListener("focusout", event => {
      if (card.contains(event.relatedTarget as Node | null)) return;
      engaged.get(card)!.focus = false;
      update(card);
    });
  }
  if (listening) return;
  listening = true;
  document.addEventListener("visibilitychange", () => { if (!document.hidden) revalidate(); });
  window.addEventListener("focus", revalidate);
  window.addEventListener("blur", () => {
    for (const card of root.querySelectorAll<HTMLElement>('[data-hover-state="on"]')) {
      const state = engaged.get(card);
      if (state?.focus) state.focus = false;
      update(card);
    }
  });
  reduce.addEventListener("change", () => {
    if (reduce.matches) engine?.setActive(null);
    else if (current) void load().then(() => engine?.setActive(current));
  });
}
