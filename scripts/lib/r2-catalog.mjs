import { effectCollections, audioCollections, templateCatalog, feelCatalog } from "../../src/data/assets-catalog.mjs";

const media = (image, variant = "") => `<div class="catalog-media${variant ? " catalog-media--" + variant : ""}"><img src="${image}" width="640" height="360" alt="" decoding="async"></div>`;
const tags = values => `<div class="catalog-tags">${values.map(value => `<span>${value}</span>`).join("")}</div>`;
const action = (href, label, attrs = "") => `<a class="catalog-cta" href="${href}"${attrs}>${label}</a>`;
export const templateFile = (slug, lang) => `/downloads/${slug}${slug === "upgrade-draft" ? "." + lang : ""}.html`;

export function renderCatalog(kind, { lang, lookup, esc, manifest, isPublicListing, audio, effects, groups }) {
  const t = key => esc(lookup(lang, key));
  const format = (key, count) => t(key).replace("{count}", new Intl.NumberFormat(lang).format(count));
  const img = path => media(path.replace("/previews/en/", lang === "zh" ? "/previews/zh/" : "/previews/en/"));
  const grid = cards => `<div class="catalog-grid">${cards.join("")}</div>`;
  const card = ({ category, href, title, description, picture, meta, cta, extra = "", download = "", inline = false }) => {
    const outer = inline ? "article" : "a";
    const attributes = inline ? "" : ` href="${href}"`;
    return `<${outer} class="catalog-card"${category ? ` data-asset-category="${category}"` : ""}${attributes}>
      ${picture}<div class="catalog-body"><b class="catalog-title">${title}</b><p>${description}</p>${extra}
      ${tags(meta)}${inline ? `<div class="catalog-actions">${action(href, cta)}${download ? action(download, t("r2.download"), " download") : ""}</div>` : `<span class="catalog-cta">${cta}</span>`}</div>
    </${outer}>`;
  };

  if (kind === "feel") return grid(feelCatalog.map(([href, title, desc, picture, badge]) => card({
    href, title: t(title), description: t(desc), picture: img(picture), meta: [t(badge)], cta: t("r2.openLab"),
  })));

  if (kind === "tools") return groups.map(({title, tools}) => `<section class="catalog-section"><h2>${t(title)}</h2>${grid(tools.map(([href, name, desc, picture, query]) => card({
    href: href + (query ?? ""), title: t(name), description: t(desc), picture: img(`/previews/r2/${picture}.webp`), meta: [], cta: t("r2.openTool"),
  })))}</section>`).join("");

  const templates = templateCatalog.map(([slug, title, desc]) => card({
    href: `/templates/${slug}/`, title: t(title), description: t(desc), category: kind === "assets" ? "templates" : "",
    picture: img(`/previews/r2/${slug}.webp`), meta: ["CC0", t("r2.singleFile"), t("r2.playable")],
    cta: t("tplIndex.open"), inline: true, download: templateFile(slug, lang),
  }));
  if (kind === "template") return grid(templates);

  const fxCards = effectCollections.map(([id, sample]) => card({
    category: "effects", href: `/effects/#${id}`, title: t(`cat.${id}`),
    description: format("r2.effectInfo", Object.keys(effects).filter(key => key.startsWith(id + "/")).length),
    picture: img(`/previews/fx/${sample}.png`), meta: ["MIT"], cta: t("r2.preview"),
  }));

  const sounds = audioCollections.map(([filter, title]) => {
    const clips = audio.items.filter(clip => clip.filter_id === filter && clip.commercial_use);
    const path = clips[0].download_path;
    return card({
      category: "sounds", href: `/audio-scenes/?scene=${filter}`, title: t(title),
      description: format("r2.clips", clips.length), picture: img(`/previews/r2/audio-${filter}.webp`),
      meta: [clips[0].license_id, "OGG"], inline: true, cta: t("r2.preview"), download: path,
      extra: `<div class="catalog-sample"><button class="btn" type="button" aria-label="${t("r2.listen")} · ${t(title)}" aria-pressed="false">${t("r2.listen")}</button><audio class="catalog-player" preload="none" src="${esc(path)}" hidden></audio><span class="catalog-audio-error" role="status"></span></div>`,
    });
  });

  const icons = card({
    category: "icons", href: "/free-icons/", title: t("r2.icons"), description: t("r2.iconInfo"),
    picture: `<div class="catalog-media catalog-media--icons">${["game-icons/fireball", "pixelarticons/sword", "game-icons/locked-chest", "lucide/palette"]
      .map(path => `<img src="/free-icons/samples/${path}.svg" width="64" height="64" alt="">`).join("")}</div>`,
    meta: [t("r2.mixedLicenses")], cta: t("r2.preview"), inline: true,
    extra: `<div class="catalog-actions">${["animated", "game", "ui"].map(id =>
      action(`/free-icons/?category=${id}`,t(`fi.${id}`))).join("")}</div>`,
  });

  const props = [];
  const seen = new Set();
  for (const asset of manifest.assets) {
    if (!isPublicListing(asset) || !asset.thumb || !asset.license.commercial_use) continue;
    const id = asset.product_id || asset.id;
    if (seen.has(id)) continue;
    seen.add(id);
    const isChest = id === "chest-wood";
    const path = asset.glb?.lod0 || Object.values(asset.sprites || {})[0];
    props.push(card({
      category: "props", href: `/free-assets/${id}/`, title: isChest ? t("v3.product") : asset.titleKey ? t(asset.titleKey) : esc(asset.name[lang] || asset.name.en),
      description: isChest ? t("r2.chestInfo") : asset.icon ? esc(asset.summary[lang]) : asset.descriptionKey ? t(asset.descriptionKey) : t("r2.props"),
      picture: media(`/free-assets/${asset.catalog_thumb || asset.thumb}`, (asset.icon || asset.catalog_thumb) ? "" : "sprite"),
      meta: [esc(asset.license.id), ...(asset.glb ? ["GLB"] : []), ...(asset.sprites ? ["PNG"] : [])],
      inline: true, cta: t("r2.preview"), download: path ? `/free-assets/${path}` : "",
    }));
  }
  const assetGroups = [fxCards, sounds, props, [icons], templates];
  const cards = [...assetGroups.flatMap(group => group.slice(0, 1)), ...assetGroups.flatMap(group => group.slice(1))];
  const filters = [["all", "r2.all"], ["effects", "r2.effects"], ["sounds", "r2.sounds"],
    ["icons", "r2.icons"], ["templates", "nav.templates"], ...(props.length ? [["props", "r2.props"]] : [])];
  return `<div class="catalog-filters" role="group" aria-label="${t("r2.all")}">${filters.map(([id, label]) =>
    `<button type="button" class="btn" data-filter="${id}" aria-pressed="${id === "all"}">${t(label)}</button>`).join("")}</div>
    ${grid(cards)}`;
}
