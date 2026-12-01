// The editor: one effect on stage, every dial within reach. Changes render live and export as real files.

import "./style.css";
import { PAL, BACKDROPS } from "pixelfx";
import type { FxModule } from "pixelfx";
import {
  actFacts,
  defaultPalette,
  exportBase,
  frameCount,
  isScreen,
  normalizeEntry,
  type CatalogEntry,
} from "./lib/fxinfo";
import { Player, defaultStyle, type PlayerStyle } from "./lib/player";
import {
  buildApng,
  buildGif,
  canvasToBlob,
  download,
  exportCurrentFrame,
  renderBareFrames,
  sheetCanvas,
  sheetJson,
} from "./lib/exports";
import { godotSpriteFrames, phaserAtlas, unitySliceSpec, type EngineSheet } from "./lib/engine-exports";
import { sheetLayout } from "./lib/sheet-layout";
import {
  PALETTE_MAX_STOPS, PALETTE_NAME_LIMIT, PALETTE_PREFIX, deletePalette, importedRamp,
  parsePastedPalette, readPalettes, savePalette, type PersonalPalette,
} from "./lib/editor-palettes";
import { fetchLospecPalette, isLospecSlug } from "./lib/lospec";
import { HANDOFF_PATHS, storeToolHandoff, type HandoffTarget } from "./lib/tool-handoff";
import { makeZip, type ZipEntry } from "./lib/zip";
import { familyForCategory, sfx, type SfxDials, type SfxFamily } from "./lib/sfx";
import { encodeSfx, oggSupported, SFX_LICENSE, type SfxFormat } from "./lib/sfxenc";
import { applyStaticText, fxDesc, fxName, getLocale, mountLangSwitcher, onLocaleChange, t } from "./lib/i18n";
import { effectCategory } from "./lib/effects-routes";
import { mountToolsMenu } from "./lib/navmenu";
import { isFav, onFavChange, toggleFav } from "./lib/favorites";

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  kids: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}

// The pixelfx sources, verbatim: bundled at build time as lazy ?raw chunks keyed by their
// node_modules path ("exhaustive" lifts glob's default node_modules ignore), fetched on demand.
const fxSources = import.meta.glob("/node_modules/pixelfx/src/fx/**/*.js", {
  query: "?raw",
  import: "default",
  exhaustive: true,
});

// The effect modules themselves, lazy: the editor fetches only the one effect it opens
// (the home page's catalog loads them all — see lib/catalog.ts).
const fxMods = import.meta.glob("/node_modules/pixelfx/src/fx/**/*.js", { exhaustive: true });

// Palette presets: upstream ramps, two renamed for the menu ("poison" → toxic, "stone" → mono).
const PRESETS: { value: string; label: string }[] = (
  [
    ["fire", "fire"], ["ember", "ember"], ["lava", "lava"], ["ice", "ice"], ["water", "water"],
    ["electric", "electric"], ["volt", "volt"], ["poison", "toxic"], ["holy", "holy"], ["heal", "heal"],
    ["arcane", "arcane"], ["shadow", "shadow"], ["blood", "blood"], ["gold", "gold"], ["leaf", "leaf"],
    ["wood", "wood"], ["earth", "earth"], ["stone", "mono"], ["metal", "metal"], ["bone", "bone"],
    ["neon", "neon"], ["cyber", "cyber"], ["matrix", "matrix"], ["candy", "candy"], ["smoke", "smoke"],
    ["dust", "dust"], ["night", "night"],
  ] as [string, string][]
).map(([value, label]) => ({ value, label }));

function hexToRgb(h: string): [number, number, number] {
  const v = parseInt(h.replace("#", "").slice(0, 6), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.round(n).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}
function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}
/** A 9-stop dark-to-bright ramp through the three custom picks, shaped like the upstream ramps. */
function rampFrom3(a: string, b: string, c: string): string[] {
  return Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return t < 0.5 ? mixHex(a, b, t * 2) : mixHex(b, c, (t - 0.5) * 2);
  });
}
/** First / middle / last stop of a ramp — what the three custom color inputs show. */
function anchors(ramp: string[]): [string, string, string] {
  return [ramp[0], ramp[Math.floor((ramp.length - 1) / 2)], ramp[ramp.length - 1]];
}

/** FNV-1a: a stable per-effect fallback seed, so an effect always sounds like itself. */
function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---- shareable look: the Look dials ride in the query string (?pal / ramp / seed / flip / ang /
//      glow / spd / bg / actor), defaults omitted, next to the sound's sfx* params

const HEX6 = /^[0-9a-f]{6}$/i;
const PRESET_KEYS = new Set(PRESETS.map((p) => p.value));

/** Apply any look carried by the URL onto `style`; returns the palette menu value to show. */
function readLookUrl(style: PlayerStyle, entry: CatalogEntry): string {
  const q = new URLSearchParams(location.search);
  const num = (k: string, lo: number, hi: number): number | null => {
    const v = q.get(k);
    if (v === null || v === "" || !Number.isFinite(+v)) return null;
    return Math.min(hi, Math.max(lo, +v));
  };
  let palKey = "";
  const pal = q.get("pal");
  const ramp = q.get("ramp")?.split("-") ?? [];
  if (pal && PRESET_KEYS.has(pal) && PAL[pal]) {
    style.palette = PAL[pal];
    palKey = pal;
  } else if (ramp.length >= 2 && ramp.length <= PALETTE_MAX_STOPS && ramp.every((h) => HEX6.test(h))) {
    style.palette = ramp.map((h) => `#${h.toLowerCase()}`);
    palKey = "custom";
  }
  const seed = num("seed", 0, 999_999);
  if (seed !== null) style.seed = Math.round(seed);
  const flip = q.get("flip") ?? "";
  style.flipH = flip.includes("h");
  style.flipV = flip.includes("v");
  style.angle = Math.round(num("ang", 0, 360) ?? style.angle);
  style.light = num("glow", 0, 2) ?? style.light;
  const spd = num("spd", 0.25, 3);
  if (spd !== null) style.speed = Math.round(spd * 4) / 4; // the slider's 0.25 steps
  const bg = q.get("bg");
  if (bg && (bg === "none" || (BACKDROPS as readonly string[]).includes(bg))) style.backdrop = bg;
  if (q.get("actor") === "0" && (entry.mod.act || entry.meta.actor)) style.actor = false;
  return palKey;
}

function syncEditorHeading(entry: CatalogEntry): void {
  const name = fxName(entry);
  document.title = t("title.fx", { name });
  const crumb = document.querySelector("#ed-crumb");
  if (crumb) crumb.textContent = t("ed.crumbFx", { name });
  const heading = document.querySelector("#ed-heading");
  if (heading) heading.textContent = name;
}

function runEditor(entry: CatalogEntry): void {
  const meta = entry.meta;
  const base = exportBase(entry);
  const family: SfxFamily = familyForCategory(entry.cat);
  const wide = isScreen(meta);
  const ASPECT = wide ? 16 / 9 : 6 / 5;
  const PAD = wide ? 1 : 1.25;

  syncEditorHeading(entry);

  // ---- meta strip (kept compact so the pinned stage never outgrows the viewport)

  const desc = $<HTMLParagraphElement>("#fx-desc");
  desc.textContent = fxDesc(entry);
  desc.hidden = !meta.desc;

  function renderFacts(): void {
    const facts: [string, string][] = [
      [t("ed.fSize"), `${meta.size[0]} × ${meta.size[1]}`],
      [t("ed.fFps"), String(meta.fps ?? 30)],
      [t("ed.fLen"), meta.loop ? t("ed.fLenLoop", { n: meta.duration.toFixed(2) }) : `${meta.duration.toFixed(2)}s`],
      [t("ed.fFrames"), String(frameCount(meta))],
    ];
    if (entry.mod.act) facts.push([t("ed.fAct"), actFacts(entry.mod, meta, t)]);
    $("#fx-facts").replaceChildren(
      ...facts.map(([k, v]) => el("div", {}, [el("dt", { textContent: k }), el("dd", { textContent: v })])),
    );
  }
  renderFacts();

  const tags = $("#fx-tags");
  tags.replaceChildren(...(meta.tags ?? []).map((tag) => el("span", { textContent: tag })));
  tags.hidden = !meta.tags?.length;

  // "more" only when the two-line clamp actually trims the description
  const more = $<HTMLButtonElement>("#fx-more");
  requestAnimationFrame(() => {
    if (!desc.hidden) more.hidden = desc.scrollHeight <= desc.clientHeight + 1;
  });
  more.addEventListener("click", () => {
    const open = desc.classList.toggle("open");
    more.textContent = open ? t("ed.less") : t("ed.more");
    more.setAttribute("aria-expanded", String(open));
  });

  // ---- stage

  const style = defaultStyle(entry);
  const homeStyle = defaultStyle(entry); // what "reset look" returns to
  const lookPreset = readLookUrl(style, entry); // a shared look link restores its dials

  // the look is mirrored into the URL as it changes (debounced: browsers cap replaceState rates)
  let lookTimer = 0;
  function writeLookUrl(): void {
    clearTimeout(lookTimer);
    lookTimer = window.setTimeout(flushLookUrl, 160);
  }
  function flushLookUrl(): void {
    clearTimeout(lookTimer);
    const u = new URL(location.href);
    const set = (k: string, v: string | null) => (v === null ? u.searchParams.delete(k) : u.searchParams.set(k, v));
    const palSel = document.querySelector<HTMLSelectElement>("#pal")?.value ?? "";
    const preset = style.palette && PRESET_KEYS.has(palSel) ? palSel : null;
    set("pal", preset);
    set("ramp", style.palette && !preset ? style.palette.map((h) => h.replace("#", "").slice(0, 6)).join("-") : null);
    set("seed", style.seed === null ? null : String(style.seed));
    set("flip", style.flipH || style.flipV ? `${style.flipH ? "h" : ""}${style.flipV ? "v" : ""}` : null);
    set("ang", style.angle ? String(style.angle) : null);
    set("glow", style.light !== homeStyle.light ? style.light.toFixed(2) : null);
    set("spd", style.speed !== 1 ? String(style.speed) : null);
    set("bg", style.backdrop !== homeStyle.backdrop ? style.backdrop : null);
    set("actor", style.actor ? null : "0");
    try {
      history.replaceState(null, "", u);
    } catch {
      /* rate-limited — the next change writes it again */
    }
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) style.playing = false;
  const stage = $<HTMLCanvasElement>("#stage");
  const stagewrap = $(".stagewrap");
  const player = new Player(stage, entry, ASPECT, PAD, style);
  if (reduced) player.seek(meta.duration * 0.4);

  // The desktop shell pins the preview by giving the tool exactly one viewport; the stage
  // then sizes itself to its box at a whole-pixel scale (editor.ts never stretches it to
  // the column). Phone keeps the CSS letterbox (object-fit) instead of inline sizes.
  document.documentElement.style.setProperty("--ed-head", `${$(".head").offsetHeight}px`);
  const desktop = matchMedia("(min-width: 941px)");
  // preview zoom: "fit" (largest whole-pixel scale) or a fixed 1×/2×/4× to judge the art at game size
  const ZOOMS = ["fit", "1", "2", "4"] as const;
  let zoom: (typeof ZOOMS)[number] = "fit";
  function fitStage(): void {
    // the pane owns all scrolling on desktop — the page (and its footer) can't intrude
    document.body.classList.toggle("ed-fixed", desktop.matches);
    stagewrap.classList.toggle("zoomed", zoom !== "fit");
    if (zoom !== "fit") {
      const k = +zoom;
      stage.style.width = `${player.W * k}px`;
      stage.style.height = `${player.H * k}px`;
      stage.style.imageRendering = "pixelated";
      return;
    }
    if (!desktop.matches) {
      stage.style.width = stage.style.height = stage.style.imageRendering = "";
      return;
    }
    player.fitToBox(stagewrap.clientWidth, stagewrap.clientHeight);
  }
  fitStage();
  addEventListener("resize", fitStage);

  const homeSeed = hashSeed(entry.id);
  const sfxSeed = () => style.seed ?? homeSeed;

  /** Recreate the effect instance without firing the synced SFX (palette tweaks aren't restarts).
   *  It stays on the same moment, so a paused frame can be recolored without jumping to 0. */
  function quietRefresh() {
    const cb = player.onRestart;
    player.onRestart = null;
    const keep = shownT();
    player.refresh();
    player.seek(keep);
    player.onRestart = cb;
    writeLookUrl();
  }

  // ---- transport

  const playBtn = $<HTMLButtonElement>("#play");
  const scrub = $<HTMLInputElement>("#scrub");
  const timeLbl = $("#time");
  let scrubbing = false;

  function shownT(): number {
    const { from, to } = player.span();
    return meta.loop ? ((player.t % to) + to) % to : Math.min(Math.max(player.t, from), to);
  }

  const FPS = meta.fps ?? 30;
  const frameLbl = $("#frame-lbl");
  /** The frame grid of the current span (act wind-up included), and where the playhead sits on it. */
  function frameInfo(): { from: number; total: number; idx: number } {
    const { from, to } = player.span();
    const total = Math.max(1, Math.round((to - from) * FPS) + (meta.loop ? 0 : 1));
    const idx = Math.min(total - 1, Math.max(0, Math.round((shownT() - from) * FPS)));
    return { from, total, idx };
  }
  function syncTransport() {
    const { from, to } = player.span();
    timeLbl.textContent = `${shownT().toFixed(2)}s / ${to.toFixed(2)}s`;
    if (!scrubbing) scrub.value = String(Math.round(((shownT() - from) / (to - from || 1)) * 1000));
    const { total, idx } = frameInfo();
    frameLbl.textContent = t("ed.frameOf", { i: idx + 1, n: total });
  }
  /** Pause and move the playhead by whole frames (loops wrap, one-shots clamp). */
  function stepFrame(d: number): void {
    setPlaying(false);
    const { from, total, idx } = frameInfo();
    const n = meta.loop ? (((idx + d) % total) + total) % total : Math.min(total - 1, Math.max(0, idx + d));
    player.seek(from + n / FPS);
  }
  $("#step-prev").addEventListener("click", () => stepFrame(-1));
  $("#step-next").addEventListener("click", () => stepFrame(1));

  // only a live drag holds the thumb; a focused-but-idle scrubber keeps following playback
  scrub.addEventListener("pointerdown", () => (scrubbing = true));
  for (const ev of ["pointerup", "pointercancel", "change", "blur"])
    scrub.addEventListener(ev, () => (scrubbing = false));
  scrub.addEventListener("input", () => {
    const { from, to } = player.span();
    player.seek(from + ((to - from) * +scrub.value) / 1000);
  });

  function setPlaying(p: boolean) {
    style.playing = p;
    playBtn.textContent = p ? t("ed.pause") : t("ed.play");
    playBtn.setAttribute("aria-pressed", String(p));
  }
  playBtn.addEventListener("click", () => setPlaying(!style.playing));
  $("#replay-btn").addEventListener("click", () => {
    setPlaying(true);
    player.restart();
  });

  // ---- look: palette

  const pal = $<HTMLSelectElement>("#pal");
  const swatches = $("#swatches");
  const custom = ["#c0", "#c1", "#c2"].map((s) => $<HTMLInputElement>(s));

  // options carry refs so a language switch can relabel them without losing the selection
  const defOpt = el("option", { value: "" });
  const presetOpts = PRESETS.map((p) => ({ p, opt: el("option", { value: p.value }) }));
  const customOpt = el("option", { value: "custom" });
  function relabelPal(): void {
    defOpt.textContent = t("ed.palDefault", { name: fxName(entry) });
    customOpt.textContent = t("ed.palCustom");
    for (const { p, opt } of presetOpts) opt.textContent = t(`pal.${p.label}`);
  }
  relabelPal();
  pal.append(defOpt, ...presetOpts.map(({ opt }) => opt), customOpt);

  function currentRamp(): string[] | null {
    return style.palette ?? defaultPalette(entry);
  }
  function paintSwatches() {
    const ramp = currentRamp() ?? [];
    // same stop count: refresh in place so an open color picker isn't yanked mid-edit
    if (swatches.children.length === ramp.length) {
      [...swatches.children].forEach((node, i) => {
        const lab = node as HTMLLabelElement;
        lab.style.background = ramp[i];
        lab.title = t("ed.stopTitle", { i: i + 1, color: ramp[i] });
        const inp = lab.firstElementChild as HTMLInputElement;
        inp.value = ramp[i];
        inp.setAttribute("aria-label", t("ed.stopAria", { i: i + 1 }));
      });
      return;
    }
    swatches.replaceChildren(
      ...ramp.map((c, i) => {
        // the input is invisible but fills the swatch, so clicking it opens the native picker
        const inp = el("input", { type: "color", value: c, ariaLabel: t("ed.stopAria", { i: i + 1 }) });
        inp.addEventListener("input", () => {
          const next = [...(currentRamp() ?? [])];
          next[i] = inp.value;
          pal.value = "custom";
          applyPalette(next);
        });
        const lab = el("label", { className: "swatch", title: t("ed.stopTitle", { i: i + 1, color: c }) }, [inp]);
        lab.style.background = c;
        return lab;
      }),
    );
  }
  function syncCustomInputs() {
    const ramp = currentRamp();
    if (!ramp?.length) return;
    const [a, m, z] = anchors(ramp);
    custom[0].value = a;
    custom[1].value = m;
    custom[2].value = z;
  }
  /** The one recolor path: swap the palette, re-render now (works while paused too). */
  function applyPalette(p: string[] | null) {
    style.palette = p;
    quietRefresh();
    paintSwatches();
    syncCustomInputs();
  }
  function applyCustom() {
    applyPalette(rampFrom3(custom[0].value, custom[1].value, custom[2].value));
  }
  pal.addEventListener("change", () => {
    if (pal.value === "") applyPalette(null);
    else if (pal.value === "custom") applyCustom();
    else applyPalette(PAL[pal.value]);
  });
  for (const c of custom)
    c.addEventListener("input", () => {
      pal.value = "custom";
      applyCustom();
    });
  $("#pal-reset").addEventListener("click", () => {
    pal.value = "";
    applyPalette(null);
  });
  pal.value = lookPreset;
  paintSwatches();
  syncCustomInputs();

  const paletteInput = $<HTMLTextAreaElement>("#palette-input");
  const paletteName = $<HTMLInputElement>("#palette-name");
  const paletteSaved = $<HTMLSelectElement>("#palette-saved");
  const paletteApply = $<HTMLButtonElement>("#palette-apply");
  const paletteDelete = $<HTMLButtonElement>("#palette-delete");
  const paletteImport = $<HTMLButtonElement>("#palette-import");
  const paletteNote = $("#palette-note");
  let savedPalettes: PersonalPalette[] = [];

  function paletteStatus(message: string, ok = false): void {
    paletteNote.textContent = message;
    paletteNote.classList.toggle("export-ok", ok);
  }

  function syncSavedPalettes(preferred = paletteSaved.value): void {
    try {
      savedPalettes = readPalettes(localStorage);
    } catch {
      savedPalettes = [];
      paletteStatus(t("r4.paletteStorageFail"));
    }
    paletteSaved.replaceChildren(
      ...savedPalettes.map(({ name }) => el("option", { value: name, textContent: name })),
    );
    if (savedPalettes.some(({ name }) => name === preferred)) paletteSaved.value = preferred;
    if (!savedPalettes.length) {
      paletteSaved.append(el("option", { value: "", textContent: t("r4.paletteEmpty") }));
    }
    paletteSaved.disabled = paletteApply.disabled = paletteDelete.disabled = !savedPalettes.length;
  }
  syncSavedPalettes();
  addEventListener("storage", (event) => {
    if (event.key === null || event.key.startsWith(PALETTE_PREFIX)) syncSavedPalettes();
  });

  function selectRamp(ramp: string[]): void {
    pal.value = "custom";
    applyPalette(ramp);
    flushLookUrl();
  }
  $("#palette-save-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = paletteName.value.trim();
    const ramp = currentRamp();
    if (!name || !ramp || ramp.length < 2 || ramp.length > PALETTE_MAX_STOPS) {
      paletteStatus(t("r4.paletteSaveInvalid"));
      return;
    }
    try {
      savePalette(localStorage, name, ramp);
      syncSavedPalettes(name);
      paletteStatus(t("r4.paletteSavedNote", { name }), true);
    } catch {
      paletteStatus(t("r4.paletteStorageFail"));
    }
  });
  paletteApply.addEventListener("click", () => {
    const saved = savedPalettes.find(({ name }) => name === paletteSaved.value);
    if (!saved) return;
    selectRamp(saved.ramp);
    paletteName.value = saved.name;
    paletteStatus(t("r4.paletteApplied", { name: saved.name }), true);
  });
  paletteDelete.addEventListener("click", () => {
    const name = paletteSaved.value;
    if (!name) return;
    try {
      deletePalette(localStorage, name);
      syncSavedPalettes();
      if (paletteName.value === name) paletteName.value = "";
      paletteStatus(t("r4.paletteDeleted", { name }), true);
    } catch {
      paletteStatus(t("r4.paletteStorageFail"));
    }
  });
  $("#palette-import-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (paletteImport.disabled) return;
    const text = paletteInput.value.trim();
    let colors = parsePastedPalette(text);
    let name = t("r4.paletteHexName");
    if (!colors.length && isLospecSlug(text)) {
      paletteImport.disabled = true;
      paletteStatus(t("pa.lospecFetching"));
      try {
        ({ name, colors } = await fetchLospecPalette(text));
      } catch {
        paletteStatus(t("pa.lospecFail"));
        return;
      } finally {
        paletteImport.disabled = false;
      }
    }
    const ramp = importedRamp(colors);
    if (!ramp.length) {
      paletteStatus(t("r4.paletteInputInvalid"));
      return;
    }
    selectRamp(ramp);
    paletteName.value = name.slice(0, PALETTE_NAME_LIMIT);
    paletteStatus(t("r4.paletteImported", { name, count: ramp.length }), true);
  });

  // ---- look: seed, mirror, angle, glow

  const seedIn = $<HTMLInputElement>("#seed");
  seedIn.addEventListener("input", () => {
    const n = Math.round(+seedIn.value);
    style.seed = seedIn.value !== "" && !Number.isNaN(n) ? Math.max(0, Math.min(999_999, n)) : null;
    quietRefresh();
    writeSfxUrl(); // the visual seed feeds the sound seed until a variant is rolled
  });
  $("#dice").addEventListener("click", () => {
    seedIn.value = String(Math.floor(Math.random() * 1_000_000));
    style.seed = +seedIn.value;
    quietRefresh();
    writeSfxUrl();
  });

  const flipHBtn = $<HTMLButtonElement>("#flip-h");
  const flipVBtn = $<HTMLButtonElement>("#flip-v");
  for (const [btn, key] of [
    [flipHBtn, "flipH"],
    [flipVBtn, "flipV"],
  ] as [HTMLButtonElement, "flipH" | "flipV"][]) {
    btn.addEventListener("click", () => {
      style[key] = !style[key];
      btn.setAttribute("aria-pressed", String(style[key]));
      quietRefresh();
    });
  }

  const angle = $<HTMLInputElement>("#angle");
  const angleVal = $("#angle-val");
  angle.addEventListener("input", () => {
    style.angle = +angle.value;
    angleVal.textContent = `${angle.value}°`;
    quietRefresh();
  });

  const glow = $<HTMLInputElement>("#glow");
  const glowVal = $("#glow-val");
  glow.addEventListener("input", () => {
    style.light = +glow.value;
    glowVal.textContent = (+glow.value).toFixed(2);
    quietRefresh();
  });

  // ---- look: backdrop, character, replay, speed

  const bgs = $("#bgs");
  const BG_KINDS = ["none", ...BACKDROPS];
  const bgBtns: HTMLButtonElement[] = [];
  for (const kind of BG_KINDS) {
    const b = el("button", { className: "btn", type: "button", textContent: t(`bg.${kind}`) });
    b.addEventListener("click", () => {
      player.setBg(kind);
      syncBg();
    });
    bgs.append(b);
    bgBtns.push(b);
  }
  function relabelBgs(): void {
    BG_KINDS.forEach((kind, i) => (bgBtns[i].textContent = t(`bg.${kind}`)));
  }
  function syncBg() {
    [...bgs.children].forEach((b, i) =>
      (b as HTMLButtonElement).setAttribute("aria-pressed", String(BG_KINDS[i] === style.backdrop)),
    );
    // no backdrop = real transparency: show it as a checkerboard, not as a dark fill
    stagewrap.classList.toggle("checker", style.backdrop === "none");
    writeLookUrl();
  }
  function cycleBg(): void {
    player.setBg(BG_KINDS[(BG_KINDS.indexOf(style.backdrop) + 1) % BG_KINDS.length]);
    syncBg();
  }
  syncBg();

  const actorRow = $("#actor-row");
  const actorBtn = $<HTMLButtonElement>("#actor");
  if (!entry.mod.act && !meta.actor) actorRow.hidden = true;
  function syncActor() {
    actorBtn.setAttribute("aria-pressed", String(style.actor));
    actorBtn.textContent = style.actor ? t("ed.shown") : t("ed.hidden");
  }
  actorBtn.addEventListener("click", () => {
    style.actor = !style.actor;
    syncActor();
    player.layout(ASPECT, PAD); // acting vs. lone fx changes the stage geometry
    fitStage(); // …and the new bitmap needs to re-fit the box at a whole-pixel scale
    writeLookUrl();
  });
  syncActor();

  const replayRow = $("#replay-row");
  const replayBtn = $<HTMLButtonElement>("#replay");
  if (meta.loop) replayRow.hidden = true; // loops don't need auto-replay
  replayBtn.textContent = style.replay ? t("ed.autoOn") : t("ed.off");
  replayBtn.addEventListener("click", () => {
    style.replay = !style.replay;
    replayBtn.setAttribute("aria-pressed", String(style.replay));
    replayBtn.textContent = style.replay ? t("ed.autoOn") : t("ed.off");
  });

  const speed = el("input", { type: "range", id: "speed", className: "grow", min: "0.25", max: "3", step: "0.25", value: "1" });
  const speedVal = el("span", { className: "val", textContent: "1.00×" });
  const speedLabel = el("label", { htmlFor: "speed", textContent: t("ed.speed") });
  const speedBtns = [...document.querySelectorAll<HTMLButtonElement>("#speed-seg [data-speed]")];
  function setSpeed(v: number): void {
    style.speed = Math.min(3, Math.max(0.25, v));
    speed.value = String(style.speed);
    speedVal.textContent = `${style.speed.toFixed(2)}×`;
    for (const b of speedBtns) b.setAttribute("aria-pressed", String(+b.dataset.speed! === style.speed));
    writeLookUrl();
  }
  speed.addEventListener("input", () => setSpeed(+speed.value));
  for (const b of speedBtns) b.addEventListener("click", () => setSpeed(+b.dataset.speed!));
  $("#speed-row").append(speedLabel, speed, speedVal);

  // ---- preview zoom
  const zoomBtns = [...document.querySelectorAll<HTMLButtonElement>("#zoom-seg [data-zoom]")];
  function setZoom(z: (typeof ZOOMS)[number]): void {
    zoom = z;
    for (const b of zoomBtns) b.setAttribute("aria-pressed", String(b.dataset.zoom === z));
    fitStage();
  }
  for (const b of zoomBtns) b.addEventListener("click", () => setZoom(b.dataset.zoom as (typeof ZOOMS)[number]));
  function cycleZoom(): void {
    setZoom(ZOOMS[(ZOOMS.indexOf(zoom) + 1) % ZOOMS.length]);
  }

  // ---- look: every control mirrors `style` (after a shared link or a reset)

  function syncLookControls(): void {
    seedIn.value = style.seed === null ? "" : String(style.seed);
    flipHBtn.setAttribute("aria-pressed", String(style.flipH));
    flipVBtn.setAttribute("aria-pressed", String(style.flipV));
    angle.value = String(style.angle);
    angleVal.textContent = `${style.angle}°`;
    glow.value = String(style.light);
    glowVal.textContent = style.light.toFixed(2);
    paintSwatches();
    syncCustomInputs();
    syncBg();
    syncActor();
    setSpeed(style.speed);
  }
  syncLookControls();

  const lookNote = $("#look-note");
  function lookSay(msg: string): void {
    lookNote.textContent = msg;
    lookNote.hidden = false;
    lookNote.classList.add("export-ok");
  }

  $("#look-reset").addEventListener("click", () => {
    const relayout = style.actor !== homeStyle.actor;
    Object.assign(style, {
      palette: null, seed: null, flipH: false, flipV: false, angle: 0,
      light: homeStyle.light, speed: 1, actor: homeStyle.actor,
    });
    pal.value = "";
    player.setBg(homeStyle.backdrop);
    if (relayout) {
      player.layout(ASPECT, PAD);
      fitStage();
    }
    quietRefresh();
    syncLookControls();
    lookSay(t("ed.noteReset"));
  });

  $("#look-link").addEventListener("click", async () => {
    flushLookUrl();
    try {
      await copyText(location.href);
      lookSay(t("ed.noteLook"));
    } catch (err) {
      lookNote.hidden = false;
      lookNote.classList.remove("export-ok");
      lookNote.textContent = t("ed.noteFail", { msg: err instanceof Error ? err.message : String(err) });
    }
  });

  // ---- favorite (shared with the library's ★ filter, stored in this browser)

  const favBtn = $<HTMLButtonElement>("#fav");
  function syncFav(): void {
    const on = isFav(entry.id);
    favBtn.setAttribute("aria-pressed", String(on));
    favBtn.textContent = on ? t("ed.favOn") : t("ed.favAdd");
  }
  favBtn.addEventListener("click", () => toggleFav(entry.id));
  onFavChange(syncFav);
  syncFav();

  // ---- sound

  function famText(): string {
    return `${t(`fam.${family}`)} · ${family}`;
  }
  $("#sfx-family").textContent = famText();
  let syncOnRestart = true;
  const syncBtn = $<HTMLButtonElement>("#sfx-sync");
  const muteBtn = $<HTMLButtonElement>("#sfx-mute");
  function syncSfxBtns(): void {
    syncBtn.textContent = syncOnRestart ? t("ed.syncOn") : t("ed.syncOff");
    muteBtn.textContent = sfx.muted ? t("ed.unmute") : t("ed.mute");
  }
  syncSfxBtns();
  $<HTMLButtonElement>("#sfx-play").addEventListener("click", () => {
    sfx.ensure();
    sfx.play(family, sfxSeed());
  });
  // mutate: reroll a fresh variation of the family preset; it sticks (sync + exports included)
  $<HTMLButtonElement>("#sfx-mutate").addEventListener("click", () => {
    sfx.ensure();
    sfx.setVariantSeed(Math.floor(Math.random() * 0x7fffffff));
    writeSfxUrl();
    sfx.play(family, sfxSeed());
  });
  const sfxDials: [HTMLInputElement, HTMLElement, keyof SfxDials, (v: number) => string][] = [
    [$<HTMLInputElement>("#sfx-pitch"), $("#sfx-pitch-val"), "pitch", (v) => `${v.toFixed(2)}×`],
    [$<HTMLInputElement>("#sfx-length"), $("#sfx-length-val"), "length", (v) => `${v.toFixed(2)}×`],
    [$<HTMLInputElement>("#sfx-punch"), $("#sfx-punch-val"), "punch", (v) => `${Math.round(v * 100)}%`],
  ];

  // ---- shareable sound state: seed + dials + volume ride along in the query string,
  //      so a shared link reproduces the exact sound (exports render from the same params)

  const DIAL_URL: Record<keyof SfxDials, string> = { pitch: "sfxpitch", length: "sfxlen", punch: "sfxpunch" };
  const DIAL_DEFAULT: Record<keyof SfxDials, number> = { pitch: 1, length: 1, punch: 0 };
  const volIn = $<HTMLInputElement>("#sfx-vol");

  /** The seed the sound actually uses right now (variant seed > visual seed > the effect's own). */
  function effectiveSeed(): number | null {
    const eff = sfx.variantSeed ?? (style.seed !== null ? style.seed : null);
    return eff === null || eff === homeSeed ? null : eff;
  }

  function writeSfxUrl(): void {
    const u = new URL(location.href);
    const eff = effectiveSeed();
    if (eff === null) u.searchParams.delete("sfxseed");
    else u.searchParams.set("sfxseed", String(eff));
    for (const k of Object.keys(DIAL_URL) as (keyof SfxDials)[]) {
      if (sfx.dials[k] === DIAL_DEFAULT[k]) u.searchParams.delete(DIAL_URL[k]);
      else u.searchParams.set(DIAL_URL[k], sfx.dials[k].toFixed(2));
    }
    if (sfx.volume === 0.5) u.searchParams.delete("sfxvol");
    else u.searchParams.set("sfxvol", sfx.volume.toFixed(2));
    history.replaceState(null, "", u);
  }

  // restore any sound state carried by the link that opened this page
  {
    const q = new URLSearchParams(location.search);
    const qSeed = q.get("sfxseed");
    if (qSeed && Number.isFinite(+qSeed)) sfx.setVariantSeed(Math.max(0, Math.round(+qSeed)));
    for (const [inp, val, key, fmt] of sfxDials) {
      const v = q.get(DIAL_URL[key]);
      if (v !== null && v !== "" && Number.isFinite(+v)) {
        const x = Math.min(Math.max(+v, +inp.min), +inp.max);
        sfx.setDial(key, x);
        inp.value = String(x);
        val.textContent = fmt(x);
      }
    }
    const qVol = q.get("sfxvol");
    if (qVol !== null && qVol !== "" && Number.isFinite(+qVol)) {
      sfx.setVolume(Math.min(1, Math.max(0, +qVol)));
      volIn.value = String(sfx.volume);
    }
  }

  for (const [inp, val, key, fmt] of sfxDials)
    inp.addEventListener("input", () => {
      sfx.setDial(key, +inp.value);
      val.textContent = fmt(+inp.value);
      writeSfxUrl();
    });
  syncBtn.addEventListener("click", () => {
    syncOnRestart = !syncOnRestart;
    syncBtn.setAttribute("aria-pressed", String(syncOnRestart));
    syncBtn.textContent = syncOnRestart ? t("ed.syncOn") : t("ed.syncOff");
  });
  muteBtn.addEventListener("click", () => {
    sfx.ensure();
    sfx.setMuted(!sfx.muted);
    muteBtn.setAttribute("aria-pressed", String(sfx.muted));
    muteBtn.textContent = sfx.muted ? t("ed.unmute") : t("ed.mute");
  });
  volIn.addEventListener("input", () => {
    sfx.setVolume(+volIn.value);
    writeSfxUrl();
  });

  player.onRestart = () => {
    if (syncOnRestart && !sfx.muted) sfx.play(family, sfxSeed());
  };
  player.onTick = syncTransport;

  // ---- export

  const expNote = $("#exp-note");
  const expBtns = [
    "#exp-zip",
    "#exp-sheet",
    "#exp-json",
    "#exp-gif",
    "#exp-frame",
    "#exp-src",
    "#copy-src",
    "#copy-prompt",
    "#exp-apng",
    "#exp-godot",
    "#exp-phaser",
    "#exp-unity",
    "#send-sheet",
    "#send-upscaler",
  ].map((s) => $<HTMLButtonElement>(s));
  // the sound downloads live in the Sound panel, but are guarded (disabled) like exports too
  const sfxBtns = ["#sfx-wav", "#sfx-batch", "#sfx-share"].map((s) => $<HTMLButtonElement>(s));
  const gifScale = $<HTMLSelectElement>("#gif-scale");
  let busy = false;

  // what an export will actually contain, before you click: grid, pixel size, frames, GIF size
  const expSpec = $("#exp-spec");
  function renderSpec(): void {
    const n = frameCount(meta);
    const [w, h] = meta.size;
    const { cols, rows, width, height } = sheetLayout(w, h, n);
    const k = +gifScale.value || 2;
    const parts = [
      t("ed.specSheet", { cols, rows, sw: width, sh: height }),
      t("ed.specFrames", { n, w, h, fps: FPS }),
      t("ed.specGif", { gw: w * k, gh: h * k, k }),
      t("r4.specApng", { aw: w * k, ah: h * k, k }),
    ];
    expSpec.replaceChildren(...parts.map((p) => el("span", { textContent: p })));
    if (Math.max(width, height) > 4096) expSpec.append(el("span", { className: "warn", textContent: t("ed.specBig") }));
  }
  gifScale.addEventListener("change", renderSpec);
  renderSpec();

  function note(msg: string, ok = false) {
    expNote.textContent = msg;
    expNote.classList.toggle("export-ok", ok);
  }
  function done(name: string, blob: Blob) {
    download(blob, name);
    note(t("ed.noteDone", { name, kb: (blob.size / 1024).toFixed(1) }), true);
  }
  async function guarded(fn: () => Promise<void>) {
    if (busy) return;
    busy = true;
    for (const b of [...expBtns, ...sfxBtns]) b.disabled = true;
    try {
      await fn();
    } catch (err) {
      console.error(err);
      note(t("ed.noteFail", { msg: err instanceof Error ? err.message : String(err) }));
    } finally {
      busy = false;
      for (const b of [...expBtns, ...sfxBtns]) b.disabled = false;
    }
  }

  const sheetJsonText = (r: ReturnType<typeof renderBareFrames>) =>
    JSON.stringify(sheetJson(entry, r, `${base}.png`, style), null, 2);

  expBtns[0].addEventListener("click", () =>
    guarded(async () => {
      const r = renderBareFrames(entry, style);
      note(t("ed.notePacking", { n: r.n }));
      const png = new Uint8Array(await (await canvasToBlob(sheetCanvas(r))).arrayBuffer());
      const zip = makeZip([
        { name: `${base}.png`, data: png },
        { name: `${base}.json`, data: new TextEncoder().encode(sheetJsonText(r)) },
      ]);
      done(`${base}.zip`, zip);
    }),
  );
  expBtns[1].addEventListener("click", () =>
    guarded(async () => {
      done(`${base}.png`, await canvasToBlob(sheetCanvas(renderBareFrames(entry, style))));
    }),
  );
  expBtns[2].addEventListener("click", () =>
    guarded(async () => {
      const json = sheetJsonText(renderBareFrames(entry, style));
      done(`${base}.json`, new Blob([json], { type: "application/json" }));
    }),
  );
  expBtns[3].addEventListener("click", () =>
    guarded(async () => {
      const r = renderBareFrames(entry, style);
      done(`${base}.gif`, await buildGif(r, +gifScale.value || 2, (i, n) => note(t("ed.noteGif", { i, n }))));
    }),
  );
  function describeCurrentFrame(): void {
    if (entry.mod.act) expBtns[4].title = t("r4.actFrameTitle");
  }
  describeCurrentFrame();
  expBtns[4].addEventListener("click", () =>
    guarded(async () => done(`${base}-frame.png`, await exportCurrentFrame(player, shownT()))),
  );

  $("#exp-apng").addEventListener("click", () =>
    guarded(async () => {
      const r = renderBareFrames(entry, style);
      note(t("r4.noteApng", { i: 0, n: r.n }));
      const apng = await buildApng(r, +gifScale.value || 2, !!meta.loop, (i, n) => note(t("r4.noteApng", { i, n })));
      done(`${base}.apng`, apng);
    }),
  );

  const encoder = new TextEncoder();
  const engineExports = {
    godot: (sheet: EngineSheet) => ({
      name: `${base}.tres`,
      config: godotSpriteFrames(sheet),
      guide: t("r4.godotGuide"),
    }),
    phaser: (sheet: EngineSheet) => ({
      name: `${base}.json`,
      config: JSON.stringify(phaserAtlas(sheet), null, 2),
      guide: t("r4.phaserGuide", { base, fps: sheet.fps }),
    }),
    unity: (sheet: EngineSheet) => ({
      name: "slice-spec.json",
      config: JSON.stringify(unitySliceSpec(sheet), null, 2),
      guide: t("r4.unityGuide"),
    }),
  };
  for (const [engine, build] of Object.entries(engineExports)) {
    $(`#exp-${engine}`).addEventListener("click", () => guarded(async () => {
      const r = renderBareFrames(entry, style);
      note(t("ed.notePacking", { n: r.n }));
      const image = `${base}.png`;
      const png = new Uint8Array(await (await canvasToBlob(sheetCanvas(r))).arrayBuffer());
      const { name, config, guide } = build({ ...r, image, loop: !!meta.loop, pivot: meta.origin });
      done(`${base}-${engine}.zip`, makeZip([
        { name: image, data: png },
        { name, data: encoder.encode(config) },
        { name: "README.txt", data: encoder.encode(guide + "\n") },
      ]));
    }));
  }

  for (const target of ["sheet", "upscaler"] as const satisfies readonly HandoffTarget[]) {
    $(`#send-${target}`).addEventListener("click", () => guarded(async () => {
      note(t("handoff.sending"));
      const r = renderBareFrames(entry, style);
      const { cols, rows } = sheetLayout(r.w, r.h, r.n);
      const blob = await canvasToBlob(sheetCanvas(r));
      try {
        const id = await storeToolHandoff(target, {
          blob, filename: `${base}.png`, effectName: fxName(entry), cellW: r.w, cellH: r.h,
          cols, rows, frameCount: r.n, fps: r.fps, loop: !!meta.loop,
        });
        const query = new URLSearchParams({ handoff: id, "handoff-lang": getLocale() });
        location.assign(`${HANDOFF_PATHS[target]}?${query}`);
      } catch {
        note(t("handoff.unavailable"));
      }
    }));
  }

  // ---- the Sound panel's downloads: WAV / OGG / MP3 picker, batch ZIP, share link

  const sfxFmtSel = $<HTMLSelectElement>("#sfx-format");
  const oggOpt = sfxFmtSel.querySelector<HTMLOptionElement>('option[value="ogg"]') as HTMLOptionElement;
  if (!oggSupported()) oggOpt.disabled = true; // browsers without WebCodecs keep WAV + MP3
  const sfxDlBtn = sfxBtns[0];
  function syncSfxDl(): void {
    const fmt = sfxFmtSel.value.toUpperCase();
    sfxDlBtn.textContent = t("ed.dlFmt", { fmt });
    sfxDlBtn.title = t("ed.dlTitle", { fmt });
    oggOpt.title = oggOpt.disabled ? t("ed.oggNo") : "";
  }
  sfxFmtSel.addEventListener("change", syncSfxDl);
  syncSfxDl();

  // the current sound (seed + dials), rendered offline and encoded in the picked format
  sfxDlBtn.addEventListener("click", () =>
    guarded(async () => {
      const fmt = sfxFmtSel.value as SfxFormat;
      note(t("ed.noteRend", { fmt: fmt.toUpperCase() }));
      done(`${base}.${fmt}`, await encodeSfx(await sfx.renderBuffer(family, sfxSeed()), fmt));
    }),
  );

  // share: the link carries the exact sound (seed + dials); opening it restores all of it
  sfxBtns[2].addEventListener("click", () =>
    guarded(async () => {
      writeSfxUrl();
      await copyText(location.href);
      note(t("ed.noteShare"), true);
    }),
  );

  // batch: N fresh random variations of the family (dials applied), zipped with a license file
  const sfxCount = $<HTMLInputElement>("#sfx-count");
  sfxBtns[1].addEventListener("click", () =>
    guarded(async () => {
      const n = Math.min(32, Math.max(1, Math.round(+sfxCount.value || 8)));
      const fmt = sfxFmtSel.value as SfxFormat;
      note(t("ed.noteBatch", { n }));
      const files: ZipEntry[] = [];
      for (let i = 0; i < n; i++) {
        const seed = Math.floor(Math.random() * 0x7fffffff);
        const blob = await encodeSfx(await sfx.renderBuffer(family, seed, true), fmt);
        files.push({
          name: `pixjuice-${entry.cat}-${String(i + 1).padStart(2, "0")}.${fmt}`,
          data: new Uint8Array(await blob.arrayBuffer()),
        });
      }
      files.push({ name: "LICENSE.txt", data: new TextEncoder().encode(SFX_LICENSE) });
      done(`pixjuice-${entry.cat}-sfx.zip`, makeZip(files));
    }),
  );

  // ---- source + prompt export: the effect's own pixelfx module, credited and never rewritten

  const flipWord = () =>
    style.flipH && style.flipV ? "both (H+V)" : style.flipH ? "horizontal" : style.flipV ? "vertical" : "none";

  /** Header comment recording the dials at export time + the upstream MIT credit. */
  function settingsHeader(): string {
    const ramp = style.palette ?? defaultPalette(entry);
    return [
      `PixJuice export — ${meta.name} (${entry.id})`,
      `Module source: pixelfx by Patch & Hugo Duprez, MIT — https://github.com/patch-gg/pixelfx`,
      `Dials in PixJuice when exported:`,
      `  palette: ${ramp ? ramp.join(" ") : "default"}`,
      `  seed: ${style.seed ?? "default"}`,
      `  flip: ${flipWord()}`,
      `  angle: ${style.angle}°`,
    ]
      .map((l) => `// ${l}`)
      .join("\n");
  }

  /** The verbatim module text from the bundled pixelfx package — or an honest error. */
  async function loadFxSource(): Promise<string> {
    const load = fxSources[`/node_modules/pixelfx/src/fx/${entry.id}.js`];
    if (!load) throw new Error(`couldn't fetch the pixelfx source for “${entry.id}” (not bundled)`);
    const src = (await load()) as string;
    if (!src.trim()) throw new Error(`the pixelfx source for “${entry.id}” came back empty`);
    return src;
  }

  async function copyText(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = el("textarea", { value: text }); // fallback for non-secure contexts
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      if (!ok) throw new Error("the browser blocked the clipboard copy");
    }
  }

  /** A prompt carrying name, description, tags, format and the current dials, ready for any model. */
  function buildPrompt(): string {
    const ramp = style.palette ?? defaultPalette(entry);
    return [
      "Recreate (or vary) this pixel-art game VFX as a sprite sheet.",
      "",
      `Effect: ${meta.name} (${entry.id})`,
      ...(meta.desc ? [`Description: ${meta.desc}`] : []),
      ...(meta.tags?.length ? [`Tags: ${meta.tags.join(", ")}`] : []),
      `Format: ${meta.size[0]}×${meta.size[1]} px, ${meta.fps ?? 30} fps, ${meta.duration.toFixed(2)}s, ${
        meta.loop ? "looping" : "one-shot"
      }, ${frameCount(meta)} frames`,
      "",
      "Current look (dialed in PixJuice):",
      `- palette: ${ramp ? ramp.join(" ") : "the effect's own default ramp"}`,
      `- seed: ${style.seed ?? "default (the effect's own variation)"}`,
      `- flip: ${flipWord()}`,
      `- angle: ${style.angle}°`,
      "",
      "Render it as crisp pixel art with hard edges and a limited palette on transparency. To vary it: keep the motion and silhouette, but shift the palette, reroll the seed for a new variation, or mirror/rotate it.",
    ].join("\n");
  }

  expBtns[5].addEventListener("click", () =>
    guarded(async () => {
      note(t("ed.noteSrc"));
      const file = `${settingsHeader()}\n\n${await loadFxSource()}\n`;
      done(`${base}.js`, new Blob([file], { type: "text/javascript" }));
    }),
  );
  expBtns[6].addEventListener("click", () =>
    guarded(async () => {
      note(t("ed.noteSrc"));
      const file = `${settingsHeader()}\n\n${await loadFxSource()}\n`;
      await copyText(file);
      note(t("ed.noteCopied", { name: `${base}.js`, kb: (file.length / 1024).toFixed(1) }), true);
    }),
  );
  expBtns[7].addEventListener("click", () =>
    guarded(async () => {
      await copyText(buildPrompt());
      note(t("ed.notePrompt"), true);
    }),
  );

  // ---- keys: Esc returns to the effects library

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const t = e.target as HTMLElement | null;
    if (t && /^(input|textarea|select)$/i.test(t.tagName)) return;
    location.replace(libraryReturnUrl());
  });

  // ---- keys: transport + look shortcuts (never while typing, never over the quick-search dialog)

  const keysBox = $<HTMLDetailsElement>("#keys");
  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    if (document.documentElement.classList.contains("cmdk-open")) return;
    const tg = e.target as HTMLElement | null;
    if (tg && (/^(input|textarea|select)$/i.test(tg.tagName) || tg.isContentEditable)) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === " ") {
      if (tg && /^(button|summary|a)$/i.test(tg.tagName)) return; // Space still presses a focused control
      setPlaying(!style.playing);
    } else if (k === "ArrowLeft" || k === "ArrowRight") {
      stepFrame((k === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 10 : 1));
    } else if (k === "r") {
      setPlaying(true);
      player.restart();
    } else if (k === "f") {
      toggleFav(entry.id);
    } else if (k === "z") {
      cycleZoom();
    } else if (k === "b") {
      cycleBg();
    } else if (k === "?") {
      keysBox.open = !keysBox.open;
    } else return;
    e.preventDefault();
  });

  // ---- i18n: relabel every dynamic control in place (the static chrome is data-i18n)

  onLocaleChange(() => {
    syncEditorHeading(entry);
    desc.textContent = fxDesc(entry);
    renderFacts();
    more.textContent = desc.classList.contains("open") ? t("ed.less") : t("ed.more");
    setPlaying(style.playing);
    relabelPal();
    paintSwatches();
    relabelBgs();
    syncActor();
    replayBtn.textContent = style.replay ? t("ed.autoOn") : t("ed.off");
    speedLabel.textContent = t("ed.speed");
    syncFav();
    syncTransport();
    renderSpec();
    describeCurrentFrame();
    syncSavedPalettes();
    lookNote.hidden = true;
    $("#sfx-family").textContent = famText();
    syncSfxBtns();
    syncSfxDl();
    note(t("ed.expNote"));
  });

  // ---- one clock

  setPlaying(style.playing);
  syncTransport();
  let last = performance.now();
  const loop = (now: number) => {
    player.tick(Math.min(0.1, (now - last) / 1000));
    last = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function libraryReturnUrl(): string {
  const locale = getLocale();
  const prefix = locale === "en" ? "" : `/${locale}`;
  const category = location.hash === "#fav" ? "fav" : effectCategory(location.hash);
  return `${prefix}/effects/${category === "all" ? "" : location.hash}`;
}

applyStaticText();
mountLangSwitcher();
mountToolsMenu();
const fxId = new URLSearchParams(location.search).get("fx");
// fetch just this effect's module (out of the lazy per-file chunks), not the whole catalog
const loadMod = fxId ? fxMods[`/node_modules/pixelfx/src/fx/${fxId}.js`] : undefined;
if (loadMod) {
  const entry = normalizeEntry(fxId!, (await loadMod()) as FxModule);
  runEditor(entry);
} else {
  location.replace(libraryReturnUrl());
}
