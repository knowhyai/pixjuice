// The catalog: every effect playing live from its own code. Tiles start when they scroll into
// view; clicking one opens the editor with that effect.

import "./style.css";
import { CATALOG, CATEGORIES, isScreen, type CatalogEntry } from "./lib/catalog";
import { Player, defaultStyle } from "./lib/player";
import { applyStaticText, fxDesc, fxName, getLocale, mountLangSwitcher, onLocaleChange, t } from "./lib/i18n";
import { effectCategory } from "./lib/effects-routes";
import { syncHeaderOffset } from "./lib/header-offset";
import { mountToolsMenu } from "./lib/navmenu";
import { favCount, isFav, onFavChange, toggleFav } from "./lib/favorites";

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
      const fig = el("figure", { className: "tile", tabIndex: 0 }, [
        el("div", { className: "stage" }, [cv]),
        el("figcaption", {}, [nameEl, el("span", { className: "tile-end" }, [lenEl, favBtn])]),
      ]);
      const tile: Tile = { fx, fig, nameEl, lenEl, favBtn, player: null, visible: false };
      syncTileFav(tile);
      // the star lives inside the clickable tile: keep its clicks and keys from opening the editor
      favBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleFav(fx.id);
      });
      favBtn.addEventListener("keydown", (e) => e.stopPropagation());
      const go = () => {
        const locale = getLocale();
        const prefix = locale === "en" ? "" : `/${locale}`;
        location.href = `${prefix}/editor/?fx=${encodeURIComponent(fx.id)}${location.hash}`;
      };
      fig.addEventListener("click", go);
      fig.addEventListener("keydown", (e) => {
        if (e.target !== fig) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          go();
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
  if (!fromHash && hash !== location.hash) {
    history.pushState(null, "", location.pathname + location.search + hash);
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

build();
chips();
wireSearch();
function syncCategoryFromLocation(): void {
  setCat(location.hash === `#${FAV}` ? FAV : effectCategory(location.hash), true);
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
});

// ---- i18n: static chrome now, dynamic bits re-render on switch (no reload — ?fx survives)

applyStaticText();
mountLangSwitcher();
mountToolsMenu();
syncHeaderOffset();
syncSidebarToggle();
filter();
document.title = t("effects.h1") + " – PixJuice";
onLocaleChange(() => {
  document.title = t("effects.h1") + " – PixJuice";
  for (const s of sections) {
    s.head.textContent = catLabel(s.id);
    s.blurb.textContent = t(`blurb.${s.id}`);
  }
  for (const tile of tiles) {
    tile.nameEl.textContent = fxName(tile.fx);
    tile.lenEl.textContent = tileLen(tile.fx);
    (tile.fig.querySelector("canvas") as HTMLCanvasElement).setAttribute("aria-label", fxName(tile.fx));
  }
  for (const c of chipLabels) c.node.textContent = c.id === "all" ? t("home.all") : catLabel(c.id);
  for (const tile of tiles) syncTileFav(tile);
  syncCatToggle();
  syncSidebarToggle();
  filter();
});
