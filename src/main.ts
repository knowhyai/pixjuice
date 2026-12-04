// The catalog: every effect playing live from its own code. Tiles start when they scroll into
// view; clicking one opens the editor with that effect. A "Specs" link on each card opens the
// effect's landing page, and a restrained batch mode ticks several effects for one ZIP export.

import "./style.css";
import "./pages/effects-batch.css";
import { PAL } from "pixelfx";
import { CATALOG, CATEGORIES, isScreen, type CatalogEntry } from "./lib/catalog";
import { Player, defaultStyle } from "./lib/player";
import { applyStaticText, fxDesc, fxName, getLocale, mountLangSwitcher, onLocaleChange, t } from "./lib/i18n";
import { effectCategory } from "./lib/effects-routes";
import { effectLandingPath } from "./lib/effect-landing";
import { syncHeaderOffset } from "./lib/header-offset";
import { mountToolsMenu } from "./lib/navmenu";
import { favCount, isFav, onFavChange, toggleFav } from "./lib/favorites";
import { PRESETS } from "./lib/presets";
import { readPalettes, type PersonalPalette } from "./lib/editor-palettes";
import { download } from "./lib/exports";
import {
  BATCH_FORMATS, BATCH_LIMIT, BatchCancelled, addToSelection, buildBatchZip, isRecolorable, type BatchProgress,
} from "./lib/batch-export";
import { SITE_URL } from "./lib/site";

/** The pseudo-category that shows only the effects starred in this browser. */
const FAV = "fav";

/** Localized display name for a category id; unknown ids fall back to the id itself. */
function catLabel(id: string): string {
  return id === FAV ? t("effects.fav") : t(`cat.${id}`);
}

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Tile corner label: "loop" or the play length, in the active language. */
function tileLen(fx: CatalogEntry): string {
  return fx.meta.loop ? t("home.loop") : `${+fx.meta.duration.toFixed(2)}s`;
}

/** The edition of a landing page this library links to: the Chinese one for 简体中文, English otherwise. */
function landingLang(): "en" | "zh" {
  return getLocale() === "zh" ? "zh" : "en";
}

/** Mark a link whose target is written in another language than the page (screen readers switch voice). */
function setLinkLanguage(link: HTMLAnchorElement): void {
  if (landingLang() === getLocale()) link.removeAttribute("lang");
  else link.setAttribute("lang", landingLang());
}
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

interface Tile {
  fx: CatalogEntry;
  fig: HTMLElement;
  nameEl: HTMLElement;
  lenEl: HTMLElement;
  favBtn: HTMLButtonElement;
  specsLink: HTMLAnchorElement;
  /** Batch-mode tick, shown only while batch export is on. */
  check: HTMLInputElement;
  player: Player | null;
  visible: boolean;
}

const tiles: Tile[] = [];
const sections: { id: string; sec: HTMLElement; head: HTMLElement; blurb: HTMLElement; list: CatalogEntry[] }[] = [];

function build() {
  const main = $("#grid");
  for (const c of CATEGORIES) {
    const list = CATALOG.filter((f) => f.cat === c.id);
    if (!list.length) continue;
    const grid = el("div", { className: "grid" });
    const head = el("h2", { textContent: catLabel(c.id) });
    const blurb = el("p", { className: "blurb", textContent: t(`blurb.${c.id}`) });
    const sec = el("section", { className: "cat", id: `cat-${c.id}` }, [
      el("div", { className: "sec-head" }, [head, blurb]),
      grid,
    ]);
    sections.push({ id: c.id, sec, head, blurb, list });
    for (const fx of list) {
      const cv = el("canvas", { ariaLabel: fx.name });
      const nameEl = el("b", { textContent: fxName(fx) });
      const lenEl = el("small", { textContent: tileLen(fx) });
      const favBtn = el("button", { className: "tile-fav", type: "button" });
      // the landing page: frame facts, engine notes, FAQ — next to the one-click editor opening.
      // Landing pages exist in English and 简体中文; the other library languages link to the English edition.
      const specsLink = el("a", { className: "tile-specs", href: effectLandingPath(fx.id, landingLang()), textContent: t("effects.specs") });
      setLinkLanguage(specsLink);
      const check = el("input", { type: "checkbox", className: "tile-check", ariaLabel: t("batch.selectOne", { name: fxName(fx) }) });
      const fig = el("figure", { className: "tile", tabIndex: 0 }, [
        el("div", { className: "stage" }, [cv, check]),
        el("figcaption", {}, [nameEl, el("span", { className: "tile-end" }, [lenEl, specsLink, favBtn])]),
      ]);
      const tile: Tile = { fx, fig, nameEl, lenEl, favBtn, specsLink, check, player: null, visible: false };
      syncTileFav(tile);
      // the star, the Specs link and the tick live inside the clickable tile: keep their clicks and keys from opening the editor
      favBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleFav(fx.id);
      });
      favBtn.addEventListener("keydown", (e) => e.stopPropagation());
      specsLink.addEventListener("click", (e) => e.stopPropagation());
      check.addEventListener("click", (e) => {
        e.stopPropagation();
        setSelected(fx.id, check.checked);
      });
      const go = () => {
        const locale = getLocale();
        const prefix = locale === "en" ? "" : `/${locale}`;
        location.href = `${prefix}/editor/?fx=${encodeURIComponent(fx.id)}${location.hash}`;
      };
      const activate = () => (batch.on ? setSelected(fx.id, !batch.selected.has(fx.id)) : go());
      fig.addEventListener("click", activate);
      fig.addEventListener("keydown", (e) => {
        if (e.target !== fig) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activate();
        }
      });
      grid.append(fig);
      tiles.push(tile);
    }
    main.append(sec);
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const t = tiles.find((x) => x.fig === e.target);
        if (!t) continue;
        t.visible = e.isIntersecting;
        if (t.visible && !t.player) {
          const style = defaultStyle(t.fx);
          if (reduced) style.playing = false;
          t.player = new Player(
            t.fig.querySelector("canvas") as HTMLCanvasElement,
            t.fx,
            isScreen(t.fx.meta) ? 16 / 9 : 6 / 5,
            isScreen(t.fx.meta) ? 1 : 1.25,
            style,
          );
          if (reduced) t.player.seek(t.fx.meta.duration * 0.4);
        }
      }
    },
    { rootMargin: "300px" },
  );
  tiles.forEach((t) => io.observe(t.fig));
}

/** Star state + localized label for one tile's favorite button. */
function syncTileFav(tile: Tile): void {
  const on = isFav(tile.fx.id);
  tile.favBtn.textContent = on ? "★" : "☆";
  tile.favBtn.setAttribute("aria-pressed", String(on));
  const label = t(on ? "effects.favRemove" : "effects.favAdd", { name: fxName(tile.fx) });
  tile.favBtn.setAttribute("aria-label", label);
  tile.favBtn.title = label;
}

// ---- filters

const state = { cat: "all", q: "" };

// chip label text nodes, kept so a language switch can relabel them in place
const chipLabels: { id: string; node: Text }[] = [];
let favCountEl: HTMLElement | null = null;

function chips() {
  const box = $("#chips");
  const mk = (id: string, label: string, n: number) => {
    const node = document.createTextNode(label);
    const count = el("span", { textContent: String(n) });
    const b = el("button", { className: "chip", type: "button" }, [node, count]);
    b.dataset.cat = id;
    b.addEventListener("click", () => setCat(id));
    box.append(b);
    chipLabels.push({ id, node });
    return count;
  };
  mk("all", t("home.all"), CATALOG.length);
  favCountEl = mk(FAV, catLabel(FAV), favCount());
  favCountEl.parentElement!.classList.add("chip-fav");
  for (const s of sections) mk(s.id, catLabel(s.id), s.list.length);
}

// ---- mobile drawer & desktop collapsible sidebar

const catToggle = $<HTMLButtonElement>("#cat-toggle");
const chipsBox = $("#chips");
const shell = document.querySelector<HTMLElement>("#effects-shell");
const sidebarToggle = document.querySelector<HTMLButtonElement>("#sidebar-toggle");
const sidebarToggleLabel = document.querySelector<HTMLElement>("#sidebar-toggle-label");
const countEl = document.querySelector<HTMLElement>("#effects-count");
const resetBtn = document.querySelector<HTMLButtonElement>("#effects-reset");

/** The toggle names the active category (and shows ▾/▴ for the drawer state). */
function syncCatToggle() {
  const name = state.cat === "all" ? t("home.categories") : catLabel(state.cat);
  catToggle.textContent = `${name} ${chipsBox.classList.contains("open") ? "▴" : "▾"}`;
  catToggle.dataset.on = String(state.cat !== "all");
}

function syncSidebarToggle() {
  if (!shell || !sidebarToggle || !sidebarToggleLabel) return;
  const collapsed = shell.classList.contains("sidebar-collapsed");
  sidebarToggle.setAttribute("aria-expanded", String(!collapsed));
  sidebarToggleLabel.textContent = t(collapsed ? "effects.sidebarShow" : "effects.sidebarHide");
}

sidebarToggle?.addEventListener("click", () => {
  shell?.classList.toggle("sidebar-collapsed");
  syncSidebarToggle();
});

resetBtn?.addEventListener("click", () => {
  const qInput = $("#q") as HTMLInputElement;
  qInput.value = "";
  state.q = "";
  setCat("all");
});

catToggle.addEventListener("click", () => {
  const open = chipsBox.classList.toggle("open");
  catToggle.setAttribute("aria-expanded", String(open));
  syncCatToggle();
});

// a desktop-width window shows the sidebar itself; don't leave drawer state behind
matchMedia("(max-width: 1099px)").addEventListener("change", (e) => {
  if (!e.matches) {
    chipsBox.classList.remove("open");
    catToggle.setAttribute("aria-expanded", "false");
    syncCatToggle();
  }
});

function setCat(id: string, fromHash = false) {
  state.cat = id === FAV || sections.some((s) => s.id === id) ? id : "all";
  document.querySelectorAll(".chip").forEach((b) =>
    b.setAttribute("aria-pressed", String((b as HTMLElement).dataset.cat === state.cat)),
  );
  const hash = state.cat === "all" ? "" : `#${state.cat}`;
  if (!fromHash && (hash !== location.hash || new URLSearchParams(location.search).has("cat"))) {
    const url = new URL(location.href);
    url.searchParams.delete("cat");
    url.hash = hash;
    history.pushState(null, "", url);
  }
  filter();
  if (!fromHash) window.scrollTo({ top: 0 });
  chipsBox.classList.remove("open"); // picking a category closes the drawer; tiles come back
  catToggle.setAttribute("aria-expanded", "false");
  syncCatToggle();
}

function filter() {
  const q = state.q.trim().toLowerCase();
  let shown = 0;
  for (const s of sections) {
    let any = false;
    for (const fx of s.list) {
      const t = tiles.find((x) => x.fx === fx);
      if (!t) continue;
      const hit =
        (state.cat === "all" || state.cat === s.id || (state.cat === FAV && isFav(fx.id))) &&
        (!q ||
          [fx.id, fx.name, fx.meta.desc ?? "", ...(fx.meta.tags ?? []), fxName(fx), fxDesc(fx)]
            .join(" ")
            .toLowerCase()
            .includes(q));
      t.fig.hidden = !hit;
      any ||= hit;
      shown += hit ? 1 : 0;
    }
    s.sec.hidden = !any;
  }
  const none = $("#none");
  none.hidden = shown > 0;
  // an empty favorites view explains how to fill it instead of "nothing matches"
  if (state.cat === FAV && !favCount()) none.textContent = t("effects.favEmpty");
  else none.innerHTML = t("home.empty");
  if (countEl) {
    const activeName = state.cat === "all" ? t("home.all") : catLabel(state.cat);
    countEl.textContent = `${activeName} · ${t("effects.showing", { shown, total: CATALOG.length })}`;
  }
  if (resetBtn) {
    resetBtn.hidden = state.cat === "all" && !q;
  }
}

// ---- keyboard-friendly search

function wireSearch() {
  const q = $("#q") as HTMLInputElement;
  q.addEventListener("input", () => {
    state.q = q.value;
    filter();
  });
  document.addEventListener("keydown", (e) => {
    const typing = /^(input|textarea|select)$/i.test((e.target as HTMLElement)?.tagName ?? "");
    if (e.key === "/" && !typing) {
      e.preventDefault();
      q.focus();
      q.select();
    } else if (e.key === "Escape" && e.target === q) {
      if (q.value) {
        q.value = "";
        state.q = "";
        filter();
      } else q.blur();
    }
  });
}

// ---- one clock for every live tile

function run() {
  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    for (const t of tiles) if (t.visible && t.player) t.player.tick(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ---- batch export: tick effects, pick one palette, download a single ZIP

const batch = { on: false, selected: new Set<string>(), busy: false };
const batchToggle = $<HTMLButtonElement>("#batch-toggle");
const batchBar = $("#batch-bar");
const batchCount = $("#batch-count");
const batchNote = $("#batch-note");
const batchOpen = $<HTMLButtonElement>("#batch-open");
const dialog = $<HTMLDialogElement>("#batch-dialog");
const presetSel = $<HTMLSelectElement>("#batch-preset");
const personalSel = $<HTMLSelectElement>("#batch-personal");
const palRadios = [...dialog.querySelectorAll<HTMLInputElement>('input[name="batch-pal"]')];
const swatches = $("#batch-swatches");
const progressBar = $<HTMLProgressElement>("#batch-progress-bar");
const progressText = $("#batch-progress-text");
const statusText = $("#batch-status");
let personalPalettes: PersonalPalette[] = [];

function setSelected(id: string, on: boolean): void {
  if (on) addToSelection(batch.selected, [id]);
  else batch.selected.delete(id);
  syncBatch();
}

function syncBatch(): void {
  document.body.classList.toggle("batch-on", batch.on);
  batchToggle.setAttribute("aria-pressed", String(batch.on));
  batchBar.hidden = !batch.on;
  for (const tile of tiles) {
    const on = batch.selected.has(tile.fx.id);
    tile.check.checked = on;
    tile.fig.classList.toggle("selected", on && batch.on);
    tile.check.setAttribute("aria-label", t("batch.selectOne", { name: fxName(tile.fx) }));
  }
  batchCount.textContent = t("batch.selected", { n: batch.selected.size, max: BATCH_LIMIT });
  batchOpen.disabled = batch.selected.size === 0 || batch.busy;
  $<HTMLButtonElement>("#batch-select-fav").disabled = favCount() === 0 || batch.busy;
}

batchToggle.addEventListener("click", () => {
  batch.on = !batch.on;
  batchNote.textContent = "";
  syncBatch();
});

/** Add effects to the selection, saying so when the limit leaves some out. */
function selectMany(ids: string[]): void {
  const { skipped } = addToSelection(batch.selected, ids);
  batchNote.textContent = skipped.length ? t("batch.limit", { max: BATCH_LIMIT, n: skipped.length }) : "";
  syncBatch();
}

// the tiles the current category filter and search leave on screen, in catalog order
$("#batch-select-filtered").addEventListener("click", () => selectMany(tiles.filter((x) => !x.fig.hidden).map((x) => x.fx.id)));
$("#batch-select-fav").addEventListener("click", () => selectMany(CATALOG.filter((fx) => isFav(fx.id)).map((fx) => fx.id)));
$("#batch-clear").addEventListener("click", () => {
  batch.selected.clear();
  batchNote.textContent = "";
  syncBatch();
});

const selectedEntries = (): CatalogEntry[] =>
  [...batch.selected].map((id) => CATALOG.find((fx) => fx.id === id)).filter((fx): fx is CatalogEntry => !!fx);

function paintSwatches(ramp: string[] | null): void {
  swatches.hidden = !ramp?.length;
  swatches.replaceChildren();
  for (const hex of ramp ?? []) {
    const chip = document.createElement("i");
    chip.style.background = hex;
    swatches.append(chip);
  }
}

function chosenPalette(): { mode: "default" | "preset" | "personal"; ramp: string[] | null; tag: string; name: string | null } {
  const mode = (palRadios.find((r) => r.checked)?.value ?? "default") as "default" | "preset" | "personal";
  if (mode === "preset") {
    const ramp = PAL[presetSel.value] ?? null;
    return { mode, ramp, tag: presetSel.value, name: presetSel.selectedOptions[0]?.textContent ?? presetSel.value };
  }
  if (mode === "personal") {
    const saved = personalPalettes.find((p) => p.name === personalSel.value) ?? null;
    return { mode, ramp: saved?.ramp ?? null, tag: "personal", name: saved?.name ?? null };
  }
  return { mode: "default", ramp: null, tag: "default", name: null };
}

function syncPaletteControls(): void {
  const pick = chosenPalette();
  presetSel.disabled = pick.mode !== "preset" || batch.busy;
  personalSel.disabled = pick.mode !== "personal" || batch.busy || !personalPalettes.length;
  paintSwatches(pick.ramp);
}
for (const r of palRadios) r.addEventListener("change", syncPaletteControls);
presetSel.addEventListener("change", syncPaletteControls);
personalSel.addEventListener("change", syncPaletteControls);

function openBatchDialog(): void {
  const entries = selectedEntries();
  if (!entries.length || batch.busy) return;
  $("#batch-summary").textContent = t("batch.summary", { n: entries.length });
  presetSel.replaceChildren(...PRESETS.map((p) => el("option", { value: p.value, textContent: t(`pal.${p.label}`) })));
  try {
    personalPalettes = readPalettes(localStorage);
  } catch {
    personalPalettes = [];
  }
  personalSel.replaceChildren(...personalPalettes.map((p) => el("option", { value: p.name, textContent: p.name })));
  personalSel.hidden = personalPalettes.length === 0; // no empty dropdown next to a disabled radio
  $("#batch-pal-empty").hidden = personalPalettes.length > 0;
  $<HTMLAnchorElement>("#batch-pal-save").href = `${getLocale() === "en" ? "" : `/${getLocale()}`}/editor/?fx=${encodeURIComponent(entries[0].id)}`;
  const personalRadio = palRadios.find((r) => r.value === "personal")!;
  personalRadio.disabled = !personalPalettes.length;
  if (personalRadio.checked && !personalPalettes.length) palRadios.find((r) => r.value === "default")!.checked = true;
  const moves = entries.filter((fx) => !isRecolorable(fx)).length;
  const moveNote = $("#batch-move-note");
  moveNote.hidden = moves === 0;
  moveNote.textContent = t("batch.moveNote", { n: moves });
  $("#batch-progress").hidden = true;
  progressBar.value = 0;
  statusText.textContent = "";
  statusText.classList.remove("ok");
  syncPaletteControls();
  setRunning(false);
  dialog.showModal();
}
batchOpen.addEventListener("click", openBatchDialog);

function setRunning(running: boolean): void {
  batch.busy = running;
  // while an export runs nothing can change what it is exporting; afterwards the fixed rows stay locked
  for (const input of dialog.querySelectorAll<HTMLInputElement>("input:not(#batch-fmt-png)"))
    input.disabled = running || (input.type === "radio" && input.value === "personal" && !personalPalettes.length);
  $<HTMLButtonElement>("#batch-run").disabled = running;
  $<HTMLButtonElement>("#batch-cancel").textContent = running ? t("batch.cancel") : t("batch.close");
  $("#batch-cancel").classList.toggle("primary", running);
  syncPaletteControls();
  syncBatch();
}

function showProgress(p: BatchProgress): void {
  $("#batch-progress").hidden = false;
  const inner = p.phase === "render" ? (p.frame ?? 0) / (p.frames ?? 1) : p.phase === "encode" ? 1 : 0;
  const base = p.phase === "zip" ? p.total : Math.min(p.done, p.total - 1);
  progressBar.value = Math.round(((base + inner) / p.total) * 100);
  const i = p.phase === "zip" ? p.total : Math.min(p.done + 1, p.total);
  const detail =
    p.phase === "render" ? t("batch.progressRender", { name: p.name, frame: p.frame ?? 0, frames: p.frames ?? 0 })
    : p.phase === "encode" ? t("batch.progressEncode", { name: p.name })
    : t("batch.progressZip");
  progressText.textContent = `${i} / ${p.total} · ${detail}`;
}

let controller: AbortController | null = null;

async function runBatch(): Promise<void> {
  if (batch.busy) return;
  const entries = selectedEntries();
  if (!entries.length) return;
  const pick = chosenPalette();
  const locale = getLocale();
  const formats = {
    aseprite: $<HTMLInputElement>("#batch-fmt-aseprite").checked,
    godot: $<HTMLInputElement>("#batch-fmt-godot").checked,
    phaser: $<HTMLInputElement>("#batch-fmt-phaser").checked,
  };
  const readme = t("batch.readme", {
    n: entries.length,
    palette: pick.name ?? t("batch.palDefault"),
    formats: ["PNG", ...BATCH_FORMATS.filter((f) => formats[f]).map((f) => t(`batch.fmt${f[0].toUpperCase()}${f.slice(1)}`))].join(", "),
    date: new Date().toISOString().slice(0, 10),
    site: `${SITE_URL}/effects/`,
    locale,
    list: entries.map((fx) => `  ${fx.id.split("/")[1]}/   ${fx.name} (${fx.id})`).join("\n"),
  });
  controller = new AbortController();
  setRunning(true);
  try {
    const { blob, filename } = await buildBatchZip(
      entries,
      { ramp: pick.ramp, paletteTag: pick.tag, paletteName: pick.name, formats, locale, readme },
      { signal: controller.signal, onProgress: showProgress },
    );
    download(blob, filename);
    statusText.textContent = t("batch.done", { name: filename, mb: (blob.size / 1048576).toFixed(1), n: entries.length });
    statusText.classList.add("ok");
  } catch (err) {
    if (err instanceof BatchCancelled) statusText.textContent = t("batch.cancelled");
    else {
      console.error(err);
      statusText.textContent = t("batch.failed", { msg: err instanceof Error ? err.message : String(err) });
    }
  } finally {
    controller = null;
    setRunning(false);
  }
}
$<HTMLButtonElement>("#batch-run").addEventListener("click", () => void runBatch());
$<HTMLButtonElement>("#batch-cancel").addEventListener("click", () => {
  if (controller) controller.abort(); // a running export is cancelled in place; the dialog stays for the result
  else dialog.close();
});
// Esc means "stop" while an export runs, and only closes the dialog otherwise
dialog.addEventListener("cancel", (e) => {
  if (!controller) return;
  e.preventDefault();
  controller.abort();
});
dialog.addEventListener("click", (e) => {
  if (e.target === dialog && !controller) dialog.close(); // the backdrop, only while nothing runs
});

build();
chips();
wireSearch();
function syncCategoryFromLocation(): void {
  const requested = new URLSearchParams(location.search).get("cat");
  const hash = location.hash || (requested ? `#${requested}` : "");
  setCat(hash === `#${FAV}` ? FAV : effectCategory(hash), true);
}
syncCategoryFromLocation();
window.addEventListener("hashchange", syncCategoryFromLocation);
window.addEventListener("popstate", syncCategoryFromLocation);
run();

// a star toggled here (or in another tab, or in the editor) updates tiles, count and filter
onFavChange(() => {
  for (const tile of tiles) syncTileFav(tile);
  if (favCountEl) favCountEl.textContent = String(favCount());
  filter();
  syncBatch();
});

// ---- i18n: static chrome now, dynamic bits re-render on switch (no reload — ?fx survives)

applyStaticText();
mountLangSwitcher();
mountToolsMenu();
syncHeaderOffset();
syncSidebarToggle();
filter();
document.title = t("title.effects");
onLocaleChange(() => {
  document.title = t("title.effects");
  for (const s of sections) {
    s.head.textContent = catLabel(s.id);
    s.blurb.textContent = t(`blurb.${s.id}`);
  }
  for (const tile of tiles) {
    tile.nameEl.textContent = fxName(tile.fx);
    tile.lenEl.textContent = tileLen(tile.fx);
    (tile.fig.querySelector("canvas") as HTMLCanvasElement).setAttribute("aria-label", fxName(tile.fx));
    tile.specsLink.textContent = t("effects.specs");
    tile.specsLink.href = effectLandingPath(tile.fx.id, landingLang());
    setLinkLanguage(tile.specsLink);
  }
  syncBatch();
  for (const c of chipLabels) c.node.textContent = c.id === "all" ? t("home.all") : catLabel(c.id);
  for (const tile of tiles) syncTileFav(tile);
  syncCatToggle();
  syncSidebarToggle();
  filter();
});
