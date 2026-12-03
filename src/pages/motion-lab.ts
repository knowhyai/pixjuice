import "./catalog";
import "./motion-lab.css";
import { renderMotionControls } from "../feel/motion/controls";
import { applyStaticText, t } from "../lib/i18n";
import { damagePresets, damageSliders, dashPresets, dashSliders, type Engine } from "../feel/motion/model";
import { createMotionDemo } from "../feel/motion/demo";
import { damageCode } from "../feel/motion/damage-code";
import { dashCode } from "../feel/motion/dash-code";

const root = document.querySelector<HTMLElement>("[data-motion-lab]")!;
const mode = root.dataset.motionLab === "damage" ? "damage" : "dash";
const stage = root.querySelector("canvas")!;
const engine = root.querySelector<HTMLSelectElement>("[data-engine]")!;
const snippet = root.querySelector<HTMLElement>("[data-snippet]")!;
const status = root.querySelector<HTMLElement>("[data-copy-status]")!;
const iframeState = root.querySelector<HTMLElement>("[data-iframe]");
const sliders = root.querySelector<HTMLElement>("[data-controls]")!;
const presetRow = root.querySelector<HTMLElement>("[data-presets]")!;
let damage = { ...damagePresets.default };
let dash = { ...dashPresets.default };

applyStaticText(root);
const demo = createMotionDemo(stage, mode, () => damage, () => dash, active => {
  const label = t(active ? "r2.iframeOn" : "r2.iframeOff");
  if (iframeState && iframeState.textContent !== label) iframeState.textContent = label;
});

function updateCode() {
  const selected = engine.value as Engine;
  snippet.textContent = mode === "damage" ? damageCode(damage, selected) : dashCode(dash, selected);
  status.textContent = "";
}

type Preset = keyof typeof damagePresets;
const presetButtons = new Map<Preset, HTMLButtonElement>();
const numberControls = new Map<string, { input: HTMLInputElement; value: HTMLOutputElement }>();
const colorKey = mode === "damage" ? "critColor" : "ghostColor";
const specs = mode === "damage" ? damageSliders : dashSliders;
if (!presetRow.hasChildNodes()) {
  const controls = renderMotionControls(mode, specs, mode === "damage" ? damage : dash, t);
  presetRow.innerHTML = controls.presets;
  sliders.innerHTML = controls.sliders;
}
const color = sliders.querySelector<HTMLInputElement>("#lab-color")!;

function syncControls(activePreset?: Preset) {
  const values = new Map(Object.entries(mode === "damage" ? damage : dash));
  for (const [name, { input, value }] of numberControls) {
    input.value = String(values.get(name));
    value.value = input.value;
  }
  color.value = String(values.get(colorKey));
  for (const [id, button] of presetButtons) button.setAttribute("aria-pressed", String(id === activePreset));
  updateCode();
}

function setPreset(preset: Preset) {
  damage = { ...damagePresets[preset] };
  dash = { ...dashPresets[preset] };
  demo.reset();
  syncControls(preset);
}

for (const preset of ["light", "default", "heavy"] as const) {
  const button = presetRow.querySelector<HTMLButtonElement>(`[data-motion-preset="${preset}"]`)!;
  button.addEventListener("click", () => setPreset(preset));
  presetButtons.set(preset, button);
}
presetRow.querySelector('[data-motion-preset="reset"]')!.addEventListener("click", () => setPreset("default"));

for (const [name] of specs) {
  const id = `lab-${name}`;
  const input = sliders.querySelector<HTMLInputElement>(`#${id}`)!;
  const value = sliders.querySelector<HTMLOutputElement>(`output[for="${id}"]`)!;
  input.addEventListener("input", () => {
    if (mode === "damage") damage = { ...damage, [name]: input.valueAsNumber };
    else dash = { ...dash, [name]: input.valueAsNumber };
    syncControls();
  });
  numberControls.set(name, { input, value });
}
color.addEventListener("input", () => {
  if (mode === "damage") damage.critColor = color.value;
  else dash.ghostColor = color.value;
  syncControls();
});
syncControls("default");

stage.addEventListener("click", event => demo.trigger(event.shiftKey));
root.querySelector("[data-trigger]")!.addEventListener("click", () => demo.trigger());
root.querySelector("[data-critical]")?.addEventListener("click", () => demo.trigger(true));
engine.addEventListener("change", updateCode);
root.querySelector("[data-copy-code]")!.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(snippet.textContent ?? "");
    status.textContent = t("r2.copied");
  } catch {
    status.textContent = t("r2.copyFailed");
  }
});
document.addEventListener("keydown", event => {
  if (event.repeat || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
  if (document.documentElement.classList.contains("cmdk-open")) return;
  if ((event.target as HTMLElement).closest("input,select,textarea,button,a,summary,[contenteditable],pre")) return;
  if (event.code === "Space") {
    event.preventDefault();
    demo.trigger(event.shiftKey);
  } else if (mode === "dash" && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
    event.preventDefault();
    demo.face(event.key === "ArrowLeft" ? -1 : 1);
  }
});
