import "../style.css";
import "./catalog.css";
import "./sfx-library.css";
import "./ui-kit.css";
import { mountToolsMenu } from "../lib/navmenu";
import { buildPaletteLut, UI_KIT_PALETTES } from "../data/ui-kit-palettes.mjs";

type UiKitItem = {
  id: string;
  name: string;
  category: string;
  width: number;
  height: number;
  margin: { left: number; right: number; top: number; bottom: number };
  sliceable: boolean;
  file: string;
  frameHeight?: number;
};

type ClientManifest = {
  lang: string;
  items: UiKitItem[];
};

mountToolsMenu();

const workbench = document.querySelector<HTMLElement>("[data-uikit-workbench]");
const manifestEl = workbench?.querySelector<HTMLScriptElement>("[data-uikit-manifest]");

if (workbench && manifestEl) {
  const manifest = JSON.parse(manifestEl.textContent || "{}") as ClientManifest;
  const itemMap = new Map<string, UiKitItem>(manifest.items.map(item => [item.id, item]));
  const paletteButtons = [...workbench.querySelectorAll<HTMLButtonElement>("[data-uikit-palette]")];
  const hudSelectButtons = [...workbench.querySelectorAll<HTMLButtonElement>("[data-uikit-select]")];
  const canvas = workbench.querySelector<HTMLCanvasElement>("[data-uikit-inspector-canvas]");
  const guidesToggle = workbench.querySelector<HTMLButtonElement>("[data-uikit-guides-toggle]");
  const selectedNameEl = workbench.querySelector<HTMLElement>("[data-uikit-selected-name]");
  const selectedSizeEl = workbench.querySelector<HTMLElement>("[data-uikit-selected-size]");
  const selectedMarginsEl = workbench.querySelector<HTMLElement>("[data-uikit-selected-margins]");
  const selectedSliceableEl = workbench.querySelector<HTMLElement>("[data-uikit-selected-sliceable]");
  const exportBtn = workbench.querySelector<HTMLButtonElement>("[data-uikit-export-selected]");
  const originalLink = workbench.querySelector<HTMLAnchorElement>("[data-uikit-original-link]");
  const statusEl = workbench.querySelector<HTMLElement>("[data-uikit-status]");

  const catalog = document.querySelector<HTMLElement>("[data-uikit-catalog]");
  const filterButtons = catalog ? [...catalog.querySelectorAll<HTMLButtonElement>("[data-uikit-filter]")] : [];
  const cards = catalog ? [...catalog.querySelectorAll<HTMLElement>("[data-uikit-card]")] : [];
  const countEl = catalog?.querySelector<HTMLElement>("[data-uikit-count]");

  let activePaletteId = UI_KIT_PALETTES[0].id;
  let selectedId = itemMap.has("ui-dialog-panel") ? "ui-dialog-panel" : manifest.items[0]?.id ?? "";
  let showGuides = true;

  const sourceCache = new Map<string, Promise<ImageData>>();
  const recoloredUrlCache = new Map<string, string>();
  const lutCache = new Map<string, Map<number, number[]>>();

  function getLut(paletteId: string) {
    let lut = lutCache.get(paletteId);
    if (!lut) {
      lut = buildPaletteLut(paletteId);
      lutCache.set(paletteId, lut);
    }
    return lut;
  }

  function loadSourceImageData(item: UiKitItem): Promise<ImageData> {
    const existing = sourceCache.get(item.id);
    if (existing) return existing;
    const pending = new Promise<ImageData>((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        const off = document.createElement("canvas");
        off.width = item.width;
        off.height = item.height;
        const ctx = off.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          reject(new Error("Canvas 2D unavailable"));
          return;
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0);
        resolve(ctx.getImageData(0, 0, item.width, item.height));
      };
      img.onerror = () => reject(new Error(`Failed to load ${item.file}`));
      img.src = item.file;
    });
    sourceCache.set(item.id, pending);
    return pending;
  }

  function remapImageData(source: ImageData, paletteId: string): ImageData {
    const out = new ImageData(new Uint8ClampedArray(source.data), source.width, source.height);
    if (paletteId === UI_KIT_PALETTES[0].id) return out;
    const lut = getLut(paletteId);
    const d = out.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      const mapped = lut.get(key);
      if (mapped) {
        d[i] = mapped[0];
        d[i + 1] = mapped[1];
        d[i + 2] = mapped[2];
      }
    }
    return out;
  }

  async function renderRecoloredCanvas(item: UiKitItem, paletteId: string): Promise<HTMLCanvasElement> {
    const src = await loadSourceImageData(item);
    const remapped = remapImageData(src, paletteId);
    const off = document.createElement("canvas");
    off.width = item.width;
    off.height = item.height;
    const ctx = off.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.putImageData(remapped, 0, 0);
    return off;
  }

  async function getRecoloredDataUrl(item: UiKitItem, paletteId: string): Promise<string> {
    if (paletteId === UI_KIT_PALETTES[0].id) return item.file;
    const cacheKey = `${item.id}:${paletteId}`;
    const cached = recoloredUrlCache.get(cacheKey);
    if (cached) return cached;
    const off = await renderRecoloredCanvas(item, paletteId);
    const url = off.toDataURL("image/png");
    recoloredUrlCache.set(cacheKey, url);
    return url;
  }

  async function drawInspector() {
    const item = itemMap.get(selectedId);
    if (!item || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const spriteCanvas = await renderRecoloredCanvas(item, activePaletteId);
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingEnabled = false;

    // Integer nearest-neighbor zoom that fits cleanly inside inspector canvas with breathing room
    const maxScaleX = Math.floor((cw - 24) / item.width);
    const maxScaleY = Math.floor((ch - 24) / item.height);
    const scale = Math.max(1, Math.min(4, maxScaleX, maxScaleY));
    const dw = item.width * scale;
    const dh = item.height * scale;
    const ox = Math.floor((cw - dw) / 2);
    const oy = Math.floor((ch - dh) / 2);

    ctx.drawImage(spriteCanvas, 0, 0, item.width, item.height, ox, oy, dw, dh);

    if (showGuides) {
      const m = item.margin;
      const leftX = ox + m.left * scale + 0.5;
      const rightX = ox + (item.width - m.right) * scale - 0.5;
      const sliceH = item.frameHeight ?? item.height;
      const topY = oy + m.top * scale + 0.5;
      const bottomY = oy + (sliceH - m.bottom) * scale - 0.5;

      ctx.save();
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);

      // Cyan vertical 9-slice cut lines (Left / Right)
      ctx.strokeStyle = "#4cd7ff";
      ctx.beginPath();
      ctx.moveTo(leftX, Math.max(4, oy - 8));
      ctx.lineTo(leftX, Math.min(ch - 4, oy + dh + 8));
      ctx.moveTo(rightX, Math.max(4, oy - 8));
      ctx.lineTo(rightX, Math.min(ch - 4, oy + dh + 8));
      ctx.stroke();

      // Red horizontal 9-slice cut lines (Top / Bottom)
      ctx.strokeStyle = "#ff4d6d";
      ctx.beginPath();
      ctx.moveTo(Math.max(4, ox - 8), topY);
      ctx.lineTo(Math.min(cw - 4, ox + dw + 8), topY);
      ctx.moveTo(Math.max(4, ox - 8), bottomY);
      ctx.lineTo(Math.min(cw - 4, ox + dw + 8), bottomY);
      ctx.stroke();

      // Crisp bounding outline
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(245, 216, 126, 0.35)";
      ctx.strokeRect(ox - 0.5, oy - 0.5, dw + 1, dh + 1);
      ctx.restore();
    }
  }

  function updateInspectorMeta() {
    const item = itemMap.get(selectedId);
    if (!item) return;
    if (selectedNameEl) selectedNameEl.textContent = item.name;
    if (selectedSizeEl) selectedSizeEl.textContent = `${item.width} × ${item.height} px`;
    if (selectedMarginsEl) {
      const m = item.margin;
      selectedMarginsEl.textContent = `L:${m.left} · R:${m.right} · T:${m.top} · B:${m.bottom} px`;
    }
    if (selectedSliceableEl) {
      selectedSliceableEl.textContent = item.sliceable
        ? (selectedSliceableEl.dataset.yes ?? "")
        : (selectedSliceableEl.dataset.no ?? "");
    }
    if (originalLink) originalLink.href = item.file;
    if (canvas) canvas.setAttribute("aria-label", item.name);

    for (const btn of hudSelectButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.uikitSelect === selectedId));
    }
    for (const card of cards) {
      card.dataset.selected = String(card.dataset.uikitId === selectedId);
    }
  }

  async function applyPalette(paletteId: string) {
    activePaletteId = paletteId;
    workbench!.dataset.activePalette = paletteId;
    for (const btn of paletteButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.uikitPalette === paletteId));
    }
    await drawInspector();

    // Recolor every sprite image in HUD stage and 36-item grid with cached nearest-neighbor data URLs
    const imgs = [...document.querySelectorAll<HTMLImageElement>("img[data-uikit-img]")];
    await Promise.all(
      imgs.map(async img => {
        const id = img.dataset.uikitImg;
        const item = id ? itemMap.get(id) : undefined;
        if (!item) return;
        const url = await getRecoloredDataUrl(item, paletteId);
        if (activePaletteId === paletteId) img.src = url;
      }),
    );
  }

  async function exportPng(itemId: string) {
    const item = itemMap.get(itemId);
    if (!item) return;
    const off = await renderRecoloredCanvas(item, activePaletteId);
    const palette = UI_KIT_PALETTES.find(p => p.id === activePaletteId) ?? UI_KIT_PALETTES[0];
    const suffix = activePaletteId === UI_KIT_PALETTES[0].id ? "" : `-${activePaletteId}`;
    const filename = `${item.id}${suffix}.png`;

    const blob = await new Promise<Blob | null>(resolve => off.toBlob(resolve, "image/png"));
    const href = blob ? URL.createObjectURL(blob) : off.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    if (blob) setTimeout(() => URL.revokeObjectURL(href), 30_000);

    if (statusEl) {
      const tpl = statusEl.dataset.done ?? "Exported {file} ({palette}).";
      const paletteName = palette.names[manifest.lang as keyof typeof palette.names] ?? palette.names.en;
      statusEl.textContent = tpl.replace("{file}", filename).replace("{palette}", paletteName);
    }
  }

  // Wire palette buttons
  for (const btn of paletteButtons) {
    btn.addEventListener("click", () => {
      const id = btn.dataset.uikitPalette;
      if (id) void applyPalette(id);
    });
  }

  // Wire HUD piece & card inspect buttons
  document.addEventListener("click", event => {
    const target = event.target as HTMLElement | null;
    const selectTrigger = target?.closest<HTMLElement>("[data-uikit-select]");
    if (selectTrigger?.dataset.uikitSelect) {
      selectedId = selectTrigger.dataset.uikitSelect;
      updateInspectorMeta();
      void drawInspector();
      if (selectTrigger.closest("[data-uikit-catalog]")) {
        workbench.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      return;
    }
    const dlTrigger = target?.closest<HTMLElement>("[data-uikit-download]");
    if (dlTrigger?.dataset.uikitDownload) {
      void exportPng(dlTrigger.dataset.uikitDownload);
    }
  });

  // Wire 9-Slice guides toggle
  guidesToggle?.addEventListener("click", () => {
    showGuides = !showGuides;
    guidesToggle.setAttribute("aria-pressed", String(showGuides));
    workbench.dataset.guidesVisible = String(showGuides);
    void drawInspector();
  });

  // Wire inspector export button
  exportBtn?.addEventListener("click", () => {
    void exportPng(selectedId);
  });

  // Wire category filters on the 36-item catalog
  for (const btn of filterButtons) {
    btn.addEventListener("click", () => {
      const cat = btn.dataset.uikitFilter ?? "all";
      let shown = 0;
      for (const card of cards) {
        const visible = cat === "all" || card.dataset.uikitCategory === cat;
        card.hidden = !visible;
        if (visible) shown++;
      }
      for (const chip of filterButtons) {
        chip.setAttribute("aria-pressed", String(chip.dataset.uikitFilter === cat));
      }
      if (countEl?.dataset.template) {
        countEl.textContent = countEl.dataset.template.replace("{count}", String(shown));
      }
    });
  }

  // Initial state paint
  workbench.dataset.activePalette = activePaletteId;
  workbench.dataset.guidesVisible = String(showGuides);
  updateInspectorMeta();
  void drawInspector();
}
