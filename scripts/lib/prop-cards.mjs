export const fileSize = (bytes, lang) => {
  const format = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  return bytes >= 1_000_000 ? `${format.format(bytes / 1_000_000)} MB` : `${format.format(bytes / 1000)} kB`;
};

/** Shared prop shelf for the assets hub, category page and future home placement. */
export function renderPropCards(products, { lang, t, esc, downloads }) {
  return products.map(asset => {
    const name = asset.product_id ? t("v3.product") : esc(asset.name[lang]);
    const description = asset.product_id ? t("r2.chestInfo") : esc(asset.summary[lang]);
    const archive = downloads.get(asset.id);
    return `<article class="catalog-card prop-card" data-asset-category="props">
      <div class="catalog-media prop-card-stage">
        <img class="prop-card-model" src="${archive.poster}" width="640" height="360" alt="" loading="lazy" decoding="async">
        <img class="prop-card-sprite" src="${archive.frame}" width="64" height="64" alt="" loading="lazy" decoding="async">
        <button class="prop-card-switch btn" type="button" aria-pressed="false" aria-label="${t("r2.pixelPreview")} · ${name}">64px</button>
      </div>
      <div class="catalog-body">
        <b class="catalog-title">${name}</b><p>${description}</p>
        <div class="catalog-tags"><span class="prop-card-badge">Pixel-ready · 64px</span><span>CC0</span><span>GLB</span><span>PNG</span></div>
        <div class="catalog-actions">
          <a class="catalog-cta" href="/free-assets/${asset.id}/">${t("r2.propDetails")} →</a>
          <a class="btn catalog-download" href="${archive.href}" download aria-label="${t("r2.download")} · ${name}">ZIP · ${fileSize(archive.bytes, lang)}</a>
        </div>
      </div>
    </article>`;
  });
}
