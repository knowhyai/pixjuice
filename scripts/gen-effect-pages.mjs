#!/usr/bin/env node
import { SITE_URL as SITE } from "../src/lib/site-origin.mjs";
// Stamps one static landing page per effect into dist/ after `vite build`:
//   dist/effects/<slug>/index.html       English   (244 pages)
//   dist/zh/effects/<slug>/index.html    简体中文    (244 pages)
// The Vite shell entry (src/pages/effect-page.shell.html) is built first so its hashed CSS/JS tags can be
// lifted into every page (the live preview is progressive enhancement); the shell itself is removed.
// All facts come from the effect modules (scripts/lib/effect-pages.mjs); wording from the site dictionaries.

import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { effects as mods } from "pixelfx/fx/index";
import { buildModel, renderPage, CATEGORY_IDS, effectSlug, effectFacts, chainedParts } from "./lib/effect-pages.mjs";
import { pngSize } from "./lib/png.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, process.env.PIXJUICE_OUTDIR || "dist");
const SHELL = join(DIST, "src/pages/effect-page.shell.html");
const PREVIEWS = join(ROOT, "public/previews/fx");

/** Import a TypeScript source (or a leaf module graph) as ESM, the way localize-pages.mjs does. */
async function importTs(path) {
  const source = await readFile(join(ROOT, path), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
}

const lookup = (dict, key) => key.split(".").reduce((node, k) => (node && typeof node === "object" ? node[k] : undefined), dict);
const dicts = {};
for (const lang of ["en", "zh"]) dicts[lang] = (await importTs(`src/lib/locales/${lang}.ts`)).default;
const fxZh = JSON.parse(await readFile(join(ROOT, "src/lib/locales/fx-zh.json"), "utf8"));
const { renderSiteFooter } = await importTs("src/lib/site-footer.ts");
const { renderSiteHeader, SITE_LOCALES } = await importTs("src/lib/site-header.ts");
const { r3Text } = await importTs("src/data/r3-ui.ts");
const translate = (lang) => (key, vars) => {
  let s = (key.startsWith("r3.") ? r3Text(lang, key.slice(3)) : undefined) ?? lookup(dicts[lang], key) ?? lookup(dicts.en, key) ?? key;
  if (typeof s !== "string") throw new Error(`gen-effect-pages: missing string ${lang}:${key}`);
  for (const [k, v] of Object.entries(vars ?? {})) s = s.replaceAll(`{${k}}`, String(v));
  return s;
};

// ---- the built shell: its asset tags are the page module's entry point (hashes resolved by Vite)
const shell = await readFile(SHELL, "utf8").catch(() => "");
const assetTags = [...shell.matchAll(/<(?:script type="module"[^>]*><\/script>|link rel="(?:stylesheet|modulepreload)"[^>]*>)/g)]
  .map(([tag]) => tag)
  .filter((tag) => !/effect-page\.shell/.test(tag));
if (assetTags.length < 2) throw new Error("gen-effect-pages: the built shell carries no stylesheet/module tags — run vite build first");
await rm(join(DIST, "src"), { recursive: true, force: true });

// ---- the catalog
const entries = Object.entries(mods).map(([id, mod]) => ({
  id, cat: id.split("/")[0], name: mod.meta.name, mod,
  meta: { fps: 30, bg: "dark", loop: false, duration: 1, tags: [], options: {}, ...mod.meta },
}));
const slugs = entries.map((e) => effectSlug(e.id));
const dupes = slugs.filter((s, i) => slugs.indexOf(s) !== i);
if (dupes.length) throw new Error(`gen-effect-pages: slugs must be unique for /effects/<slug>/ — duplicated: ${dupes.join(", ")}`);
const badCat = entries.filter((e) => !CATEGORY_IDS.has(e.cat));
if (badCat.length) throw new Error(`gen-effect-pages: effects outside the category list: ${badCat.map((e) => e.id).join(", ")}`);
const facts = entries.map(effectFacts);

// every page needs its preview card; fail loudly rather than ship a broken image
const imageSizes = new Map();
for (const slug of slugs) {
  const bytes = await readFile(join(PREVIEWS, `${slug}.png`)).catch(() => null);
  if (!bytes) throw new Error(`gen-effect-pages: missing public/previews/fx/${slug}.png — run scripts/render-fx-previews.mjs`);
  imageSizes.set(slug, pngSize(bytes));
}

const chained = new Map();
for (const e of entries.filter((x) => x.mod.act)) {
  const source = await readFile(join(ROOT, "node_modules/pixelfx/src/fx", `${e.id}.js`), "utf8");
  const parts = chainedParts(source, e.cat).filter((id) => mods[id]);
  if (parts.length) chained.set(e.id, parts);
}

let written = 0;
for (const lang of ["en", "zh"]) {
  const ctx = {
    t: translate(lang),
    site: SITE,
    facts,
    chained: [],
    imageSize: (slug) => imageSizes.get(slug),
    siteHeader: (l, path) => `<header class="head">${renderSiteHeader(l, path, translate(l), SITE_LOCALES)}</header>`,
    siteFooter: (l) => renderSiteFooter(l, translate(l)),
    fxName: (fx) => (lang === "zh" ? fxZh[fx.id]?.n ?? fx.name : fx.name),
    fxDesc: (fx) => (lang === "zh" ? fxZh[fx.id]?.d ?? fx.desc ?? "" : fx.desc ?? ""),
  };
  for (const entry of entries) {
    ctx.chained = chained.get(entry.id) ?? [];
    const html = renderPage(buildModel(entry, lang, ctx), assetTags.join("\n"));
    const dir = join(DIST, lang === "en" ? "" : lang, "effects", effectSlug(entry.id));
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "index.html"), html);
    written++;
  }
}
const previewCount = (await readdir(PREVIEWS)).filter((f) => f.endsWith(".png")).length;
console.log(`gen-effect-pages: ${written} landing pages (${entries.length} effects × en + zh), shell removed, ${previewCount} preview cards.`);
