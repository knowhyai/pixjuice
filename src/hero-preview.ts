import {
  barrelFrame, defaultEffect, heroEffects, heroPalettes, posterTime, stageBackground,
  stageEffectRenderer, stageHeight, stageLayout, stageWidth,
} from "./home-stage.mjs";
import { normalizeEntry, exportBase, frameCount } from "./lib/fxinfo";
import { download } from "./lib/download";
import { shakePose } from "./feel/sandbox-sim";
import { stopHiddenSfx } from "./lib/sfx-player";

const easeOut = "cubic-bezier(0.23, 1, 0.32, 1)";

function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}

function mountFoundryTabs(root: HTMLElement, onChange: () => void): void {
  const tabs = [...root.querySelectorAll<HTMLButtonElement>(".foundry-tab")];
  const panels = [...root.querySelectorAll<HTMLElement>(".foundry-panel")];

  function select(index: number): void {
    tabs.forEach((tab, i) => {
      const selected = i === index;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[i].inert = !selected;
      if (!selected) stopHiddenSfx(panels[i]);
    });
    onChange();
  }

  tabs.forEach((tab, i) => {
    tab.disabled = false;
    tab.addEventListener("click", () => select(i));
    tab.addEventListener("keydown", event => {
      const next = {
        ArrowLeft: (i + tabs.length - 1) % tabs.length,
        ArrowRight: (i + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next);
      tabs[next].focus();
    });
  });
}

function mountFeel(panel: HTMLElement, reduce: MediaQueryList): () => void {
  const target = panel.querySelector<HTMLImageElement>(".foundry-dummy")!;
  const trigger = panel.querySelector<HTMLButtonElement>("[data-feel-hit]")!;
  const stop = panel.querySelector<HTMLInputElement>("#foundry-stop")!;
  const shake = panel.querySelector<HTMLInputElement>("#foundry-shake")!;
  const flash = panel.querySelector<HTMLInputElement>("[data-feel-flash]")!;
  let impact: Animation | undefined;

  for (const input of [stop, shake]) {
    const output = panel.querySelector<HTMLOutputElement>(`[for="${input.id}"][data-feel-value]`)!;
    input.addEventListener("input", () => { output.value = `${input.value} ${output.dataset.unit}`; });
  }

  const reset = () => impact?.cancel();
  reduce.addEventListener("change", reset);
  trigger.disabled = false;
  trigger.addEventListener("click", () => {
    reset();
    const hold = stop.valueAsNumber;
    const amplitude = reduce.matches ? 0 : shake.valueAsNumber;
    const flashOn = flash.checked;
    const duration = hold + 320;
    const down = reduce.matches ? "none" : "scale(1.08, .89)";
    const frames: Keyframe[] = [
      { offset: 0, transform: down, filter: flashOn ? "brightness(1.65)" : "none" },
    ];
    if (hold) frames.push({ ...frames[0], offset: hold / duration });
    for (let bounce = 1; bounce <= 8; bounce++) {
      const { x, y } = shakePose(bounce * .04, amplitude, 12, 15);
      frames.push({
        offset: (hold + bounce * 40) / duration,
        transform: `translate(${Math.round(x)}px, ${Math.round(y)}px)`,
        filter: "none",
        easing: easeOut,
      });
    }
    impact = target.animate(frames, { duration });
  });
  return reset;
}

export async function mountHeroPreview(root: HTMLElement): Promise<void> {
  const vfx = root.querySelector<HTMLElement>("#foundry-vfx")!;
  const feel = root.querySelector<HTMLElement>("#foundry-feel")!;
  const canvas = vfx.querySelector("canvas")!;
  const art = vfx.querySelector<HTMLElement>(".hero-art")!;
  const poster = art.querySelector("img")!;
  const cast = art.querySelector<HTMLButtonElement>("[data-hero-cast]")!;
  const shake = vfx.querySelector<HTMLInputElement>("[data-hero-shake]")!;
  const stop = vfx.querySelector<HTMLInputElement>("[data-hero-stop]")!;
  const telemetry = vfx.querySelector<HTMLElement>("[data-hero-telemetry]")!;
  const editor = document.querySelector<HTMLAnchorElement>("[data-hero-editor]")!;
  const save = document.querySelector<HTMLAnchorElement>("[data-hero-download]")!;
  const fxButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-hero-fx]")];
  const palButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-hero-pal]")];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let syncMotion = () => {};
  const resetFeel = mountFeel(feel, reduce);
  mountFoundryTabs(root, () => {
    if (feel.inert) resetFeel();
    syncMotion();
  });

  const ctx = canvas.getContext("2d");
  const buffer = document.createElement("canvas");
  const effectCtx = buffer.getContext("2d");
  if (!ctx || !effectCtx) return;
  const [background, barrel] = await Promise.all([loadImage(stageBackground), loadImage(barrelFrame)]);
  let id: keyof typeof heroEffects = defaultEffect;
  let palette = "";
  let renderer = stageEffectRenderer(id);
  let pixels = effectCtx.createImageData(renderer.width, renderer.height);
  let elapsed = posterTime;
  let rotation = 0;
  let automatic = true;
  let casting = false;
  let visible = false;
  let raf = 0;
  let last = 0;
  let freeze = 0;
  let shakeTime = -1;
  let saving = false;
  buffer.width = renderer.width;
  buffer.height = renderer.height;

  function draw(): void {
    const { barrel: target, effect } = stageLayout(id, elapsed, renderer, !reduce.matches && (automatic || casting));
    const pose = shakePose(shakeTime, shake.checked && !reduce.matches ? 5 : 0, 14, 16);
    const dx = Math.round(pose.x);
    const dy = Math.round(pose.y);
    const center = Math.round((canvas.width - stageWidth) / 2);
    ctx!.imageSmoothingEnabled = false;
    ctx!.drawImage(background, dx - 5, dy - 5, canvas.width + 10, stageHeight + 10);
    ctx!.filter = target.flash ? "brightness(1.65)" : "none";
    ctx!.drawImage(barrel, target.x + center + dx, target.y + dy, target.size, target.size);
    ctx!.filter = "none";
    if (effect.opacity <= 0) return;
    pixels.data.set(renderer.render(Math.min(elapsed, heroEffects[id].module.meta.duration)));
    effectCtx!.putImageData(pixels, 0, 0);
    ctx!.globalAlpha = effect.opacity;
    ctx!.drawImage(buffer, effect.x + center + dx, effect.y + dy, effect.width, effect.height);
    ctx!.globalAlpha = 1;
  }

  function select(nextId: typeof id, nextPalette: string, preview: boolean): void {
    id = nextId;
    palette = nextPalette;
    renderer = stageEffectRenderer(id, palette);
    if (buffer.width !== renderer.width || buffer.height !== renderer.height) {
      buffer.width = renderer.width;
      buffer.height = renderer.height;
      pixels = effectCtx!.createImageData(renderer.width, renderer.height);
    }
    if (preview) elapsed = heroEffects[id].hit + .025;
    draw();
    for (const button of fxButtons) button.setAttribute("aria-pressed", String(button.dataset.heroFx === id));
    for (const button of palButtons) button.setAttribute("aria-pressed", String(button.dataset.heroPal === palette));
    const url = new URL(editor.href);
    url.search = `?fx=${id}${palette ? `&pal=${palette}` : ""}`;
    editor.setAttribute("href", url.pathname + url.search);
    save.href = editor.href;
    const { meta } = normalizeEntry(id, heroEffects[id].module);
    telemetry.textContent = `${frameCount(meta)} ${telemetry.dataset.frames} · ${meta.fps} fps`;
  }

  function loop(now: number): void {
    if (last && now - last < 1000 / 30 - 1) {
      raf = requestAnimationFrame(loop);
      return;
    }
    const delta = last ? Math.min((now - last) / 1000, .1) : 0;
    last = now;
    const { hit, cycle } = heroEffects[id];
    if (casting) {
      if (shakeTime >= 0) shakeTime += delta;
      if (freeze > 0) freeze -= delta;
      else {
        const next = elapsed + delta;
        if (elapsed < hit && next >= hit) {
          shakeTime = 0;
          freeze = stop.checked ? .085 : 0;
          elapsed = hit + .015;
        } else elapsed = next;
      }
      if (elapsed >= cycle) {
        casting = false;
        elapsed = hit + .025;
        shakeTime = -1;
      }
    } else {
      elapsed = (elapsed + delta) % cycle;
      rotation += delta;
      if (rotation >= 3) {
        rotation %= 3;
        const next = (heroPalettes.findIndex(([key]) => key === palette) + 1) % heroPalettes.length;
        select(id, heroPalettes[next][0], false);
      }
    }
    draw();
    if (automatic || casting) raf = requestAnimationFrame(loop);
  }

  syncMotion = () => {
    cancelAnimationFrame(raf);
    last = 0;
    if (reduce.matches) {
      casting = false;
      elapsed = heroEffects[id].hit + .025;
      shakeTime = -1;
      draw();
    } else if (visible && !vfx.inert && !document.hidden && (automatic || casting)) {
      raf = requestAnimationFrame(loop);
    }
  };

  function resize(): void {
    const { width, height } = art.getBoundingClientRect();
    if (!width || !height) return;
    canvas.width = Math.round(stageHeight * width / height);
    draw();
  }

  resize();
  canvas.hidden = false;
  poster.classList.add("hero-poster-covered");
  cast.disabled = false;
  cast.addEventListener("click", () => {
    automatic = false;
    casting = !reduce.matches;
    elapsed = 0;
    freeze = 0;
    shakeTime = -1;
    syncMotion();
  });
  for (const button of [...fxButtons, ...palButtons]) {
    button.disabled = false;
    button.addEventListener("click", () => {
      automatic = false;
      casting = false;
      shakeTime = -1;
      const nextId = button.dataset.heroFx as typeof id | undefined;
      select(nextId ?? id, button.dataset.heroPal ?? palette, true);
      syncMotion();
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

  new ResizeObserver(resize).observe(art);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  }).observe(art);
  reduce.addEventListener("change", syncMotion);
  document.addEventListener("visibilitychange", syncMotion);
}
