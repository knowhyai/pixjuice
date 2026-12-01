// /game-feel/ — the Game Feel sandbox. Static prose, the ranges table and the
// related-effect cards live in the HTML (crawlable without JS); this module
// builds the layer switches and sliders from the shared parameter model, mounts
// the 2D demo, keeps the ?recipe= link in sync and regenerates the Godot / Unity
// / Phaser snippets on every change.

import "../style.css";
import "../templates/templates.css";
import "./feel.css";
import "./game-feel.css";
import { applyStaticText, mountLangSwitcher, onLocaleChange, t } from "../lib/i18n";
import { mountToolsMenu } from "../lib/navmenu";
import { syncHeaderOffset } from "../lib/header-offset";
import { el } from "../lib/el";
import {
  FLASH_COLORS,
  flashColorById,
  cloneParams,
  DEFAULT_PARAMS,
  DEFAULT_PRESET,
  getPath,
  matchingPreset,
  PRESETS,
  SANDBOX_SLIDERS,
  setPath,
  type FlashColorId,
  type SandboxParams,
  type SandboxPresetId,
  type SandboxSliderKey,
} from "../feel/sandbox-params";
import { buildSandboxCodeTabs, type SandboxEngine } from "../feel/sandbox-codegen";
import { buildRecipeUrl, parseSandbox, readRecipeParam, serializeSandbox } from "../feel/sandbox-share";
import { createSandboxDemo, type SandboxDemo } from "../feel/sandbox-demo";

mountToolsMenu();
mountLangSwitcher();
syncHeaderOffset();

const q = <T extends HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

// ---- state --------------------------------------------------------------------------

const params: SandboxParams = cloneParams(DEFAULT_PARAMS);

// Parsed before anything mounts so the sliders, the demo and the code all boot
// on the shared values. A garbage token is ignored silently — the default stands.
const shared = (() => {
  const raw = readRecipeParam(location.search);
  return raw ? parseSandbox(raw) : null;
})();
if (shared) Object.assign(params, shared.params);

// ---- layer controls ------------------------------------------------------------------

interface SliderSpec {
  path: string;
  key: SandboxSliderKey;
  label: string; // i18n key
  help: string; // i18n key
}

interface LayerSpec {
  mount: HTMLElement;
  toggle: string; // top-level switch, e.g. "hitStop.on"
  sliders: SliderSpec[];
  selects?: { path: string; label: string }[]; // enumerated values (flash color)
}

const LAYERS: LayerSpec[] = [
  {
    mount: q('[data-gf-controls="hitStop"]'),
    toggle: "hitStop.on",
    sliders: [{ path: "hitStop.hitstopMs", key: "hitstopMs", label: "gf.pHitstop", help: "gf.hHitstop" }],
  },
  {
    mount: q('[data-gf-controls="shake"]'),
    toggle: "shake.on",
    sliders: [
      { path: "shake.shakeAmp", key: "shakeAmp", label: "gf.pShakeAmp", help: "gf.hShakeAmp" },
      { path: "shake.shakeDecay", key: "shakeDecay", label: "gf.pShakeDecay", help: "gf.hShakeDecay" },
      { path: "shake.shakeFreq", key: "shakeFreq", label: "gf.pShakeFreq", help: "gf.hShakeFreq" },
    ],
  },
  {
    mount: q('[data-gf-controls="flash"]'),
    toggle: "flash.on",
    sliders: [{ path: "flash.flashFrames", key: "flashFrames", label: "gf.pFlashFrames", help: "gf.hFlashFrames" }],
    selects: [{ path: "flash.flashColor", label: "gf.pFlashColor" }],
  },
  {
    mount: q('[data-gf-controls="knockback"]'),
    toggle: "knockback.on",
    sliders: [
      { path: "knockback.knockForce", key: "knockForce", label: "gf.pKnockForce", help: "gf.hKnockForce" },
      { path: "knockback.knockDamp", key: "knockDamp", label: "gf.pKnockDamp", help: "gf.hKnockDamp" },
    ],
  },
  {
    mount: q('[data-gf-controls="squash"]'),
    toggle: "squash.on",
    sliders: [{ path: "squash.squashAmount", key: "squashAmount", label: "gf.pSquash", help: "gf.hSquash" }],
  },
  {
    mount: q('[data-gf-controls="sparks"]'),
    toggle: "sparks.on",
    sliders: [{ path: "sparks.sparkCount", key: "sparkCount", label: "gf.pSparks", help: "gf.hSparks" }],
  },
];

const digits = (step: number): number => {
  const s = String(step);
  const i = s.indexOf(".");
  return i < 0 ? 0 : s.length - i - 1;
};

/** "70 ms", "4.5 /s", "18" — the number at its slider's precision plus its unit. */
function formatValue(v: number, key: SandboxSliderKey): string {
  const meta = SANDBOX_SLIDERS[key];
  const d = digits(meta.step);
  const num = d === 0 ? String(Math.round(v)) : String(Number(v.toFixed(d)));
  return meta.unit ? `${num} ${meta.unit}` : num;
}

function buildControls(): void {
  for (const layer of LAYERS) {
    layer.mount.replaceChildren();
    const box = el("input", { type: "checkbox", "data-gf-toggle": layer.toggle.split(".")[0], "aria-label": t("feel.layerOn") });
    box.checked = Boolean(getPath(params, layer.toggle));
    const head = el("label", { className: "feel-switch" }, [
      box,
      el("span", { className: "feel-switch-track", "aria-hidden": "true" }),
    ]);
    layer.mount.append(head);

    const body = el("div", { className: "feel-layer-sliders" });
    layer.mount.append(body);

    const sync = (): void => {
      const active = Boolean(getPath(params, layer.toggle));
      body.classList.toggle("is-off", !active);
      box.checked = active;
    };
    box.addEventListener("change", () => {
      setPath(params, layer.toggle, box.checked);
      onParamsChanged();
      sync();
    });

    for (const sel of layer.selects ?? []) {
      const select = el("select", { "data-gf-select": sel.path }, [
        ...FLASH_COLORS.map((c) => el("option", { value: c.id, text: t(`gf.color.${c.id}`) })),
      ]);
      select.value = String(getPath(params, sel.path));
      const swatch = el("span", { className: "gf-swatch", "aria-hidden": "true" });
      const paint = (): void => {
        swatch.style.background = flashColorById(getPath(params, sel.path) as FlashColorId).hex;
      };
      paint();
      select.addEventListener("change", () => {
        setPath(params, sel.path, select.value);
        paint();
        onParamsChanged();
        attack();
      });
      body.append(el("label", { className: "feel-sub gf-color" }, [el("span", { text: t(sel.label) }), swatch, select]));
    }

    for (const spec of layer.sliders) {
      const meta = SANDBOX_SLIDERS[spec.key];
      const value = Number(getPath(params, spec.path));
      const helpId = `gf-help-${spec.path.replace(".", "-")}`;
      const out = el("output", { text: formatValue(value, spec.key) });
      const input = el("input", {
        type: "range",
        min: String(meta.min),
        max: String(meta.max),
        step: String(meta.step),
        value: String(value),
        "data-gf-slider": spec.path,
        "aria-label": t(spec.label),
        "aria-describedby": helpId,
      });
      input.addEventListener("input", () => {
        setPath(params, spec.path, Number(input.value));
        out.textContent = formatValue(Number(input.value), spec.key);
        onParamsChanged();
      });
      // releasing the slider replays the hit, so the new value is seen at once
      input.addEventListener("change", () => attack());
      body.append(
        el("div", { className: "feel-slider" }, [
          el("div", { className: "feel-slider-top" }, [el("span", { text: t(spec.label) }), out]),
          input,
          el("p", { className: "gf-help", id: helpId, text: t(spec.help) }),
        ]),
      );
    }
    sync();
  }
}

function refreshControlValues(): void {
  for (const layer of LAYERS) {
    const box = layer.mount.querySelector<HTMLInputElement>("[data-gf-toggle]");
    if (box) box.checked = Boolean(getPath(params, layer.toggle));
    layer.mount.querySelectorAll<HTMLSelectElement>("[data-gf-select]").forEach((s) => {
      s.value = String(getPath(params, s.dataset.gfSelect!));
      const swatch = s.closest("label")?.querySelector<HTMLElement>(".gf-swatch");
      if (swatch) swatch.style.background = flashColorById(getPath(params, s.dataset.gfSelect!) as FlashColorId).hex;
    });
    layer.mount.querySelectorAll<HTMLInputElement>("[data-gf-slider]").forEach((i) => {
      const spec = layer.sliders.find((s) => s.path === i.dataset.gfSlider);
      if (!spec) return;
      const v = Number(getPath(params, spec.path));
      i.value = String(v);
      const out = i.closest(".feel-slider")?.querySelector("output");
      if (out) out.textContent = formatValue(v, spec.key);
    });
    layer.mount.querySelector<HTMLElement>(".feel-layer-sliders")?.classList.toggle(
      "is-off",
      !Boolean(getPath(params, layer.toggle)),
    );
  }
}

// ---- presets ---------------------------------------------------------------------------

const presetButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-gf-preset]"));
const exportName = q<HTMLElement>("#gf-export-name");

function syncPresetUi(): void {
  const id = matchingPreset(params);
  presetButtons.forEach((b) => {
    const on = b.dataset.gfPreset === id;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  exportName.textContent = id ? t(`gf.preset.${id}`) : t("gf.custom");
}

function applyPreset(id: SandboxPresetId): void {
  Object.assign(params, cloneParams(PRESETS[id]));
  refreshControlValues();
  onParamsChanged();
  attack();
}

presetButtons.forEach((b) =>
  b.addEventListener("click", () => applyPreset(b.dataset.gfPreset as SandboxPresetId)),
);
q<HTMLButtonElement>(".gf-reset").addEventListener("click", () => applyPreset(DEFAULT_PRESET));

// ---- status readout ----------------------------------------------------------------------

const statusEl = q<HTMLElement>("#gf-status");
const canvas = q<HTMLCanvasElement>("#gf-canvas");

function statusParts(): string {
  const p = params;
  const parts = [
    p.hitStop.on
      ? t("gf.st.hitstop", { v: formatValue(p.hitStop.hitstopMs, "hitstopMs") })
      : t("gf.st.off", { layer: t("gf.l1t") }),
    p.shake.on
      ? t("gf.st.shake", {
          amp: formatValue(p.shake.shakeAmp, "shakeAmp"),
          decay: formatValue(p.shake.shakeDecay, "shakeDecay"),
          freq: formatValue(p.shake.shakeFreq, "shakeFreq"),
        })
      : t("gf.st.off", { layer: t("gf.l2t") }),
    p.flash.on
      ? t("gf.st.flash", { frames: formatValue(p.flash.flashFrames, "flashFrames"), color: t(`gf.color.${p.flash.flashColor}`) })
      : t("gf.st.off", { layer: t("gf.l3t") }),
    p.knockback.on
      ? t("gf.st.knock", {
          force: formatValue(p.knockback.knockForce, "knockForce"),
          damp: formatValue(p.knockback.knockDamp, "knockDamp"),
        })
      : t("gf.st.off", { layer: t("gf.l4t") }),
    p.squash.on ? t("gf.st.squash", { v: formatValue(p.squash.squashAmount, "squashAmount") }) : t("gf.st.off", { layer: t("gf.l5t") }),
    p.sparks.on ? t("gf.st.sparks", { n: formatValue(p.sparks.sparkCount, "sparkCount") }) : t("gf.st.off", { layer: t("gf.l6t") }),
  ];
  return parts.join(" · ");
}

function showStatus(template: string): void {
  // once JS is running the line is live — drop the static key so the static
  // text pass never overwrites it again
  delete statusEl.dataset.i18n;
  statusEl.textContent = t(template, { parts: statusParts() });
}

// ---- demo ------------------------------------------------------------------------------

let demo: SandboxDemo | null = null;
let hits = 0;

function attack(): boolean {
  return demo?.attack() ?? false;
}

try {
  demo = createSandboxDemo(canvas, params);
} catch {
  const note = el("p", { className: "feel-status feel-error", role: "status", text: t("gf.demoErr") });
  canvas.replaceWith(note);
}

demo?.onHit((snap) => {
  hits++;
  // machine-readable trail of the last hit, for tests and for embedding pages
  canvas.dataset.hits = String(hits);
  canvas.dataset.lastHitstopMs = String(snap.hitstopMs);
  canvas.dataset.lastShakeAmp = String(snap.shakeAmp);
  canvas.dataset.lastShakeDecay = String(snap.shakeDecay);
  canvas.dataset.lastFlashFrames = String(snap.flashFrames);
  canvas.dataset.lastKnockForce = String(snap.knockForce);
  canvas.dataset.lastKnockDamp = String(snap.knockDamp);
  canvas.dataset.lastSquashAmount = String(snap.squashAmount);
  canvas.dataset.lastSparkCount = String(snap.sparkCount);
  showStatus("gf.statusHit");
});

q<HTMLButtonElement>(".gf-trigger").addEventListener("click", () => attack());

// Space swings from anywhere on the page — except inside a control, where the
// key already means something (a button click, a range step, typing).
window.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || e.metaKey || e.ctrlKey || e.altKey) return;
  const target = e.target as HTMLElement | null;
  const tag = target?.tagName ?? "";
  if (/^(INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY|A)$/i.test(tag) || target?.isContentEditable) return;
  e.preventDefault();
  attack();
});

// reduced motion: the shake and the squash are the two layers that move the
// whole stage or deform a body, so those are the ones it replaces with stillness
const motionSelect = q<HTMLSelectElement>("#gf-reduce-motion");
const motionKey = "pixjuice-gf-motion";
const systemMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const readMotion = (): string => {
  try {
    return localStorage.getItem(motionKey) ?? "auto";
  } catch {
    return "auto";
  }
};
motionSelect.value = ["auto", "on", "off"].includes(readMotion()) ? readMotion() : "auto";
const motionReduced = (): boolean => motionSelect.value === "on" || (motionSelect.value === "auto" && systemMotion.matches);
const applyMotion = (): void => demo?.setReducedMotion(motionReduced());
applyMotion();
motionSelect.addEventListener("change", () => {
  try {
    localStorage.setItem(motionKey, motionSelect.value);
  } catch {
    /* private mode — this session only */
  }
  applyMotion();
  attack();
});
systemMotion.addEventListener("change", applyMotion);

// ---- shareable recipe link ----------------------------------------------------------------

// ?recipe= follows every change via replaceState (no history spam); the copy
// button flushes it first so the copied URL always carries the current sliders.
let shareTimer = 0;
function syncShareUrl(): void {
  const url = buildRecipeUrl(location.origin, location.pathname, location.search, location.hash, serializeSandbox(params));
  history.replaceState(null, "", url);
}
function scheduleShareSync(): void {
  clearTimeout(shareTimer);
  shareTimer = window.setTimeout(syncShareUrl, 250);
}

/**
 * Clipboard with a fallback ladder: the async Clipboard API, then a hidden
 * textarea + the legacy copy command (http previews, older browsers), and
 * finally a manual selection the user can copy with Ctrl/⌘+C.
 */
async function copyText(text: string, selectOnFailure: HTMLElement | null): Promise<"clipboard" | "legacy" | "manual"> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return "clipboard";
    }
  } catch {
    /* fall through to the legacy path */
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.className = "gf-copy-fallback";
  document.body.append(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  if (ok) return "legacy";
  if (selectOnFailure) {
    const range = document.createRange();
    range.selectNodeContents(selectOnFailure);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }
  return "manual";
}

const shareBtn = q<HTMLButtonElement>(".gf-share");
const shareStatus = q<HTMLElement>("#gf-share-status");
const shareUrlBox = q<HTMLInputElement>("#gf-share-url");
let shareLabelTimer = 0;

shareBtn.addEventListener("click", async () => {
  clearTimeout(shareTimer);
  syncShareUrl();
  const url = location.href;
  const how = await copyText(url, shareUrlBox);
  shareUrlBox.value = url;
  if (how === "manual") {
    shareUrlBox.hidden = false;
    shareUrlBox.focus();
    shareUrlBox.select();
    shareStatus.textContent = t("gf.shareManual");
    return;
  }
  shareStatus.textContent = t("gf.shareDone");
  shareBtn.textContent = t("gf.shareDone");
  clearTimeout(shareLabelTimer);
  shareLabelTimer = window.setTimeout(() => {
    shareBtn.textContent = t("gf.share");
  }, 1400);
});

// ---- engine code panel ---------------------------------------------------------------------

const codebox = q<HTMLElement>("#gf-codebox");
const ENGINES: { id: SandboxEngine; label: string }[] = [
  { id: "godot", label: "gf.godotTab" },
  { id: "unity", label: "gf.unityTab" },
  { id: "phaser", label: "gf.phaserTab" },
];
let engine: SandboxEngine = "godot";
let activeFile = "hit_feel.gd";
let currentCode = "";
let copyStatusTimer = 0;

function renderCodebox(): void {
  const tabs = buildSandboxCodeTabs(params);
  const mine = tabs.filter((x) => x.engine === engine);
  if (!mine.some((x) => x.id === activeFile)) activeFile = mine[0].id;
  const active = mine.find((x) => x.id === activeFile) ?? mine[0];
  currentCode = active.code;

  codebox.replaceChildren();
  const engines = el("div", { className: "codebox-tabs feel-engine-tabs", role: "tablist" });
  for (const e of ENGINES) {
    engines.append(
      el("button", {
        className: "codebox-tab" + (engine === e.id ? " on" : ""),
        type: "button",
        role: "tab",
        text: t(e.label),
        "aria-selected": String(engine === e.id),
        "data-gf-engine": e.id,
        onclick: () => {
          engine = e.id;
          renderCodebox();
        },
      }),
    );
  }
  const files = el("div", { className: "codebox-tabs feel-file-tabs", role: "tablist" });
  for (const tab of mine) {
    files.append(
      el("button", {
        className: "codebox-tab" + (tab.id === activeFile ? " on" : ""),
        type: "button",
        role: "tab",
        text: tab.label,
        "aria-selected": String(tab.id === activeFile),
        "data-gf-file": tab.id,
        onclick: () => {
          activeFile = tab.id;
          renderCodebox();
        },
      }),
    );
  }
  const pre = el("pre", { className: "codebox-pre feel-code-pre gf-code-pre" });
  const actions = el("div", { className: "codebox-actions" });
  const copyStatus = el("span", { className: "gf-copy-status", role: "status", "aria-live": "polite" });
  const copy = el("button", {
    className: "tpl-btn",
    type: "button",
    text: t("gf.copy"),
    "data-gf-copy": "",
    onclick: async () => {
      const how = await copyText(currentCode, pre);
      if (how === "manual") {
        copyStatus.textContent = t("gf.copyManual");
        return;
      }
      copyStatus.textContent = t("gf.copyOk");
      copy.textContent = t("gf.copyOk");
      clearTimeout(copyStatusTimer);
      copyStatusTimer = window.setTimeout(() => {
        copy.textContent = t("gf.copy");
      }, 1400);
    },
  });
  actions.append(copyStatus, copy);
  pre.append(el("code", { text: currentCode }));
  codebox.append(engines, files, actions, pre);
}

// ---- param change fan-out -------------------------------------------------------------------

function onParamsChanged(): void {
  syncPresetUi();
  showStatus("gf.statusReady");
  renderCodebox();
  scheduleShareSync();
}

// ---- boot -----------------------------------------------------------------------------------

buildControls();
syncPresetUi();
renderCodebox();
showStatus("gf.statusReady");
if (shared) q<HTMLElement>("#gf-shared-note").removeAttribute("hidden");
applyStaticText(document);
// the static pass re-applies the status key's text; the live line wins again
showStatus("gf.statusReady");
onLocaleChange(() => {
  applyStaticText(document);
  buildControls();
  syncPresetUi();
  renderCodebox();
  showStatus(hits ? "gf.statusHit" : "gf.statusReady");
  document.title = `${t("gf.h1")} – PixJuice`;
});
document.title = `${t("gf.h1")} – PixJuice`;
