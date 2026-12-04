import { propFormats } from "../../src/lib/assets/prop-formats.mjs";
import { gameViewCopy } from "../../src/data/game-view-copy.mjs";

export const fileSize = (bytes, lang) => {
  const format = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  return bytes >= 1_000_000 ? `${format.format(bytes / 1_000_000)} MB` : `${format.format(bytes / 1000)} kB`;
};

/** Shared prop shelf for the assets hub, category page and future home placement. */
export function renderPropCards(products, { lang, t, esc, downloads, workbenchCta = true }) {
  const labels = gameViewCopy[lang];
  return products.map(asset => {
    const name = asset.product_id ? t("v3.product") : esc(asset.name[lang]);
    const description = asset.product_id ? t("r2.chestInfo") : esc(asset.summary[lang]);
    const archive = downloads.get(asset.id);
    const formats = propFormats.filter(([, has]) => has(asset)).map(([format]) => format);
    const badges = { glb: "3D GLB", views: labels.views, pixel: `${labels.pixel} · 64px` };
    return `<article class="catalog-card prop-card" data-asset-category="props" data-asset-formats="${formats.join(" ")}" data-asset-kind="${esc(asset.assetKind ?? "prop")}">
      <div class="catalog-media prop-card-stage">
        <img class="prop-card-model" src="${archive.poster}" width="640" height="360" alt="" loading="lazy" decoding="async">
        <img class="prop-card-sprite" src="${archive.frame}" width="64" height="64" alt="" loading="lazy" decoding="async">
        <button class="prop-card-switch btn" type="button" aria-pressed="false" aria-label="${t("r2.pixelPreview")} · ${name}">64px</button>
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
