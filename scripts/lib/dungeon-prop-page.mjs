import { guideChunks, renderGuideBento } from "./guide-cards.mjs";
import { renderPropWorkbench } from "./prop-workbench.mjs";
import { fileSize } from "./prop-cards.mjs";
import { propCopy } from "../../src/data/dungeon-prop-copy.mjs";

const curatedSource = {
  en: "AI-assisted (Tripo), hand-curated",
  zh: "AI 辅助制作（Tripo），经人工筛选和调整",
  ja: "TripoによるAI支援制作。手作業で選定・調整",
  ko: "Tripo AI 지원 제작, 수작업으로 선별 및 조정",
  es: "Creación asistida por IA (Tripo), con selección y ajustes manuales",
};

export function renderDungeonPropPage(asset, lang, t, esc) {
  const copy = propCopy[lang];
  const name = asset.name[lang];
  const { idle, turntable, pixel } = asset.sprites;
  const curated = asset.source === "tripo-h3.5";
  const filePaths = [asset.glb.lod0, idle, turntable, pixel, asset.icon];
  const image = (path, label, width, height, attributes = "") =>
    `<img src="/free-assets/${esc(path)}" alt="${esc(label)}" width="${width}" height="${height}" ${attributes}>`;
  const downloads = filePaths.map((path, index) => {
    const bytes = asset.file_bytes[path];
    const text = fileSize(bytes, lang);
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
    <p class="prop-intro">${esc(curated ? asset.summary[lang] : copy.intro)}</p>
    ${renderPropWorkbench(asset, lang, esc)}
    <div class="fa-detail-grid">
      <section class="fa-info prop-downloads">
        <p class="prop-origin"><a class="fa-lic" data-prop-license href="/free-assets/${esc(asset.license.file)}" download>CC0 1.0 Universal</a> · ${esc(curated ? curatedSource[lang] : t("r2.tripoSource"))}</p>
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
    ${renderPropGuide(asset, lang, esc)}
  </article>`;
}

export function renderPropGuide(asset, lang, esc) {
  const copy = propCopy[lang];
  const orderTitle = {
    en: "Sheet layout and placement", zh: "精灵表与道具摆放", ja: "シートの構成と配置",
    ko: "시트 구성과 배치", es: "Distribución y colocación",
  };
  const cards = [
    [orderTitle[lang], copy.notes[asset.id], copy.order],
    ...["Godot 4", "Unity", "Phaser 3"].map((engine, i) => [engine, copy.engines[i]]),
  ].map(([title, ...paragraphs]) => ({
    title: esc(title), ...guideChunks(paragraphs.filter(Boolean).map(esc), lang),
  }));
  return `<section class="prop-guide guide-copy" data-prop-guide>
    <h2>${esc(copy.guide)}</h2>
    ${renderGuideBento(cards)}
  </section>`;
}
