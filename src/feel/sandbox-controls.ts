import type * as model from "./sandbox-params";
import type { FlashColorId, SandboxParams, SandboxSliderKey } from "./sandbox-params";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

interface SliderSpec {
  path: string;
  key: SandboxSliderKey;
  label: string; // i18n key
  help: string; // i18n key
}

interface LayerSpec {
  id: string;
  toggle: string; // top-level switch, e.g. "hitStop.on"
  sliders: SliderSpec[];
  selects?: { path: string; label: string }[]; // enumerated values (flash color)
}

export const LAYERS: LayerSpec[] = [
  {
    id: "hitStop",
    toggle: "hitStop.on",
    sliders: [{ path: "hitStop.hitstopMs", key: "hitstopMs", label: "gf.pHitstop", help: "gf.hHitstop" }],
  },
  {
    id: "shake",
    toggle: "shake.on",
    sliders: [
      { path: "shake.shakeAmp", key: "shakeAmp", label: "gf.pShakeAmp", help: "gf.hShakeAmp" },
      { path: "shake.shakeDecay", key: "shakeDecay", label: "gf.pShakeDecay", help: "gf.hShakeDecay" },
      { path: "shake.shakeFreq", key: "shakeFreq", label: "gf.pShakeFreq", help: "gf.hShakeFreq" },
    ],
  },
  {
    id: "flash",
    toggle: "flash.on",
    sliders: [{ path: "flash.flashFrames", key: "flashFrames", label: "gf.pFlashFrames", help: "gf.hFlashFrames" }],
    selects: [{ path: "flash.flashColor", label: "gf.pFlashColor" }],
  },
  {
    id: "knockback",
    toggle: "knockback.on",
    sliders: [
      { path: "knockback.knockForce", key: "knockForce", label: "gf.pKnockForce", help: "gf.hKnockForce" },
      { path: "knockback.knockDamp", key: "knockDamp", label: "gf.pKnockDamp", help: "gf.hKnockDamp" },
    ],
  },
  {
    id: "squash",
    toggle: "squash.on",
    sliders: [{ path: "squash.squashAmount", key: "squashAmount", label: "gf.pSquash", help: "gf.hSquash" }],
  },
  {
    id: "sparks",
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
export function formatValue(v: number, key: SandboxSliderKey, sliders: typeof model.SANDBOX_SLIDERS): string {
  const meta = sliders[key];
  const d = digits(meta.step);
  const num = d === 0 ? String(Math.round(v)) : String(Number(v.toFixed(d)));
  return meta.unit ? `${num} ${meta.unit}` : num;
}

const esc = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export function renderSandboxControls(
  layer: LayerSpec,
  params: SandboxParams,
  t: Translate,
  model: Pick<typeof import("./sandbox-params"), "getPath" | "SANDBOX_SLIDERS" | "FLASH_COLORS">,
): string {
  const { getPath, SANDBOX_SLIDERS, FLASH_COLORS } = model;
  const active = Boolean(getPath(params, layer.toggle));
  const selects = (layer.selects ?? []).map((spec) => {
    const selected = getPath(params, spec.path) as FlashColorId;
    const swatch = FLASH_COLORS.find((color) => color.id === selected)?.hex ?? FLASH_COLORS[0].hex;
    const options = FLASH_COLORS.map(({ id }) =>
      `<option value="${id}"${selected === id ? " selected" : ""}>${esc(t(`gf.color.${id}`))}</option>`,
    );
    return `<label class="feel-sub gf-color"><span>${esc(t(spec.label))}</span><span class="gf-swatch" aria-hidden="true" style="background:${swatch}"></span><select data-gf-select="${spec.path}">${options.join("")}</select></label>`;
  });
  const sliders = layer.sliders.map((spec) => {
    const meta = SANDBOX_SLIDERS[spec.key];
    const value = Number(getPath(params, spec.path));
    const helpId = `gf-help-${spec.path.replace(".", "-")}`;
    const label = esc(t(spec.label));
    return `<div class="feel-slider">
      <div class="feel-slider-top"><span>${label}</span><output>${formatValue(value, spec.key, SANDBOX_SLIDERS)}</output></div>
      <input type="range" min="${meta.min}" max="${meta.max}" step="${meta.step}" value="${value}" data-gf-slider="${spec.path}" aria-label="${label}" aria-describedby="${helpId}">
      <p class="gf-help" id="${helpId}">${esc(t(spec.help))}</p>
    </div>`;
  });
  return `<label class="feel-switch">
    <input type="checkbox" data-gf-toggle="${layer.id}" aria-label="${esc(t("feel.layerOn"))}"${active ? " checked" : ""}>
    <span class="feel-switch-track" aria-hidden="true"></span>
  </label><div class="feel-layer-sliders${active ? "" : " is-off"}">${selects.join("")}${sliders.join("")}</div>`;
}

export function statusParts(p: SandboxParams, t: Translate, sliders: typeof model.SANDBOX_SLIDERS): string {
  const parts = [
    p.hitStop.on
      ? t("gf.st.hitstop", { v: formatValue(p.hitStop.hitstopMs, "hitstopMs", sliders) })
      : t("gf.st.off", { layer: t("gf.l1t") }),
    p.shake.on
      ? t("gf.st.shake", {
          amp: formatValue(p.shake.shakeAmp, "shakeAmp", sliders),
          decay: formatValue(p.shake.shakeDecay, "shakeDecay", sliders),
          freq: formatValue(p.shake.shakeFreq, "shakeFreq", sliders),
        })
      : t("gf.st.off", { layer: t("gf.l2t") }),
    p.flash.on
      ? t("gf.st.flash", { frames: formatValue(p.flash.flashFrames, "flashFrames", sliders), color: t(`gf.color.${p.flash.flashColor}`) })
      : t("gf.st.off", { layer: t("gf.l3t") }),
    p.knockback.on
      ? t("gf.st.knock", {
          force: formatValue(p.knockback.knockForce, "knockForce", sliders),
          damp: formatValue(p.knockback.knockDamp, "knockDamp", sliders),
        })
      : t("gf.st.off", { layer: t("gf.l4t") }),
    p.squash.on ? t("gf.st.squash", { v: formatValue(p.squash.squashAmount, "squashAmount", sliders) }) : t("gf.st.off", { layer: t("gf.l5t") }),
    p.sparks.on ? t("gf.st.sparks", { n: formatValue(p.sparks.sparkCount, "sparkCount", sliders) }) : t("gf.st.off", { layer: t("gf.l6t") }),
  ];
  return parts.join(" · ");
}
