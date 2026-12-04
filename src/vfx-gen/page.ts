import "../style.css";
import "./style.css";
import { download } from "../lib/download";
import { t } from "../lib/i18n";
import { mountToolsMenu } from "../lib/navmenu";
import { createEffect } from "./engine";
import { defaults, PALETTES, readSettings, SLIDERS, writeSettings, type Template, type Settings } from "./settings";

mountToolsMenu();
const select = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>(`#vfx-${id}`)!;
const canvas = select<HTMLCanvasElement>("canvas");
const stage = select("stage");
const ctx = canvas.getContext("2d")!;
ctx.imageSmoothingEnabled = false;
const raster = document.createElement("canvas");
const rasterContext = raster.getContext("2d")!;
const timeline = select<HTMLInputElement>("frame");
const frameNo = select("frame-no");
const play = select<HTMLButtonElement>("play");
const playIcon = play.querySelector("[data-play-icon]")!;
const status = select("status");
const seed = select<HTMLInputElement>("seed");
const loop = select<HTMLInputElement>("loop");
const light = select<HTMLInputElement>("light");
const darkGif = select<HTMLInputElement>("dark-gif");
const colors = ["core", "mid", "edge"].map(key => select<HTMLInputElement>(key));
const templateButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-template]")];
const paletteButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-palette]")];
const exportButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-export]")];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

let settings = readSettings(new URLSearchParams(location.search));
let render = createEffect(settings);
let cached: ImageData[] = [];
let frame = 0;
let pendingAnimation: number | undefined;
let lastTime: number | undefined;
let urlTimer: number | undefined;

function paint() {
  const size = settings.resolution;
  if (raster.width !== size || raster.height !== size) raster.width = raster.height = size;
  const image = cached[frame] ??= new ImageData(render(frame), size, size);
  rasterContext.putImageData(image, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(raster, 0, 0, canvas.width, canvas.height);
  timeline.value = String(frame + 1);
  frameNo.textContent = `${String(frame + 1).padStart(2, "0")} / ${settings.frames}`;
}

function stop() {
  if (pendingAnimation !== undefined) cancelAnimationFrame(pendingAnimation);
  pendingAnimation = lastTime = undefined;
  play.setAttribute("aria-pressed", "false");
  playIcon.textContent = "▶";
}

function tick(now: number) {
  const frameTime = 1000 / settings.fps;
  lastTime ??= now;
  const elapsedFrames = Math.floor((now - lastTime) / frameTime);
  if (elapsedFrames) {
    lastTime += elapsedFrames * frameTime;
    const end = settings.frames - 1;
    const target = frame + elapsedFrames;
    frame = settings.loop ? target % settings.frames : Math.min(end, target);
    paint();
    if (!settings.loop && target > end) {
      stop();
      return;
    }
  }
  pendingAnimation = requestAnimationFrame(tick);
}

function start() {
  if (pendingAnimation !== undefined) return;
  if (!settings.loop && frame === settings.frames - 1) {
    frame = 0;
    paint();
  }
  play.setAttribute("aria-pressed", "true");
  playIcon.textContent = "Ⅱ";
  pendingAnimation = requestAnimationFrame(tick);
}

function urlWithSettings() {
  const url = new URL(location.href);
  url.search = writeSettings(settings, url.searchParams).toString();
  return url;
}

function syncUrl() {
  window.clearTimeout(urlTimer);
  const url = urlWithSettings();
  if (url.href !== location.href) history.replaceState(history.state, "", url);
}

const sliderKeys = Object.keys(SLIDERS) as (keyof typeof SLIDERS)[];
const selectKeys = ["resolution", "frames", "fps"] as const;
function syncControls() {
  for (const key of selectKeys) select<HTMLSelectElement>(key).value = String(settings[key]);
  for (const key of sliderKeys) {
    select<HTMLInputElement>(key).value = String(settings[key]);
    select(`${key}-out`).textContent = String(settings[key]) + (key === "speed" ? "%" : key === "size" ? " px" : "");
  }
  for (const [i, color] of colors.entries()) color.value = settings.colors[i];
  for (const button of templateButtons) button.setAttribute("aria-pressed", String(settings.template === button.dataset.template));
  for (const button of paletteButtons) {
    const palette = PALETTES[button.dataset.palette as keyof typeof PALETTES];
    button.setAttribute("aria-pressed", String(palette.every((color, i) => color === settings.colors[i])));
  }
  if (seed.value !== settings.seed) seed.value = settings.seed;
  loop.checked = settings.loop;
  light.checked = settings.light;
  stage.dataset.light = String(settings.light);
  const { resolution, frames, fps } = settings;
  timeline.max = String(frames);
  select("preview-spec").textContent = `${resolution} × ${resolution} · ${fps} FPS`;
  select("sheet-spec").textContent = `${resolution * frames} × ${resolution} px · ${frames} × 1`;
}

function update(next: Partial<Settings>, { restart = false, deferUrl = false, redraw = true } = {}) {
  settings = { ...settings, ...next };
  if (restart) frame = 0;
  frame = Math.min(frame, settings.frames - 1);
  syncControls();
  if (redraw) {
    render = createEffect(settings);
    cached = [];
    paint();
  }
  if (deferUrl) {
    window.clearTimeout(urlTimer);
    urlTimer = window.setTimeout(syncUrl, 350);
  } else syncUrl();
}

for (const button of templateButtons) {
  const template = button.dataset.template as Template;
  const thumbnail = button.querySelector("canvas")!;
  const example = { ...defaults(template), resolution: 48 } as const;
  thumbnail.getContext("2d")!.putImageData(new ImageData(createEffect(example)(4), 48, 48), 0, 0);
  button.addEventListener("click", () => {
    if (template === settings.template) return;
    const { resolution, frames, fps, loop, light, seed } = settings;
    update({ ...defaults(template), resolution, frames, fps, loop, light, seed }, { restart: true });
  });
}

for (const button of paletteButtons) {
  const palette = PALETTES[button.dataset.palette as keyof typeof PALETTES];
  button.style.setProperty("--ramp", `linear-gradient(to right,${palette[0]} 33.33%,${palette[1]} 33.33% 66.67%,${palette[2]} 66.67%)`);
  button.addEventListener("click", () => update({ colors: palette }));
}

for (const key of selectKeys) {
  const input = select<HTMLSelectElement>(key);
  input.addEventListener("change", () => {
    lastTime = undefined;
    update({ [key]: Number(input.value) });
  });
}
for (const key of sliderKeys) {
  const input = select<HTMLInputElement>(key);
  input.addEventListener("input", () => update({ [key]: Number(input.value) }, { deferUrl: true }));
  input.addEventListener("change", syncUrl);
}
colors.forEach((input, index) => {
  const apply = (deferUrl: boolean) => {
    const [core, mid, edge] = settings.colors;
    const next: [string, string, string] = [core, mid, edge];
    next[index] = input.value;
    update({ colors: next }, { deferUrl });
  };
  input.addEventListener("input", () => apply(true));
  input.addEventListener("change", () => apply(false));
});
seed.addEventListener("input", () => update({ seed: seed.value }, { deferUrl: true }));
seed.addEventListener("change", syncUrl);
select("random").addEventListener("click", () => {
  const random = crypto.getRandomValues(new Uint32Array(1))[0];
  update({ seed: String(random) });
});
select("reset").addEventListener("click", () => update(defaults(settings.template), { restart: true }));
loop.addEventListener("change", () => update({ loop: loop.checked }, { redraw: false }));
light.addEventListener("change", () => update({ light: light.checked }, { redraw: false }));
play.addEventListener("click", () => pendingAnimation === undefined ? start() : stop());
reducedMotion.addEventListener("change", () => { if (reducedMotion.matches) stop(); });

function scrub(next: number) {
  stop();
  frame = Math.max(0, Math.min(settings.frames - 1, next));
  paint();
}
timeline.addEventListener("input", () => scrub(Number(timeline.value) - 1));
select("prev").addEventListener("click", () => scrub(settings.loop && frame === 0 ? settings.frames - 1 : frame - 1));
select("next").addEventListener("click", () => scrub(settings.loop && frame === settings.frames - 1 ? 0 : frame + 1));

window.addEventListener("popstate", () => {
  stop();
  window.clearTimeout(urlTimer);
  settings = readSettings(new URLSearchParams(location.search));
  frame = 0;
  render = createEffect(settings);
  cached = [];
  syncControls();
  paint();
});

const share = select<HTMLButtonElement>("share");
let copiedTimer: number | undefined;
/** One status line serves every export control; the tone only picks its color and glyph. */
function report(message: string, tone?: "ok" | "busy" | "warn" | "error") {
  status.textContent = message;
  if (tone) status.dataset.tone = tone;
  else delete status.dataset.tone;
}
share.addEventListener("click", async () => {
  syncUrl();
  window.clearTimeout(copiedTimer);
  share.removeAttribute("data-copied");
  try {
    await navigator.clipboard.writeText(location.href);
    report(t("vfx.copied"), "ok");
    // The confirmation stays on the trigger too: the status strip can sit far from the button.
    share.setAttribute("data-copied", "");
    copiedTimer = window.setTimeout(() => share.removeAttribute("data-copied"), 1800);
  } catch {
    report(t("vfx.copyFallback"), "warn");
  }
});

for (const button of exportButtons) button.addEventListener("click", async () => {
  for (const item of exportButtons) item.disabled = true;
  report(t("vfx.preparing"), "busy");
  const snapshot = settings;
  const transparent = !darkGif.checked;
  const format = button.dataset.export;
  const name = `pixel-vfx-${snapshot.template}`;
  try {
    const { encodeSheet, encodeGif, encodeEngineZip } = await import("./export");
    if (format === "png") download(encodeSheet(snapshot), `${name}.png`);
    else if (format === "gif") download(encodeGif(snapshot, transparent), `${name}.gif`);
    else if (format === "godot" || format === "unity" || format === "phaser") download(await encodeEngineZip(snapshot, format), `${name}-${format}.zip`);
    report(t("vfx.download"), "ok");
  } catch {
    report(t("vfx.exportError"), "error");
  } finally {
    for (const item of exportButtons) item.disabled = false;
  }
});

syncControls();
paint();
if (!reducedMotion.matches) start();
