import { fileSize, renderPropCards } from "./prop-cards.mjs";
import { audioCollections, templateCatalog, feelCatalog } from "../../src/data/assets-catalog.mjs";

const media = image => `<div class="catalog-media"><img src="${image}" width="640" height="360" alt="" decoding="async"></div>`;
const tags = values => `<div class="catalog-tags">${values.map(value => `<span>${value}</span>`).join("")}</div>`;
const action = (href, label) => `<a class="catalog-cta" href="${href}">${label}</a>`;
export const templateFile = (slug, lang) => `/downloads/${slug}${slug === "upgrade-draft" ? "." + lang : ""}.html`;

export function renderCatalog(kind, { lang, lookup, esc, products, downloads, groups }) {
  const t = key => esc(lookup(lang, key));
  const format = (key, count) => t(key).replace("{count}", new Intl.NumberFormat(lang).format(count));
  const img = path => media(path.replace("/previews/en/", lang === "zh" ? "/previews/zh/" : "/previews/en/"));
  const grid = cards => `<div class="catalog-grid">${cards.join("")}</div>`;
  const card = ({ category, href, title, description, picture, meta, cta, extra = "", download = "", downloadLabel = t("r2.download"), inline = false }) => {
    const outer = inline ? "article" : "a";
    const attributes = inline ? "" : ` href="${href}"`;
    return `<${outer} class="catalog-card"${category ? ` data-asset-category="${category}"` : ""}${attributes}>
      ${picture}<div class="catalog-body"><b class="catalog-title">${title}</b><p>${description}</p>${extra}
      ${tags(meta)}${inline ? `<div class="catalog-actions">${action(href, cta)}${download ? `<a class="btn catalog-download" href="${download}" download>${downloadLabel}</a>` : ""}</div>` : `<span class="catalog-cta">${cta}</span>`}</div>
    </${outer}>`;
  };

  if (kind === "feel") return grid(feelCatalog.map(([href, title, desc, picture, badge]) => card({
    href, title: t(title), description: t(desc), picture: img(picture), meta: [t(badge)], cta: t("r2.openLab"),
  })));

  if (kind === "tools") return groups.map(({title, tools}) => `<section class="catalog-section"><h2>${t(title)}</h2>${grid(tools.map(([href, name, desc, picture, query]) => card({
    href: href + (query ?? ""), title: t(name), description: t(desc), picture: img(`/previews/r2/${picture}.webp`), meta: [], cta: t("r2.openTool"),
  })))}</section>`).join("");

  if (kind === "template") return grid(templateCatalog.map(([slug, title, desc]) => card({
    href: `/templates/${slug}/`, title: t(title), description: t(desc),
    picture: img(`/previews/r2/${slug}.webp`), meta: ["CC0", t("r2.singleFile"), t("r2.playable")],
    cta: t("tplIndex.open"), inline: true, download: templateFile(slug, lang),
  })));

  const props = () => renderPropCards(products, { lang, t, esc, downloads: downloads.props });
  if (kind === "props") return grid(props());

  const sounds = audioCollections.map(([filter, title, companion]) => {
    const pack = downloads.sounds.get(filter);
    const { clips } = pack;
    const path = clips.find(clip => clip.filter_id === filter).download_path;
    const related = companion ? action(`/audio-scenes/?scene=${companion[0]}`, t(companion[1])) : "";
    return card({
      category: "sounds", href: `/audio-scenes/?scene=${filter}`, title: t(title),
      description: format("r2.clips", clips.length), picture: img(`/previews/r2/audio-${filter}.webp`),
      meta: ["CC0", "OGG", "WAV"], inline: true, cta: t("r2.preview"),
      download: pack.href, downloadLabel: `ZIP · ${fileSize(pack.bytes, lang)}`,
      extra: `<div class="catalog-sample"><button class="btn" type="button" aria-label="${t("r2.listen")} · ${t(title)}" aria-pressed="false">${t("r2.listen")}</button><audio class="catalog-player" preload="none" hidden><source src="${esc(path)}" type="audio/ogg"><source src="${esc(path.replace("/samples/", "/wav/").replace(/\.ogg$/, ".wav"))}" type="audio/wav"></audio><span class="catalog-audio-error" role="status"></span></div>${related}`,
    });
  });

  if (kind === "sounds") return grid(sounds);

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

  const filters = [["all", "r2.all"], ["props", "r2.props"], ["sounds", "nav.sounds"], ["icons", "r2.iconFilter"]];
  return `<div class="catalog-filters" role="group" aria-label="${t("nav.allAssets")}">${filters.map(([id, label]) =>
    `<button type="button" class="btn" data-filter="${id}" aria-pressed="${id === "all"}">${t(label)}</button>`).join("")}</div>
    ${grid([...props(), ...sounds, ...icons, iconDirectory])}
    <nav class="asset-channel-links" aria-label="${t("r2.assetCollections")}">
      ${action("/free-assets/props/", t("nav.props"))}${action("/free-assets/sounds/", t("nav.sounds"))}${action("/free-assets/icons/", t("nav.icons"))}
    </nav>
    <section class="asset-cross-channel">
      <h2>${t("r2.moreChannels")}</h2>
      <div class="asset-channel-links">
        ${action("/effects/", t("nav.effectLibrary"))}${action("/vfx-generator/", t("vfx.name"))}${action("/templates/", t("r2.cc0Templates"))}
      </div>
    </section>`;
}
