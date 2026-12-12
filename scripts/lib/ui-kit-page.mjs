import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { uiKitCopy, uiKitItemName } from "../../src/data/ui-kit-copy.mjs";
import { UI_KIT_CATEGORIES, UI_KIT_PALETTES } from "../../src/data/ui-kit-palettes.mjs";
import { fileSize } from "./prop-cards.mjs";
import { renderAssetGuideBody } from "./asset-guides.mjs";
import { studioOffer } from "./sfx-studio.mjs";
import { escapeHtml as esc } from "./site-copy.mjs";

export const uiKitPath = "free-assets/ui-kit/";
export const uiKitRoot = "/free-assets/ui-kit/";

export async function readUiKitLibrary() {
  const manifest = JSON.parse(await readFile("public/ui-kit/manifest.json", "utf8"));
  const zipStat = await stat(join("public", manifest.bundle));
  return { ...manifest, zipBytes: zipStat.size };
}

function renderEngineSnippets(lang) {
  const copy = uiKitCopy[lang];
  const snippets = {
    "Godot 4 · NinePatchRect": `var panel := NinePatchRect.new()\npanel.texture = preload("res://ui-kit/panels/ui-dialog-panel.png")\npanel.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST\npanel.patch_margin_left = 12; panel.patch_margin_right = 12\npanel.patch_margin_top = 12; panel.patch_margin_bottom = 12`,
    "Unity · Sprite Editor 9-Slice": `// Set Import Filter Mode = Point (no filter), Border = (12, 12, 12, 12)\nvar img = GetComponent<UnityEngine.UI.Image>();\nimg.sprite = Resources.Load<Sprite>("ui-kit/panels/ui-dialog-panel");\nimg.type = UnityEngine.UI.Image.Type.Sliced;`,
    "Phaser 3 · add.nineslice": `// Set pixelArt: true in Phaser.Game config\nthis.load.image('dialog', 'ui-kit/panels/ui-dialog-panel.png');\nthis.add.nineslice(320, 220, 'dialog', 0, 240, 120, 12, 12, 12, 12);`,
    "CSS · border-image": `.pixel-panel {\n  border: 24px solid transparent;\n  border-image: url('/ui-kit/panels/ui-dialog-panel.png') 12 fill stretch;\n  image-rendering: pixelated;\n}`,
  };
  return `<details class="studio-engines uikit-engines"><summary>${esc(copy.enginesSummary)}</summary>
    <div>${Object.entries(snippets).map(([title, code]) => `<section><strong>${esc(title)}</strong><pre><code>${esc(code)}</code></pre></section>`).join("")}</div>
  </details>`;
}

function renderPaletteBar(lang) {
  const copy = uiKitCopy[lang];
  return `<div class="uikit-palettes" role="group" aria-label="${esc(copy.paletteLabel)}">${UI_KIT_PALETTES.map((palette, i) => `
    <button type="button" class="uikit-palette-btn" data-uikit-palette="${palette.id}" aria-pressed="${i === 0}">
      <span class="uikit-swatches" aria-hidden="true">${palette.swatches.map(hex => `<i style="background:${hex}"></i>`).join("")}</span>
      <span>${esc(palette.names[lang])}</span>
    </button>`).join("")}</div>`;
}

function renderHudMockup(lang, itemMap) {
  const copy = uiKitCopy[lang];
  const piece = (id, cls = "", extra = "") => {
    const item = itemMap.get(id);
    const name = uiKitItemName(lang, id);
    return `<button type="button" class="uikit-hud-piece ${cls}" data-uikit-select="${id}" aria-label="${esc(name)}" aria-pressed="${id === "ui-dialog-panel"}">
      <img src="${item.file}" width="${item.width}" height="${item.height}" alt="${esc(name)}" data-uikit-img="${id}" decoding="async">
      ${extra}
    </button>`;
  };
  return `<div class="uikit-hud-stage" data-uikit-hud aria-label="${esc(copy.hudStageTitle)}">
    <div class="uikit-hud-top">
      <div class="uikit-hud-vitals">
        <div class="uikit-hud-row">${piece("ui-badge-heart", "is-badge")}${piece("ui-hp-bar", "is-bar")}</div>
        <div class="uikit-hud-row">${piece("ui-badge-gem", "is-badge")}${piece("ui-mp-bar", "is-bar")}</div>
        <div class="uikit-hud-row">${piece("ui-xp-bar", "is-xp")}${piece("ui-badge-star", "is-badge")}</div>
      </div>
      <div class="uikit-hud-right">
        <div class="uikit-hud-mini-meta">${piece("ui-badge-coin", "is-badge")}${piece("ui-overlay-toggle", "is-toggle")}</div>
        ${piece("ui-minimap-frame", "is-minimap")}
      </div>
    </div>
    <div class="uikit-hud-boss">${piece("ui-boss-hp-bar", "is-boss-bar")}</div>
    <div class="uikit-hud-bottom">
      <div class="uikit-hud-dialog-wrap">
        ${piece("ui-dialog-panel", "is-dialog", `<span class="uikit-hud-dialog-copy"><b>${esc(copy.hudDialogTitle)}</b><span>${esc(copy.hudDialogLine)}</span></span>`)}
        <div class="uikit-hud-dialog-actions">
          ${piece("ui-btn-confirm", "is-btn", `<span class="uikit-hud-btn-label">${esc(copy.hudConfirm)}</span>`)}
          ${piece("ui-btn-danger", "is-btn", `<span class="uikit-hud-btn-label">${esc(copy.hudDanger)}</span>`)}
        </div>
      </div>
      <div class="uikit-hud-dock">
        ${piece("ui-overlay-pips", "is-pips")}
        ${piece("ui-hotbar-4", "is-hotbar")}
      </div>
    </div>
  </div>`;
}

function renderInspector(lang, initial) {
  const copy = uiKitCopy[lang];
  const m = initial.margin;
  const initialName = uiKitItemName(lang, initial.id);
  return `<aside class="uikit-inspector" data-uikit-inspector aria-label="${esc(copy.inspectorTitle)}">
    <header class="uikit-inspector-head">
      <div>
        <small>${esc(copy.inspectorTitle)}</small>
        <h3 data-uikit-selected-name>${esc(initialName)}</h3>
      </div>
      <button type="button" class="uikit-guide-toggle" data-uikit-guides-toggle aria-pressed="true">${esc(copy.toggleGuides)}</button>
    </header>
    <div class="uikit-inspector-stage">
      <canvas data-uikit-inspector-canvas width="256" height="192" aria-label="${esc(initialName)}"></canvas>
    </div>
    <dl class="uikit-specs">
      <div><dt>${esc(copy.sizeLabel)}</dt><dd data-uikit-selected-size>${initial.width} × ${initial.height} px</dd></div>
      <div><dt>${esc(copy.marginsLabel)}</dt><dd data-uikit-selected-margins>L:${m.left} · R:${m.right} · T:${m.top} · B:${m.bottom} px</dd></div>
    </dl>
    <p class="uikit-slice-note" data-uikit-selected-sliceable data-yes="${esc(copy.sliceableYes)}" data-no="${esc(copy.sliceableNo)}">${esc(initial.sliceable ? copy.sliceableYes : copy.sliceableNo)}</p>
    <div class="uikit-inspector-actions">
      <button type="button" class="uikit-export-btn" data-uikit-export-selected>${esc(copy.exportRecolored)}</button>
      <a class="uikit-original-link" data-uikit-original-link href="${initial.file}" download>${esc(copy.exportOriginal)}</a>
    </div>
    <p class="uikit-export-status" data-uikit-status role="status" data-ready="${esc(copy.exportStatusReady)}" data-done="${esc(copy.exportStatusDone)}">${esc(copy.exportStatusReady)}</p>
  </aside>`;
}

function renderItemCard(item, lang) {
  const copy = uiKitCopy[lang];
  const name = uiKitItemName(lang, item.id);
  const m = item.margin;
  const catLabel = copy.categories[item.category].replace(/\s*\(\d+\)$/, "");
  return `<article class="uikit-card" data-uikit-card data-uikit-id="${item.id}" data-uikit-category="${item.category}" data-selected="${item.id === "ui-dialog-panel"}">
    <button type="button" class="uikit-card-stage" data-uikit-select="${item.id}" aria-label="${esc(name)} · ${esc(copy.inspectBtn)}">
      <img src="${item.file}" width="${item.width}" height="${item.height}" alt="${esc(name)}" data-uikit-img="${item.id}" loading="lazy" decoding="async">
    </button>
    <div class="uikit-card-body">
      <div class="uikit-card-head">
        <h3>${esc(name)}</h3>
        <span class="uikit-cat-badge">${esc(catLabel)}</span>
      </div>
      <div class="uikit-card-meta">
        <span>${item.width}×${item.height} px</span>
        <span>9-Slice ${m.left}/${m.right}/${m.top}/${m.bottom}</span>
      </div>
      <div class="uikit-card-actions">
        <button type="button" class="uikit-card-inspect" data-uikit-select="${item.id}">${esc(copy.inspectBtn)}</button>
        <button type="button" class="uikit-card-dl" data-uikit-download="${item.id}">${esc(copy.downloadBtn)}</button>
      </div>
    </div>
  </article>`;
}

export function renderUiKitWorkshop({ lang, library, assetLabel }) {
  const copy = uiKitCopy[lang];
  const itemMap = new Map(library.items.map(item => [item.id, item]));
  const initial = itemMap.get("ui-dialog-panel") ?? library.items[0];
  const zipSize = fileSize(library.zipBytes, lang);
  const clientData = {
    lang,
    items: library.items.map(item => ({
      id: item.id,
      name: uiKitItemName(lang, item.id),
      category: item.category,
      width: item.width,
      height: item.height,
      margin: item.margin,
      sliceable: item.sliceable,
      file: item.file,
      ...(item.frameHeight ? { frameHeight: item.frameHeight } : {}),
    })),
  };

  return `<nav class="asset-breadcrumb" aria-label="${esc(assetLabel)}">
    <a href="/free-assets/">${esc(assetLabel)}</a><span aria-hidden="true">/</span>
    <span aria-current="page">${esc(copy.navLabel)}</span>
  </nav>
  <section class="uikit-hero">
    <div>
      <a class="sfx-trust" href="${library.licenseUrl}">${esc(copy.trust)}</a>
      <h1>${esc(copy.heading)}</h1>
      <p class="catalog-intro uikit-geo-summary">${esc(copy.geoSummary)}</p>
    </div>
    <a class="sfx-bundle uikit-bundle" href="${library.bundle}" download>
      <strong>${esc(copy.bundleCta)} <span aria-hidden="true">↓</span></strong>
      <span>ZIP · ${esc(zipSize)} · ${esc(copy.bundleMeta)}</span>
    </a>
  </section>

  <section class="uikit-workbench" data-uikit-workbench aria-labelledby="uikit-workbench-heading">
    <div class="uikit-workbench-head">
      <div>
        <small>${esc(copy.workbenchEyebrow)}</small>
        <h2 id="uikit-workbench-heading">${esc(copy.workbenchTitle)}</h2>
        <p>${esc(copy.workbenchHint)}</p>
      </div>
      ${renderPaletteBar(lang)}
    </div>
    <div class="uikit-workbench-grid">
      ${renderHudMockup(lang, itemMap)}
      ${renderInspector(lang, initial)}
    </div>
    <script type="application/json" data-uikit-manifest>${JSON.stringify(clientData).replaceAll("<", "\\u003c")}</script>
  </section>

  ${renderEngineSnippets(lang)}
  ${studioOffer(lang)}

  <section class="uikit-catalog" data-uikit-catalog aria-labelledby="uikit-catalog-heading">
    <header class="sfx-browser-head">
      <h2 id="uikit-catalog-heading">${esc(copy.catalogTitle)}</h2>
      <p data-uikit-count data-template="${esc(copy.shown)}" role="status">${esc(copy.shown.replace("{count}", "36"))}</p>
    </header>
    <div class="sfx-chips uikit-filters" role="group" aria-label="${esc(copy.catalogTitle)}">
      <button type="button" data-uikit-filter="all" aria-pressed="true">${esc(copy.all)}</button>
      ${UI_KIT_CATEGORIES.map(cat => `<button type="button" data-uikit-filter="${cat}" aria-pressed="false">${esc(copy.categories[cat])}</button>`).join("")}
    </div>
    <div class="uikit-grid">${library.items.map(item => renderItemCard(item, lang)).join("")}</div>
  </section>`;
}

export function renderUiKitPage(html, { lang, guide, library, t }) {
  const copy = uiKitCopy[lang];
  return html
    .replace("data-uikit-content></div>", () => `data-uikit-content>${renderUiKitWorkshop({
      lang, library, assetLabel: t("nav.assets"),
    })}</div>`)
    .replace("data-asset-guide></article>", () => renderAssetGuideBody(guide, esc, lang, copy.guideHeading))
    .replace("data-asset-intro></div>", () => `data-asset-intro>
      <a class="catalog-cta" href="/free-assets/sounds/">${esc(copy.crossSounds)}</a>
    </div>`);
}

export function renderUiKitHubCard(lang, zipBytes) {
  const copy = uiKitCopy[lang];
  const size = fileSize(zipBytes, lang);
  return `<article class="catalog-card uikit-hub-card" data-asset-category="ui-kit">
    <div class="catalog-media uikit-hub-media">
      <img src="/ui-kit/preview-card.png" width="640" height="360" alt="${esc(copy.hubTitle)}" loading="lazy" decoding="async">
    </div>
    <div class="catalog-body">
      <b class="catalog-title">${esc(copy.hubTitle)}</b>
      <p>${esc(copy.hubDesc)}</p>
      <div class="catalog-tags"><span>CC0 1.0</span><span>36 PNG</span><span>9-Slice</span><span>5 Palettes</span></div>
      <div class="catalog-actions">
        <a class="site-action site-action-primary" href="${uiKitRoot}">${esc(copy.hubCta)}</a>
        <a class="btn catalog-download" href="/ui-kit/pixelartvfx-dark-fantasy-ui-kit-cc0.zip" download>${esc(copy.hubZip)} · ${esc(size)}</a>
      </div>
    </div>
  </article>`;
}
