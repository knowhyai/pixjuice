// The hover-preview engine: one canvas per hovered card, one running loop per page. The static
// entry (src/lib/hover-preview.ts) imports it the first time a card is engaged, so a page where
// nothing is hovered never downloads — or runs — any of this.
//
// A preview is a scene: `{ size, fps, ui?, draw(ctx, time) }`, a pure function of time. The loop
// redraws only when the scene's frame index changes and is cancelled the moment the card is left,
// the tab hidden or the window resized, so an idle page has no animation frame scheduled at all.
import { loadScene } from "./scenes.mjs";

/**
 * @typedef {object} Scene
 * @property {[number, number]} size backing-store size in pixels
 * @property {number} fps redraw steps per second
 * @property {boolean} [ui] draws real text at the card's own resolution
 * @property {(ctx: CanvasRenderingContext2D, time: number, width: number, height: number) => void} draw
 *
 * @typedef {object} Run
 * @property {HTMLElement} card
 * @property {HTMLCanvasElement} canvas
 * @property {Scene} scene
 * @property {CanvasRenderingContext2D} ctx
 * @property {number} raf
 * @property {number} started
 * @property {number} index
 * @property {number} dpr
 * @property {number} width
 * @property {number} height
 */

const canvases = new WeakMap();
/** A card's preview id: its own mark, or the one on the media box inside it. */
const previewOf = card => card.dataset.hoverPreview ?? card.querySelector("[data-hover-preview]")?.dataset.hoverPreview ?? "";
/** @type {Run | null} */
let run = null;
/** @type {HTMLElement | null} */
let wanted = null;
let ticket = 0;

function canvasFor(card) {
  let canvas = canvases.get(card);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.className = "hover-preview";
    canvas.setAttribute("aria-hidden", "true");
    card.querySelector("[data-hover-stage]")?.appendChild(canvas);
    canvases.set(card, canvas);
  }
  return canvas;
}

function tick(now) {
  const current = run;
  if (!current) return;
  const step = 1000 / current.scene.fps;
  // Never behind what has been drawn: a frame's timestamp is the moment the frame began, which
  // can be earlier than the moment this loop was started in (or resumed at), and a scene must
  // never see a negative or a repeated time.
  const index = Math.max(current.index, Math.floor((now - current.started) / step));
  if (index !== current.index) {
    current.index = index;
    if (current.scene.ui) current.ctx.setTransform(current.dpr, 0, 0, current.dpr, 0, 0);
    current.scene.draw(current.ctx, (index * step) / 1000, current.width, current.height);
  }
  current.raf = requestAnimationFrame(tick);
}

/** Cancel the loop now; the canvas fades back to the static preview through its CSS transition. */
function halt() {
  if (run?.raf) cancelAnimationFrame(run.raf);
  run?.canvas.classList.remove("is-on");
  run = null;
}

function pause() {
  if (run?.raf) cancelAnimationFrame(run.raf);
  if (run) run.raf = 0;
}

function resume() {
  if (!run || run.raf || document.hidden) return;
  const step = 1000 / run.scene.fps;
  run.started = performance.now() - run.index * step;
  run.raf = requestAnimationFrame(tick);
}

/**
 * Play `card`'s preview, or stop everything when passed null. Calling it again with another card
 * stops the previous loop before the next scene loads, so two previews never run at once.
 * @param {HTMLElement | null} card
 */
export function setActive(card) {
  wanted = card;
  const mine = ++ticket;
  halt();
  if (!card) return;
  const stage = card.querySelector("[data-hover-stage]");
  if (!stage) return;
  const width = stage.clientWidth, height = stage.clientHeight;
  if (!width || !height) return; // filtered out or collapsed: leave the static picture
  const canvas = canvasFor(card);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const text = ["b, h2, h3", "p"].map(selector => card.querySelector(selector)?.textContent ?? "").filter(Boolean);
  loadScene(previewOf(card), {
    width, height, dpr, text, lang: document.documentElement.lang, makeCanvas: () => document.createElement("canvas"),
  }).then(scene => {
    if (mine !== ticket) return; // the pointer moved on while this scene was loading
    if (canvas.width !== scene.size[0] || canvas.height !== scene.size[1]) {
      canvas.width = scene.size[0];
      canvas.height = scene.size[1];
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.classList.toggle("hover-preview-ui", Boolean(scene.ui));
    // a card narrower than the stage would drop pixels under nearest-neighbour: let that one filter
    canvas.classList.toggle("hover-preview-fine", !scene.ui && scene.size[0] > width * dpr);
    run = { card, canvas, scene, ctx, raf: 0, started: performance.now(), index: -1, dpr, width, height };
    canvas.classList.add("is-on");
    tick(run.started);
  }, error => {
    // a scene that cannot load leaves the static preview in place. A card asking for a preview
    // that does not exist is a build mistake, and is said out loud; a failed fetch is not.
    if (error instanceof Error && error.message.startsWith("No hover preview")) console.error(error.message);
  });
}

/** The preview that is running (or loading), for tests and for the entry's bookkeeping. */
export function current() {
  return run?.card ?? null;
}

document.addEventListener("visibilitychange", () => (document.hidden ? pause() : resume()));
window.addEventListener("resize", () => {
  // text scenes size their canvas to the card, so they restart when the layout changes
  if (run?.scene.ui) setActive(wanted);
});
window.addEventListener("pagehide", pause);
window.addEventListener("pageshow", resume);
