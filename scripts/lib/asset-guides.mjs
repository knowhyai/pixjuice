import { readFile } from "node:fs/promises";

export const assetGuidePaths = ["props", "sounds", "icons"].map(kind => `free-assets/${kind}/`);

export async function loadAssetGuides(lang) {
  const file = new URL(`../../src/data/asset-guides/${lang}.txt`, import.meta.url);
  const documents = (await readFile(file, "utf8")).trim().split("\n---\n");
  if (documents.length !== assetGuidePaths.length) throw Error(`Missing asset guide: ${lang}`);
  return new Map(documents.map((document, i) => {
    const path = assetGuidePaths[i];
    const [copy, qa] = document.split("\n??\n");
    const [title, heading, description, ...body] = copy.split("\n");
    const lines = qa.split("\n");
    if (lines.length !== 8) throw Error(`Expected four FAQ entries: ${lang}/${path}`);
    const faq = Array.from({ length: 4 }, (_, j) => lines.slice(j * 2, j * 2 + 2));
    const sections = body.join("\n").split(/(?:^|\n)## /).slice(1).map(section => section.split("\n"));
    return [path, { title, heading, description, sections, faq }];
  }));
}

export function renderAssetGuide(html, guide, path, t, esc) {
  const source = path.endsWith("/sounds/") ? `<a class="catalog-cta" href="/audio-scenes/">${esc(t("nav.audioScenes"))} →</a>` : "";
  return html.replace('data-asset-intro></div>', () => `data-asset-intro>
    <nav class="asset-breadcrumb" aria-label="${esc(t("r2.assetCollections"))}">
      <a href="/free-assets/">${esc(t("nav.assets"))}</a><span aria-hidden="true">/</span>
      <span aria-current="page">${esc(t(`nav.${path.split("/")[1]}`))}</span>
    </nav>
    <h1>${esc(guide.heading)}</h1>
    <p class="catalog-intro">${esc(guide.description)}</p>
    ${source}
  </div>`).replace('data-asset-guide></article>', () => `data-asset-guide>
    ${guide.sections.map(([heading, ...paragraphs]) =>
      `<section><h2>${esc(heading)}</h2>${paragraphs.map(text => `<p>${esc(text)}</p>`).join("")}</section>`).join("")}
  </article>`);
}
