import { soundName, sfxCopy, soundCategories } from "../src/data/sfx-copy.mjs";
import { uiKitCopy, uiKitItemName } from "../src/data/ui-kit-copy.mjs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { effects } from "pixelfx/fx/index";
import { audioCollections, templateCatalog, feelCatalog } from "../src/data/assets-catalog.mjs";
import { gameViews, viewSizes } from "../src/lib/assets/game-views.mjs";
import { SITE_URL } from "../src/lib/site-origin.mjs";
import { dungeonProducts } from "./lib/asset-products.mjs";
import { editorPath, effectFacts, landingPath } from "./lib/effect-pages.mjs";
import { templateFile } from "./lib/r2-catalog.mjs";
import { guidePaths, loadGuides } from "./lib/r3-guides.mjs";
import { loadSiteTranslation, readDictionary } from "./lib/site-copy.mjs";
import { readSfxLibrary } from "./lib/sfx-library.mjs";
import { readUiKitLibrary } from "./lib/ui-kit-page.mjs";

const out = process.env.PIXJUICE_OUTDIR || "dist";
const urls = new Set();
function url(path) {
  const target = new URL(path, SITE_URL);
  if (target.origin !== SITE_URL) throw new Error(`MCP catalog URL must be on ${SITE_URL}: ${path}`);
  urls.add(target.pathname);
  return target.href;
}
const json = async path => JSON.parse(await readFile(path, "utf8"));
const manifest = await json("public/free-assets/manifest.json");
const { isPublicListing } = await readDictionary("src/lib/assets/manifest.ts");
const { TOOL_GROUPS } = await readDictionary("src/lib/site-header.ts");
const lookup = await loadSiteTranslation(["en", "zh"]);
const t = key => lookup("en", key).replace(/<[^>]*>/g, "");
const zh = key => lookup("zh", key).replace(/<[^>]*>/g, "");
const cc0 = "CC0-1.0";
const audioLicense = url("/audio-scenes/licenses/CC0-1.0-legalcode.txt");
const products = new Map(dungeonProducts(manifest.assets, isPublicListing).map(prop => [prop.id, prop]));
const assetUrl = value => value ? url(`${manifest.base}${value}`) : undefined;

const props = manifest.assets.filter(asset => isPublicListing(asset) && /^CC0\b/.test(asset.license.id)).map(asset => {
  const canonical = asset.id === "chest-wood-realistic-wood-intact" ? products.get(asset.product_id) : products.get(asset.id);
  const id = canonical?.id ?? asset.id;
  const icon = canonical?.icon ?? asset.icon;
  const sprites = canonical?.sprites ?? asset.sprites;
  const viewsBySize = Object.fromEntries(viewSizes.filter(size => size === 64 || size === 128).map(size => [
    size, Object.fromEntries(gameViews.flatMap(({ id: view }) => {
      const file = asset.game_views?.presets[view]?.[size];
      return file ? [[view, assetUrl(file)]] : [];
    })),
  ]));
  return {
    id, title: asset.name.en, zh: asset.name.zh, category: asset.category, style: asset.style_tier,
    tags: [...asset.tags, asset.palette, ...(icon ? ["inventory", "backpack", "icon", "背包"] : [])],
    license: cc0, licenseUrl: assetUrl(asset.license.file),
    pageUrl: url(`/free-assets/${id}/`), previewUrl: assetUrl(asset.thumb),
    downloads: { "2d": assetUrl(sprites?.pixel ?? sprites?.idle), "3d": assetUrl(asset.glb?.lod0), icon: assetUrl(icon) },
    views: viewsBySize[64], viewsBySize, bundleUrl: canonical ? url(`/free-assets/downloads/${id}.zip`) : undefined,
  };
});

const library = await readSfxLibrary();
const sounds = library.items.filter(item => item.license === cc0).map(item => ({
  id: item.id, title: item.id.replaceAll("-", " "), category: item.cat, style: item.style, tags: item.tags,
  aliases: Object.keys(sfxCopy).flatMap(lang => [
    soundName(lang, item.theme), sfxCopy[lang].categories[soundCategories.indexOf(item.cat)],
  ]),
  license: cc0, licenseUrl: audioLicense, pageUrl: url(`/free-assets/sounds/${item.cat}/`),
  previewUrl: url(item.files.ogg.url), downloads: { sfx: url(item.files.wav.url) },
  durationSeconds: item.dur, loop: item.loop, loopPoints: item.loopPoints, related: item.pairs_with,
}));
const { items: sceneClips } = await json("public/audio-scenes/catalog.json");
const sceneSounds = sceneClips.filter(item => item.commercial_use && item.license_id === cc0).map(item => ({
  id: item.id, title: item.name_en, zh: item.name_zh, category: item.filter_id,
  tags: [...item.event_tags, ...item.official_pack_tags], license: cc0, licenseUrl: url(item.pack_license_path),
  pageUrl: url("/audio-scenes/"), previewUrl: url(item.download_path), downloads: { sfx: url(item.download_path) },
  durationSeconds: item.duration_sec, loop: item.loop_official_label, author: item.author,
}));
const soundPacks = audioCollections.map(([id, key]) => ({
  id: `${id}-sounds`, title: t(key), zh: zh(key), category: id, tags: ["sfx", "sound", "pack"],
  license: cc0, licenseUrl: audioLicense, pageUrl: url("/free-assets/sounds/"),
  previewUrl: sceneSounds.find(item => item.category === id)?.previewUrl,
  downloads: { sfx: url(`/free-assets/downloads/${id}-sounds.zip`) },
}));

const uiKit = await readUiKitLibrary();
const uiKitAssets = uiKit.items.map(item => ({
  id: item.id,
  title: uiKitItemName("en", item.id),
  zh: uiKitItemName("zh", item.id),
  category: `ui-${item.category}`,
  style: "dark-fantasy-pixel",
  tags: [...item.tags, "ui-kit", "pixel-ui", item.category],
  aliases: Object.keys(uiKitCopy).flatMap(lang => [
    uiKitItemName(lang, item.id),
    uiKitCopy[lang].categories[item.category].replace(/\s*\(\d+\)$/, ""),
    uiKitCopy[lang].navLabel,
  ]),
  license: cc0,
  licenseUrl: url(uiKit.licenseUrl),
  pageUrl: url("/free-assets/ui-kit/"),
  previewUrl: url(item.file),
  downloads: {
    "2d": url(item.file),
    ...(item.category === "badges" || item.category === "slots" ? { icon: url(item.file) } : {}),
  },
  bundleUrl: url(uiKit.bundle),
  dimensions: { width: item.width, height: item.height },
  nineSlice: item.margin,
  sliceable: item.sliceable,
}));

const vfxZh = await json("src/lib/locales/fx-zh.json");
const vfx = Object.entries(effects).map(([id, mod]) => {
  const f = effectFacts({ id, mod, meta: mod.meta });
  return {
    id, title: f.name, zh: vfxZh[id]?.n, description: f.desc, tags: [f.cat, ...f.tags], kind: "effect",
    pageUrl: url(landingPath(id)), editorUrl: url(editorPath(id)), previewUrl: url(`/previews/fx/${f.slug}.png`),
    license: "MIT", licenseUrl: url("/licenses/pixelfx-LICENSE.txt"), recolorable: f.recolorable,
    parameters: { frameSize: [f.w, f.h], frames: f.n, fps: f.fps, loop: f.loop, grid: f.grid, pivot: f.pivot, palette: f.palette },
  };
});

const { TEMPLATES, PALETTES, defaults, writeSettings } = await readDictionary("src/vfx-gen/settings.ts");
for (const id of Object.keys(TEMPLATES)) {
  const settings = defaults(id);
  vfx.push({
    id, title: id.replaceAll("-", " "), tags: [TEMPLATES[id].palette, "particles", "procedural"], kind: "generator",
    pageUrl: url(`/vfx-generator/?${writeSettings(settings)}`), parameters: settings,
  });
}
for (const [id, colors] of Object.entries(PALETTES)) {
  const settings = { ...defaults(), colors };
  vfx.push({
    id, title: `${id} palette`, tags: ["palette", "recolor", "particles"], kind: "palette",
    pageUrl: url(`/vfx-generator/?${writeSettings(settings)}`), parameters: { colors },
  });
}

const guides = await loadGuides("en");
const guidesZh = await loadGuides("zh");
const pages = [
  ...templateCatalog.map(([id, name, description]) => ({
    id, title: t(name), zh: zh(name), description: t(description), type: "template", license: cc0,
    pageUrl: url(`/templates/${id}/`), downloadUrl: url(templateFile(id, "en")),
  })),
  ...guidePaths.map(path => ({
    id: path.slice(0, -1), title: guides.get(path).title, zh: guidesZh.get(path).title,
    description: guides.get(path).description, type: "guide", pageUrl: url(`/${path}`),
  })),
  ...TOOL_GROUPS.flatMap(group => group.tools.map(([path, name, description, id]) => ({
    id, title: t(name), zh: zh(name), description: t(description), type: "tool", pageUrl: url(path),
  }))),
  ...feelCatalog.map(([path, name, description]) => ({
    id: path.startsWith("#") ? "hit-sandbox" : path.split("/").filter(Boolean).at(-1),
    title: t(name), zh: zh(name), description: t(description), type: "tool",
    pageUrl: url(path.startsWith("#") ? `/game-feel/${path}` : path),
  })),
];

const { PRESETS, SANDBOX_SLIDERS, FLASH_COLORS } = await readDictionary("src/feel/sandbox-params.ts");
const { FRAME, SHAKE_FLOOR, SQUASH_STIFFNESS, SQUASH_DAMPING } = await readDictionary("src/feel/sandbox-sim.ts");
const { dashPresets } = await readDictionary("src/feel/motion/model.ts");
const feel = {
  presets: PRESETS, sliders: SANDBOX_SLIDERS, flashColors: Object.fromEntries(FLASH_COLORS.map(color => [color.id, color.hex])),
  referenceFps: 1 / FRAME, shakeFloor: SHAKE_FLOOR, squashSpring: { stiffness: SQUASH_STIFFNESS, damping: SQUASH_DAMPING },
  // The synth hit recipe applies freq * (0.98 + Math.random() * 0.04).
  pitchJitterRatio: [0.98, 1.02], pageUrl: url("/game-feel/#hit-sandbox"),
  trail: { pageUrl: url("/dash-ghost/"), intervalMs: dashPresets.default.interval, maxGhosts: dashPresets.default.ghosts, fadeMs: dashPresets.default.ghostFade },
};

for (const path of urls) {
  const file = join(out, path, path.endsWith("/") ? "index.html" : "");
  if (!(await stat(file).catch(() => null))?.isFile()) throw new Error(`Missing MCP catalog target: ${path}`);
}
const indexes = { assets: [...props, ...sounds, ...sceneSounds, ...soundPacks, ...uiKitAssets], vfx, feel, pages };
await mkdir(join(out, "api"), { recursive: true });
for (const [name, data] of Object.entries(indexes)) {
  await writeFile(join(out, "api", `mcp-${name}.json`), JSON.stringify(data) + "\n");
}
console.log(`MCP indexes: ${indexes.assets.length} CC0 records, ${vfx.length} VFX recipes, ${Object.keys(PRESETS).length} hit presets, ${pages.length} pages; ${urls.size} verified targets.`);
