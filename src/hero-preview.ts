import {
  barrelFrame, defaultEffect, heroEffects, heroPalettes, posterTime, stageBackground,
  stageEffectRenderer, stageHeight, stageLayout, stageWidth,
} from "./home-stage.mjs";
import { normalizeEntry, exportBase } from "./lib/fxinfo";
import { download } from "./lib/download";

function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}

export async function mountHeroPreview(root: HTMLElement): Promise<void> {
  const canvas = root.querySelector("canvas")!;
  const poster = root.querySelector("img")!;
  const editor = document.querySelector<HTMLAnchorElement>("[data-hero-editor]")!;
  const save = document.querySelector<HTMLAnchorElement>("[data-hero-download]")!;
  const fxButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-hero-fx]")];
  const palButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-hero-pal]")];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const ctx = canvas.getContext("2d");
  const buffer = document.createElement("canvas");
  const effectCtx = buffer.getContext("2d");
  if (!ctx || !effectCtx) return;
  const [background, barrel] = await Promise.all([loadImage(stageBackground), loadImage(barrelFrame)]);
  const previous = document.createElement("canvas");
  previous.width = stageWidth;
  previous.height = stageHeight;
  previous.className = "hero-transition";
  previous.setAttribute("aria-hidden", "true");
  canvas.after(previous);
  const previousCtx = previous.getContext("2d")!;
  let fade: Animation | undefined;
  let id: keyof typeof heroEffects = defaultEffect;
  let palette = "";
  let renderer = stageEffectRenderer(id);
  let pixels = effectCtx.createImageData(renderer.width, renderer.height);
  buffer.width = renderer.width;
  buffer.height = renderer.height;
  let elapsed = posterTime;
  let rotation = 0;
  let automatic = true;
  let visible = false;
  let raf = 0;
  let last = 0;
  let lastDraw = 0;
  let saving = false;
  ctx.imageSmoothingEnabled = false;

  function draw(motion = true): void {
    const { barrel: target, effect } = stageLayout(id, elapsed, renderer, motion);
    ctx!.drawImage(background, 0, 0);
    ctx!.filter = target.flash ? "brightness(1.85)" : "none";
    ctx!.drawImage(barrel, target.x, target.y, target.size, target.size);
    ctx!.filter = "none";
    if (effect.opacity <= 0) return;
    pixels.data.set(renderer.render(Math.min(elapsed, heroEffects[id].module.meta.duration)));
    effectCtx!.putImageData(pixels, 0, 0);
    ctx!.globalAlpha = effect.opacity;
    ctx!.drawImage(buffer, effect.x, effect.y, effect.width, effect.height);
    ctx!.globalAlpha = 1;
  }

  function select(nextId: keyof typeof heroEffects, nextPalette: string, restart: boolean): void {
    if (!reduce.matches) {
      fade?.cancel();
      previousCtx.drawImage(canvas, 0, 0);
      fade = previous.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: "ease-out" });
    }
    id = nextId;
    palette = nextPalette;
    renderer = stageEffectRenderer(id, palette);
    if (buffer.width !== renderer.width || buffer.height !== renderer.height) {
      buffer.width = renderer.width;
      buffer.height = renderer.height;
      pixels = effectCtx!.createImageData(renderer.width, renderer.height);
    }
    if (restart || reduce.matches) elapsed = heroEffects[id].hit + .025;
    draw(!reduce.matches);
    for (const button of fxButtons) button.setAttribute("aria-pressed", String(button.dataset.heroFx === id));
    for (const button of palButtons) button.setAttribute("aria-pressed", String(button.dataset.heroPal === palette));
    const url = new URL(editor.href);
    url.search = `?fx=${id}${palette ? `&pal=${palette}` : ""}`;
    editor.setAttribute("href", url.pathname + url.search);
    save.href = editor.href;
  }

  function loop(now: number): void {
    const delta = last ? Math.min((now - last) / 1000, .1) : 0;
    last = now;
    elapsed = (elapsed + delta) % heroEffects[id].cycle;
    rotation += delta;
    if (automatic && rotation >= 3) {
      rotation %= 3;
      const next = (heroPalettes.findIndex(([key]) => key === palette) + 1) % heroPalettes.length;
      select(id, heroPalettes[next][0], false);
    } else if (now - lastDraw >= 1000 / 30 - 1) {
      draw();
      lastDraw = now;
    }
    raf = requestAnimationFrame(loop);
  }

  function syncMotion(): void {
    cancelAnimationFrame(raf);
    last = 0;
    if (reduce.matches) {
      fade?.cancel();
      elapsed = heroEffects[id].hit + .025;
      draw(false);
    } else if (visible && !document.hidden) {
      raf = requestAnimationFrame(loop);
    }
  }

  draw(!reduce.matches);
  canvas.hidden = false;
  poster.classList.add("hero-poster-covered");
  for (const button of [...fxButtons, ...palButtons]) {
    button.disabled = false;
    button.addEventListener("click", () => {
      automatic = false;
      const nextId = button.dataset.heroFx as typeof id | undefined;
      select(nextId ?? id, button.dataset.heroPal ?? palette, nextId !== undefined);
    });
  }
  save.addEventListener("click", async event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (saving) return;
    saving = true;
    const chosen = normalizeEntry(id, heroEffects[id].module);
    const chosenPalette = palette;
    const fallback = editor.href;
    try {
      const [{ canvasToBlob, renderBareFrames, sheetCanvas }, { defaultStyle }, { PAL }] = await Promise.all([
        import("./lib/exports"), import("./lib/player"), import("pixelfx"),
      ]);
      const style = defaultStyle(chosen);
      style.palette = chosenPalette ? PAL[chosenPalette] : null;
      const file = await canvasToBlob(sheetCanvas(renderBareFrames(chosen, style)));
      download(file, `${exportBase(chosen)}-${chosenPalette || "default"}.png`);
    } catch {
      location.assign(fallback);
    } finally {
      saving = false;
    }
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  }).observe(canvas);
  reduce.addEventListener("change", syncMotion);
  document.addEventListener("visibilitychange", syncMotion);
}
