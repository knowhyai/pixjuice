import "../style.css";
import "../vfx-gen/style.css";
import "./style.css";
import { mountToolsMenu } from "../lib/navmenu";
import { gameViewCopy } from "../data/game-view-copy.mjs";
import { treeCopy } from "./copy.mjs";
import { decodeSettings, defaults, encodeSettings } from "./settings.mjs";
import { runExports } from "./exports";
import { createPreview, modelKey, type Settings } from "./preview";

const lang = document.documentElement.lang as keyof typeof treeCopy;
const copy = treeCopy[lang];
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById("tree-" + id) as T;
const buttons = (selector: string) => [...document.querySelectorAll<HTMLButtonElement>(selector)];
const canvas = get<HTMLCanvasElement>("canvas");
const stage = canvas.parentElement!;
const status = get("status");
const loading = get("loading");
const share = get<HTMLButtonElement>("share");
const wind = get<HTMLInputElement>("wind");
const background = get<HTMLSelectElement>("background");
const exportButtons = buttons("[data-tree-export]");
const modeButtons = buttons("[data-tree-mode]");
const seasonButtons = buttons("[data-tree-season]");
const presetButtons = buttons("[data-tree-preset]");
const selects = ["style", "species", "view", "pixel", "projection"] as const;
const seed = get<HTMLInputElement>("seed");
const state = decodeSettings(location.search);
let preview: Awaited<ReturnType<typeof createPreview>> | undefined;
let loadedKey = "";
let requestedKey = "";
let generation = 0;
let frame = 0;
let statusTimer = 0;
let busy = false;
let closed = false;

mountToolsMenu();

function applyControls(syncSeed = true) {
  for (const key of selects) get<HTMLSelectElement>(key).value = state[key] ?? defaults[key];
  for (const key of ["growth", "season"] as const) {
    get<HTMLInputElement>(key).value = String(state[key]);
    get(key + "-value").textContent = state[key].toFixed(2);
  }
  if (syncSeed) seed.value = String(state.seed);
  for (const button of modeButtons) button.setAttribute("aria-pressed", String(button.dataset.treeMode === state.mode));
  for (const button of seasonButtons) button.setAttribute("aria-pressed", String(Number(button.dataset.treeSeason) === state.season));
  for (const button of presetButtons) button.setAttribute("aria-pressed", String(button.dataset.treePreset === (state.bare ? "dead" : state.species)));
  const orbit = state.mode === "3d";
  get("game-view").hidden = orbit;
  get("orbit-view").hidden = !orbit;
  get("orbit-help").hidden = !orbit;
  canvas.tabIndex = orbit ? 0 : -1;
  canvas.dataset.orbit = String(orbit);
  canvas.dataset.pixel = String(Number(state.pixel) <= 128);
  const labels = gameViewCopy[lang] as typeof gameViewCopy[string] & { orbit: string };
  const name = orbit ? labels.orbit : labels.presets[state.view ?? defaults.view][0];
  get("output-spec").textContent = `${state.pixel} × ${state.pixel} px · ${name}`;
}

function updateExports() {
  const available = loadedKey === modelKey(state);
  for (const button of exportButtons) button.disabled = busy || !available;
}

function showStatus(message: string, tone = "", timeout = 0) {
  clearTimeout(statusTimer);
  status.textContent = message;
  status.dataset.tone = tone;
  if (timeout) statusTimer = window.setTimeout(() => showStatus(""), timeout);
}

function paint() {
  if (frame || closed || !preview || busy || loadedKey !== modelKey(state)) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    if (!preview || busy || loadedKey !== modelKey(state)) return;
    try {
      preview.draw(state, canvas, wind.checked);
      stage.dataset.ready = "true";
      loading.hidden = true;
      if (wind.checked) paint();
    } catch {
      showError();
    }
  });
}

function showError() {
  loadedKey = requestedKey = "";
  stage.dataset.ready = "false";
  loading.textContent = copy.unavailable;
  loading.hidden = false;
  updateExports();
}

async function ensureModel() {
  const key = modelKey(state);
  updateExports();
  if (!preview || busy || closed || requestedKey === key) return;
  requestedKey = key;
  const version = ++generation;
  if (loadedKey === key) {
    paint();
    return;
  }
  stage.dataset.ready = "false";
  loading.hidden = false;
  loading.textContent = copy.loading;
  try {
    await preview.load({ ...state }, () => version === generation && modelKey(state) === key);
    if (version !== generation || key !== modelKey(state) || closed) return;
    loadedKey = key;
    paint();
    updateExports();
  } catch {
    if (version === generation) showError();
  }
}

function sync(syncSeed = true) {
  applyControls(syncSeed);
  void ensureModel();
  paint();
}

function update(patch: Partial<Settings>, syncSeed = true) {
  Object.assign(state, patch);
  sync(syncSeed);
}

for (const key of selects) {
  const select = get<HTMLSelectElement>(key);
  select.addEventListener("change", () => update({ [key]: select.value, ...(key === "species" ? { bare: false } : {}) }));
}
for (const key of ["growth", "season"] as const) {
  const input = get<HTMLInputElement>(key);
  input.addEventListener("input", () => update({ [key]: input.valueAsNumber }));
}
for (const button of modeButtons) button.addEventListener("click", () => update({ mode: button.dataset.treeMode }));
for (const button of seasonButtons) button.addEventListener("click", () => update({ season: Number(button.dataset.treeSeason) }));
for (const button of presetButtons) button.addEventListener("click", () => {
  const id = button.dataset.treePreset;
  update(id === "dead" ? { species: "oak", style: "enchanted", season: 0.92, bare: true } : { species: id, bare: false });
});
seed.addEventListener("input", () => {
  if (seed.validity.valid && seed.value !== "") update({ seed: seed.valueAsNumber }, false);
});
seed.addEventListener("change", () => {
  const parsed = decodeSettings(new URLSearchParams({ seed: seed.value }));
  update({ seed: parsed.seed });
});
get("random").addEventListener("click", () => update({ seed: crypto.getRandomValues(new Uint32Array(1))[0] }));
get("reset").addEventListener("click", () => {
  background.value = stage.dataset.background = "dark";
  wind.checked = false;
  update(defaults);
});
get("rotate").addEventListener("click", () => update({ rotation: (state.rotation + 1) % 4 }));
background.addEventListener("change", () => { stage.dataset.background = background.value; });
wind.addEventListener("change", paint);

function orbitBy(horizontal: number, vertical: number, scale = 1) {
  update({
    azimuth: Number(((state.azimuth + horizontal % 360 + 360) % 360).toFixed(2)),
    elevation: Number(Math.max(-80, Math.min(80, state.elevation + vertical)).toFixed(2)),
    zoom: Number(Math.max(0.65, Math.min(3, state.zoom * scale)).toFixed(3)),
  });
}

const pointers = new Map<number, { x: number; y: number }>();
canvas.addEventListener("pointerdown", event => {
  if (state.mode !== "3d" || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
});
canvas.addEventListener("lostpointercapture", event => pointers.delete(event.pointerId));
canvas.addEventListener("pointermove", event => {
  const previous = pointers.get(event.pointerId);
  if (!previous || state.mode !== "3d") return;
  const current = { x: event.clientX, y: event.clientY };
  pointers.set(event.pointerId, current);
  const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
  if (other) {
    const before = Math.hypot(previous.x - other.x, previous.y - other.y);
    const after = Math.hypot(current.x - other.x, current.y - other.y);
    if (before > 2) orbitBy(0, 0, after / before);
  } else {
    orbitBy((previous.x - current.x) * 0.45, (current.y - previous.y) * 0.45);
  }
});
canvas.addEventListener("wheel", event => {
  if (state.mode !== "3d") return;
  event.preventDefault();
  orbitBy(0, 0, Math.exp(-Math.sign(event.deltaY) * 0.12));
}, { passive: false });
canvas.addEventListener("keydown", event => {
  const bindings: Record<string, [number, number, number?]> = {
    ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8],
    "+": [0, 0, 1.15], "=": [0, 0, 1.15], "-": [0, 0, 1 / 1.15],
  };
  if (state.mode !== "3d" || !bindings[event.key]) return;
  event.preventDefault();
  orbitBy(...bindings[event.key]);
});

share.addEventListener("click", async () => {
  try {
    const url = new URL(location.href);
    url.search = encodeSettings(state).toString();
    history.replaceState(history.state, "", url);
    await navigator.clipboard.writeText(url.href);
    share.dataset.copied = "";
    clearTimeout(shareTimer);
    shareTimer = window.setTimeout(() => { delete share.dataset.copied; }, 1800);
    showStatus(copy.copied, "ok", 1800);
  } catch {
    showStatus(copy.copyFailed, "error");
  }
});
let shareTimer = 0;
// The shared language picker carries the current state even before a link has been copied.
document.querySelector("header.head")?.addEventListener("change", event => {
  if (!(event.target instanceof HTMLSelectElement) || event.target.id !== "lang") return;
  const url = new URL(location.href);
  url.search = encodeSettings(state).toString();
  history.replaceState(history.state, "", url);
}, { capture: true });

for (const button of exportButtons) button.addEventListener("click", async () => {
  if (busy || !preview || loadedKey !== modelKey(state)) return;
  busy = true;
  updateExports();
  showStatus(copy.preparing, "busy");
  try {
    await runExports(button.dataset.treeExport!, { ...state }, preview, lang, (index, total) =>
      showStatus(`${copy.rendering} ${index}/${total}`, "busy"));
    showStatus(copy.done, "ok", 3200);
  } catch {
    showStatus(copy.failed, "error");
  } finally {
    busy = false;
    sync();
  }
});

window.addEventListener("pagehide", event => {
  if (event.persisted) return;
  closed = true;
  cancelAnimationFrame(frame);
  preview?.dispose();
});

applyControls();
void createPreview().then(result => {
  if (closed) {
    result.dispose();
    return;
  }
  preview = result;
  stage.dataset.backend = result.backend;
  sync();
}).catch(showError);
