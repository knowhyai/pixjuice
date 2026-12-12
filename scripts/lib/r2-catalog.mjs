import { gameViewCopy } from "../../src/data/game-view-copy.mjs";
import { getCatalogSelection, matchesAssetFilters, modelCategories, propFormats } from "../../src/lib/assets/prop-formats.mjs";
import { renderPropShelf } from "./prop-cards.mjs";
import { templateCatalog, feelCatalog } from "../../src/data/assets-catalog.mjs";
import { renderSfxPackShelf } from "./sfx-library.mjs";
import { renderUiKitHubCard } from "./ui-kit-page.mjs";
import { studioOffer } from "./sfx-studio.mjs";
import { sfxCopy } from "../../src/data/sfx-copy.mjs";
import { uiKitCopy } from "../../src/data/ui-kit-copy.mjs";
import { previewFor } from "../../src/data/hover-previews.mjs";

const filterToggleCopy = {
  en: "Format & 2D/3D view",
  zh: "格式与 2D/3D 视角",
  ja: "形式・2D/3D 視点",
  ko: "형식 및 2D/3D 시점",
  es: "Formato y vista 2D/3D",
};

// A card with a hover preview (src/hover/) marks its media box as the stage the canvas overlays.
const media = (image, preview) => `<div class="catalog-media"${preview ? " data-hover-stage" : ""}><img src="${image}" width="640" height="360" alt="" decoding="async"></div>`;
const tags = values => `<div class="catalog-tags">${values.map(value => `<span>${value}</span>`).join("")}</div>`;
const action = (href, label) => `<a class="site-action site-action-primary" href="${href}">${label}</a>`;
export const templateFile = (slug, lang) => `/downloads/${slug}${slug === "upgrade-draft" ? "." + lang : ""}.html`;

// Apply query filters while parsing the static catalog, before the deferred
// interactive bundle can reflow a shelf that has already painted.
export const catalogFilterGate = `<script>
  if (/[?&](type|format|kind|propMode|propView)=/.test(location.search)) document.currentScript.parentElement.hidden = true;
</script>`;

const initialFilters = `<script>
  (() => {
    const root = document.currentScript.closest(".catalog-page");
    if (!root.hidden) return;
    const modelCategories = ${JSON.stringify(modelCategories)};
    ${getCatalogSelection}
    ${matchesAssetFilters}
    const find = selector => [...root.querySelectorAll(selector)];
    const tabs = find("[data-filter]");
    const formats = find("[data-format-filter]");
    const kinds = find("[data-kind-filter]");
    const selection = getCatalogSelection(tabs, formats, kinds, new URLSearchParams(location.search));
    const showFormats = selection.category === "all" || modelCategories.includes(selection.category);
    const filters = showFormats ? selection : { ...selection, format: "all", kind: "all" };
    for (const [buttons, key, selected] of [
      [tabs, "filter", selection.category],
      [formats, "formatFilter", selection.format],
      [kinds, "kindFilter", selection.kind],
    ]) {
      for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset[key] === selected));
    }
    root.querySelector("[data-catalog-formats]").hidden = !showFormats;
    const toggle = root.querySelector("[data-catalog-filter-toggle]");
    if (toggle) {
      toggle.hidden = !showFormats;
      toggle.dataset.active = String(filters.format !== "all" || filters.kind !== "all");
      if (showFormats && (filters.format !== "all" || filters.kind !== "all" || /[?&](propMode|propView)=/.test(location.search))) {
        toggle.setAttribute("aria-expanded", "true");
      }
    }
    for (const card of find("[data-asset-category]")) {
      card.hidden = !matchesAssetFilters({
        category: card.dataset.assetCategory,
        formats: card.dataset.assetFormats?.split(" ") ?? [],
        kind: card.dataset.assetKind,
      }, filters);
    }
    const shelf = root.querySelector("[data-prop-shelf]");
    shelf.hidden = !shelf.querySelector("[data-asset-category]:not([hidden])");
    root.hidden = false;
  })();
</script>`;

export function renderCatalog(kind, { lang, lookup, esc, products, downloads, groups, sfxPacks, uiKit }) {
  const t = key => esc(lookup(lang, key));
  const img = (path, preview) => media(path.replace("/previews/en/", lang === "zh" ? "/previews/zh/" : "/previews/en/"), preview);
  const grid = cards => `<div class="catalog-grid">${cards.join("")}</div>`;
  const card = ({ category, href, title, description, picture, meta, cta, extra = "", download = "", downloadLabel = t("r2.download"), inline = false, preview = null }) => {
    const outer = inline ? "article" : "a";
    const attributes = inline ? "" : ` href="${href}"`;
    return `<${outer} class="catalog-card"${category ? ` data-asset-category="${category}"` : ""}${attributes}${preview ? ` data-hover-preview="${preview}"` : ""}>
      ${picture}<div class="catalog-body"><b class="catalog-title">${title}</b><p>${description}</p>${extra}
      ${tags(meta)}${inline ? `<div class="catalog-actions">${action(href, cta)}${download ? `<a class="btn catalog-download" href="${download}" download>${downloadLabel}</a>` : ""}</div>` : `<span class="catalog-cta">${cta}</span>`}</div>
    </${outer}>`;
  };

  if (kind === "feel") return grid(feelCatalog.map(([href, title, desc, picture, badge]) => card({
    href, title: t(title), description: t(desc), picture: img(picture, previewFor(href)), meta: [t(badge)], cta: t("r2.openLab"), preview: previewFor(href),
  })));

  if (kind === "tools") return groups.map(({title, tools}) => `<section class="catalog-section"><h2>${t(title)}</h2>${grid(tools.map(([href, name, desc, picture, query]) => card({
    href: href + (query ?? ""), title: t(name), description: t(desc), picture: img(`/previews/r2/${picture}.webp`, previewFor(href)), meta: [], cta: t("r2.openTool"), preview: previewFor(href),
  })))}</section>`).join("");

  if (kind === "template") return grid(templateCatalog.map(([slug, title, desc]) => {
    const preview = previewFor(`/templates/${slug}/`);
    return card({
      href: `/templates/${slug}/`, title: t(title), description: t(desc),
      picture: img(`/previews/r2/${slug}.webp`, preview), meta: ["CC0", t("r2.singleFile"), t("r2.playable")],
      cta: t("tplIndex.open"), inline: true, download: templateFile(slug, lang), preview,
    });
  }));

  const modelProducts = kind === "props" ? products.filter(asset => asset.category !== "buildings") : products;
  const props = () => renderPropShelf(modelProducts, { lang, t, esc, downloads: downloads.props });
  const formats = () => {
    const copy = gameViewCopy[lang];
    const kinds = ["prop", "building", "character"].filter(type =>
      modelProducts.some(asset => asset.category !== "buildings" && (asset.assetKind ?? "prop") === type));
    const buttons = (items, attr) => items.map(([id, label]) =>
      `<button type="button" class="btn" ${attr}="${id}" aria-pressed="${id === "all"}">${esc(label)}</button>`).join("");
    const formatLabels = { views: copy.views, pixel: `64px ${copy.pixel}`, glb: copy.model };
    return `<div class="catalog-formats" data-catalog-formats>
      <p class="catalog-format-description">${esc(copy.summary)}</p>
      <div class="catalog-filters" role="group" aria-label="${esc(copy.format)}">
        ${buttons([["all", copy.all], ...propFormats.map(([id]) => [id, formatLabels[id]])], "data-format-filter")}
      </div>
      ${kinds.length > 1 ? `<div class="catalog-filters" role="group" aria-label="${esc(copy.kind)}">
        ${buttons([["all", copy.allKinds], ...kinds.map(id => [id, copy[id]])], "data-kind-filter")}
      </div>` : ""}
    </div>`;
  };
  if (kind === "props") return formats() + props() + initialFilters;

  const iconDirectory = card({
    category: "icons", href: "/free-icons/", title: t("r2.icons"), description: t("r2.iconInfo"),
    picture: `<div class="catalog-media catalog-media--icons">${["game-icons/fireball", "pixelarticons/sword", "game-icons/locked-chest", "lucide/palette"]
      .map(path => `<img src="/free-icons/samples/${path}.svg" width="64" height="64" alt="">`).join("")}</div>`,
    meta: [t("r2.mixedLicenses")], cta: t("r2.preview"), inline: true,
    extra: `<div class="catalog-actions">${["animated", "game", "ui"].map(id =>
      action(`/free-icons/?category=${id}`,t(`fi.${id}`))).join("")}</div>`,
  });

  const icons = products.map(asset => {
    const name = asset.product_id ? t("v3.product") : esc(asset.name[lang]);
    const path = `/free-assets/${esc(asset.icon)}`;
    return card({
      category: "icons", href: `/free-assets/${asset.id}/`, title: name, description: t("r2.inventoryPng"),
      picture: `<div class="catalog-media inventory-icon"><img src="${path}" width="128" height="128" alt="" loading="lazy" decoding="async"></div>`,
      meta: ["CC0", "128 × 128"], inline: true, cta: t("r2.propDetails"), download: path,
      downloadLabel: `${t("r2.download")} PNG`,
    });
  });
  if (kind === "icons") return grid([...icons, iconDirectory]);

  const filters = [["all", t("r2.all")], ["props", t("r2.props")], ["buildings", esc(gameViewCopy[lang].building)], ["sounds", t("nav.sounds")], ["ui-kit", esc(uiKitCopy[lang].hubFilter)], ["icons", t("r2.iconFilter")]];
  return `${studioOffer(lang, "catalog-studio-offer")}
    <div class="catalog-filters catalog-primary-filters" role="group" aria-label="${t("nav.allAssets")}">${filters.map(([id, label]) =>
    `<button type="button" class="btn" data-filter="${id}" aria-pressed="${id === "all"}">${label}</button>`).join("")}</div>
    <button type="button" class="btn catalog-filter-toggle" data-catalog-filter-toggle aria-expanded="false"><span>${esc(filterToggleCopy[lang])}</span><span class="catalog-filter-caret" aria-hidden="true">▾</span></button>
    ${formats()}
    ${props()}
    ${grid([`<section class="sfx-pack-section sfx-hub-packs" data-asset-category="sounds">
      <h2><a href="/free-assets/sounds/">${esc(sfxCopy[lang].packs)}</a></h2>
      ${renderSfxPackShelf(lang, sfxPacks)}
    </section>`, renderUiKitHubCard(lang, uiKit?.zipBytes ?? 20083), ...icons, iconDirectory])}
    <nav class="asset-channel-links" aria-label="${t("r2.assetCollections")}">
      ${action("/free-assets/props/", t("nav.props"))}${action("/free-assets/sounds/", t("nav.sounds"))}${action("/free-assets/ui-kit/", esc(uiKitCopy[lang].navLabel))}${action("/free-assets/icons/", t("nav.icons"))}
    </nav>
    <section class="asset-cross-channel">
      <h2>${t("r2.moreChannels")}</h2>
      <div class="asset-channel-links">
        ${action("/effects/", t("nav.effectLibrary"))}${action("/vfx-generator/", t("vfx.name"))}${action("/templates/", t("r2.cc0Templates"))}
      </div>
    </section>${initialFilters}`;
}
