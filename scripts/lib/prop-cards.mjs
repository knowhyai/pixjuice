import { propFormats } from "../../src/lib/assets/prop-formats.mjs";
import { gameViewCopy } from "../../src/data/game-view-copy.mjs";
import { propShelfCopy } from "../../src/data/prop-shelf-copy.mjs";
import { defaultGameView, gameViews, viewSizes } from "../../src/lib/assets/game-views.mjs";

export const fileSize = (bytes, lang) => {
  const format = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  return bytes >= 1_000_000 ? `${format.format(bytes / 1_000_000)} MB` : `${format.format(bytes / 1000)} kB`;
};

export function renderPropShelf(products, options) {
  const { lang, esc } = options;
  const copy = propShelfCopy[lang];
  const labels = gameViewCopy[lang];
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const views = [defaultGameView, ...gameViews.filter(view => view !== defaultGameView)];
  const panel = (mode, content) => `<div class="prop-shelf-panel" role="tabpanel" id="prop-shelf-panel-${mode}" aria-labelledby="prop-shelf-tab-${mode}"${mode === "3d" ? ' inert' : ""}>${content}</div>`;
  return `<div class="prop-shelf" data-prop-shelf data-mode="2d">
    <aside class="prop-shelf-sidebar" aria-label="${esc(copy.label)}">
      <div class="prop-shelf-modes" role="tablist" aria-label="${esc(copy.label)}">
        ${[["2d", copy.sprite], ["3d", copy.model]].map(([mode, name]) =>
          `<button type="button" role="tab" class="btn" data-prop-mode="${mode}" id="prop-shelf-tab-${mode}" aria-controls="prop-shelf-panel-${mode}" aria-selected="${mode === "2d"}" tabindex="${mode === "2d" ? 0 : -1}">${esc(name)}</button>`).join("")}
      </div>
      <div class="prop-shelf-panels">
        ${panel("2d", `<p class="prop-shelf-label">${esc(copy.views)}</p>
          <div class="prop-shelf-views" role="group" aria-label="${esc(copy.views)}">
            ${views.map(view => `<button type="button" class="btn" data-prop-view="${view.id}" aria-pressed="${view === defaultGameView}">
              <span>${esc(copy.names[gameViews.indexOf(view)])}</span><small>${view.azimuth}° / ${number.format(view.elevation)}°</small>
            </button>`).join("")}
          </div>
          <div class="prop-shelf-styles" role="group" aria-label="${esc(labels.style)}">
            ${viewSizes.map(size => `<button type="button" class="btn" data-prop-size="${size}" aria-pressed="${size === 256}">${size === 256 ? esc(copy.semi) : `<span>${size}px</span> <span>${esc(copy.pixel)}</span>`}</button>`).join("")}
          </div>`)}
        ${panel("3d", `<p class="prop-shelf-hint">${esc(copy.hint)}</p>
          <button type="button" class="btn prop-shelf-exit" data-prop-shelf-exit disabled>${esc(copy.exit)}</button>`)}
      </div>
    </aside>
    <div class="catalog-grid">${renderPropCards(products, options).join("")}</div>
  </div>`;
}


function renderPropCards(products, { lang, t, esc, downloads, workbenchCta = true }) {
  const labels = gameViewCopy[lang];
  const copy = propShelfCopy[lang];
  return products.map(asset => {
    const name = asset.product_id ? t("v3.product") : esc(asset.name[lang]);
    const description = asset.product_id ? t("r2.chestInfo") : esc(asset.summary[lang]);
    const archive = downloads.get(asset.id);
    const formats = propFormats.filter(([, has]) => has(asset)).map(([format]) => format);
    const badges = { glb: "3D GLB", views: labels.views, pixel: `${labels.pixel} · 64px` };
    const presets = asset.game_views?.presets;
    const path = filename => `/free-assets/${esc(filename)}`;
    const initial = presets?.[defaultGameView.id];
    const previewPaths = presets && Object.fromEntries(gameViews.map(({ id }) =>
      [id, viewSizes.map(size => path(presets[id][size]))]));
    const hasModel = Boolean(asset.glb?.lod0);
    return `<article class="catalog-card prop-card" data-asset-category="${asset.category === "buildings" ? "buildings" : "props"}" data-asset-formats="${formats.join(" ")}" data-asset-kind="${esc(asset.assetKind ?? "prop")}" data-prop-id="${esc(asset.id)}"${previewPaths ? ` data-prop-images="${esc(JSON.stringify(previewPaths))}"` : ""}>
      <div class="catalog-media prop-card-stage"${hasModel ? ` data-shelf-model="${path(asset.glb.lod0)}"` : ""}>
        <img class="prop-card-model" src="${initial ? path(initial[256]) : archive.poster}" width="256" height="256" alt="" loading="lazy" decoding="async">
        <img class="prop-card-sprite" src="${initial ? path(initial[64]) : archive.frame}" width="64" height="64" alt="" loading="lazy" decoding="async">
        <button class="prop-card-switch btn" type="button" aria-pressed="false" aria-label="${t("r2.pixelPreview")} · ${name}">64px</button>
        ${hasModel ? `<button type="button" class="prop-card-orbit" data-prop-orbit aria-label="${esc(copy.launch)} · ${name}"><span class="prop-card-orbit-label"><span aria-hidden="true">↻</span> ${esc(copy.launch)}</span></button>
        <div class="prop-card-viewport" data-prop-viewport aria-label="${name} · ${esc(labels.drag)}" hidden></div>
        <div class="prop-card-controls" data-prop-controls hidden>
          <button class="btn" type="button" data-prop-reset disabled>${esc(copy.reset)}</button>
          <button class="btn" type="button" data-prop-close><span aria-hidden="true">×</span> ${esc(copy.exit)}</button>
        </div>
        <p class="prop-card-status" role="status" data-loading="${esc(labels.loading)}" data-error="${esc(labels.error)}"></p>` : ""}
      </div>
      <div class="catalog-body">
        <b class="catalog-title">${name}</b><p>${description}</p>
        <div class="catalog-tags">${["glb", "views", "pixel"].filter(format => formats.includes(format)).map(format => `<span${format === "pixel" ? ' class="prop-card-badge"' : ""}>${esc(badges[format])}</span>`).join("")}<span>CC0</span></div>
        <div class="catalog-actions">
          <a class="catalog-cta" href="/free-assets/${asset.id}/">${workbenchCta ? esc(labels.pick) : t("r2.propDetails")} →</a>
          <a class="btn catalog-download" href="${archive.href}" download aria-label="${t("r2.download")} · ${name}">ZIP · ${fileSize(archive.bytes, lang)}</a>
        </div>
      </div>
    </article>`;
  });
}
