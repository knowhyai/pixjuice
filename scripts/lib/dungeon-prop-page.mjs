import { propCopy } from "../../src/data/dungeon-prop-copy.mjs";

export function renderDungeonPropPage(asset, lang, t, esc) {
  const copy = propCopy[lang];
  const name = asset.name[lang];
  const { idle, turntable, pixel } = asset.sprites;
  const filePaths = [asset.glb.lod0, idle, turntable, pixel, asset.icon];
  const size = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const image = (path, label, width, height, attributes = "") =>
    `<img src="/free-assets/${esc(path)}" alt="${esc(label)}" width="${width}" height="${height}" ${attributes}>`;
  const downloads = filePaths.map((path, index) => {
    const bytes = asset.file_bytes[path];
    const text = bytes >= 1_000_000 ? `${size.format(bytes / 1_000_000)} MB` : `${size.format(bytes / 1000)} kB`;
    return `<a class="fa-file" href="/free-assets/${esc(path)}" download data-bytes="${bytes}">
      <span class="ext">${index === 0 ? "GLB" : "PNG"}</span>
      <span class="name">${esc(copy.files[index])}</span>
      <span class="prop-bytes">${text}</span><span aria-hidden="true">↓</span>
    </a>`;
  }).join("");
  const sample = (path, index, width, height, modifier = "") =>
    `<figure class="${modifier}">${image(path, "", width, height, 'decoding="async"')}<figcaption>${esc(copy.files[index])}</figcaption></figure>`;
  return `<article class="prop-detail">
    <h1 data-asset-heading>${esc(name)}</h1>
    <p class="prop-intro">${esc(copy.intro)}</p>
    <div class="fa-detail-grid">
      <section class="prop-view">
        <div class="prop-model" data-prop-model="/free-assets/${esc(asset.glb.lod0)}" aria-label="${esc(copy.preview)}">
          ${image(asset.thumb, name, 800, 450, 'fetchpriority="high"')}
        </div>
        <p class="prop-orbit" aria-hidden="true">${esc(copy.orbit)}</p>
      </section>
      <section class="fa-info prop-downloads">
        <a class="fa-lic" data-prop-license href="/free-assets/${esc(asset.license.file)}" download>CC0 1.0 Universal</a>
        <p class="body">${esc(t("fa.licenseNotice"))}</p>
        <div class="fa-files">${downloads}</div>
        <button class="tpl-btn tpl-btn-accent" type="button" data-prop-zip="${asset.id}" disabled>${esc(t("fa.downloadAll"))}</button>
        <p class="prop-download-status" role="status"></p>
      </section>
      <div class="prop-samples">
        ${sample(idle, 1, 256, 256)}
        ${sample(asset.icon, 4, 128, 128)}
        ${sample(turntable, 2, 1024, 128, "prop-strip")}
        ${sample(pixel, 3, 512, 64, "prop-strip prop-pixels")}
      </div>
    </div>
    <section class="prop-guide" data-prop-guide>
      <h2>${esc(copy.guide)}</h2>
      <p>${esc(copy.notes[asset.id])}</p>
      <p>${esc(copy.order)}</p>
      ${["Godot 4", "Unity", "Phaser 3"].map((engine, i) =>
        `<h3>${engine}</h3><p>${esc(copy.engines[i])}</p>`).join("")}
    </section>
  </article>`;
}
