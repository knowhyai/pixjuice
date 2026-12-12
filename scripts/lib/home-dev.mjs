import { treeCopy } from "../../src/tree-gen/copy.mjs";
import { renderTreePage } from "./tree-page.mjs";
import { serveTreeTextures } from "./tree-textures.mjs";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { extname, join } from "node:path";
import { tmpdir } from "node:os";
import { effects } from "pixelfx/fx/index";
import { buildAssetDownloads, dungeonProducts } from "./asset-products.mjs";
import { prepareHomeMedia } from "./home-media.mjs";
import { renderHome } from "./home-page.mjs";
import { buildSfxDownloads, readSfxLibrary, renderSfxPage, sfxCategoryGuide, sfxPath, sfxRealisticGuide } from "./sfx-library.mjs";
import { loadAssetGuides, renderAssetGuide } from "./asset-guides.mjs";
import { renderCatalog } from "./r2-catalog.mjs";
import { soundCategories } from "../../src/data/sfx-copy.mjs";
import { escapeHtml, loadSiteTranslation, prefixLocalizedHrefs, readDictionary } from "./site-copy.mjs";

export async function configureHomeDev(server) {
  const json = async filename => JSON.parse(await readFile(filename, "utf8"));
  const { isPublicListing } = await readDictionary("src/lib/assets/manifest.ts");
  const { renderSiteHeader, SITE_LOCALES, TOOL_GROUPS } = await readDictionary("src/lib/site-header.ts");
  const { renderSiteFooter } = await readDictionary("src/lib/site-footer.ts");
  const languages = SITE_LOCALES.map(({ code }) => code);
  const [{ assets }, audio, seo, translate, sfx] = await Promise.all([
    json("public/free-assets/manifest.json"), json("public/audio-scenes/catalog.json"),
    json("src/templates/seo.json"), loadSiteTranslation(languages), readSfxLibrary(),
  ]);
  const temp = await mkdtemp(join(tmpdir(), "pixjuice-home-dev-"));
  const products = dungeonProducts(assets, isPublicListing);
  const downloads = await buildAssetDownloads(temp, products, audio);
  const sfxPacks = await buildSfxDownloads(temp, sfx);
  const assetGuides = new Map(await Promise.all(languages.map(async lang => [lang, await loadAssetGuides(lang)])));
  await prepareHomeMedia(temp, downloads, effects);
  const pages = new Map();
  for (const lang of languages) {
    const { default: copy } = await import(`../../src/data/home/${lang}.mjs`);
    const content = renderHome({
      lang, copy, esc: escapeHtml, translate, products, downloads, sfx,
      tools: TOOL_GROUPS, faqHeading: seo[lang].faq,
    });
    pages.set(lang, { copy, content: prefixLocalizedHrefs(content, lang) });
  }
  const htmlFor = (html, lang, path, title, description) => {
    const t = key => translate(lang, key);
    return html.replace('<html lang="en">', `<html lang="${lang}">`)
      .replace(/<title>.*?<\/title>/, () => `<title>${escapeHtml(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${escapeHtml(description)}">`)
      .replace('<header class="head"></header>', () => `<header class="head">${renderSiteHeader(lang, path, t, SITE_LOCALES)}</header>`)
      .replace("</footer>", () => renderSiteFooter(lang, t) + "</footer>");
  };
  const send = async (res, url, document) => {
    const output = await server.transformIndexHtml(url, document);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(output);
  };
  server.httpServer?.once("close", () => void rm(temp, { recursive: true, force: true }));
  server.middlewares.use(serveTreeTextures);
  server.middlewares.use(async (req, res, next) => {
    const pathname = new URL(req.url, "http://vite.local").pathname;
    try {
      const home = /^\/(?:(zh|ja|ko|es)\/)?(?:index\.html)?$/.exec(pathname);
      const assetsRoute = /^\/(?:(zh|ja|ko|es)\/)?free-assets\/(props\/|sounds\/(?:([\w-]+)\/)?)?(?:index\.html)?$/.exec(pathname);
      const tree = /^\/(?:(zh|ja|ko|es)\/)?tree-generator\/(?:index\.html)?$/.exec(pathname);
      if (tree) {
        const lang = tree[1] || "en";
        const { title, intro } = treeCopy[lang];
        const input = await readFile("tree-generator/index.html", "utf8");
        const document = input.replace("data-tree-page></main>", () =>
          `data-tree-page>${renderTreePage(lang, key => translate(lang, key), seo[lang].faq)}</main>`);
        await send(res, req.url, htmlFor(document, lang, "/tree-generator/", title + " — PixelArtVFX", intro));
      } else if (home) {
        const lang = home[1] || "en";
        const { content, copy } = pages.get(lang);
        const input = await readFile("index.html", "utf8");
        const document = input.replace('<main class="home-page" data-home-content></main>', () => `<main class="home-page">${content}</main>`);
        await send(res, req.url, htmlFor(document, lang, "/", copy.title, copy.description));
      } else if (assetsRoute) {
        const [, language, channel, category] = assetsRoute;
        const lang = language || "en";
        const t = key => translate(lang, key);
        if (category && category !== "realistic" && !soundCategories.includes(category)) return next();
        if (channel === "props/") {
          const path = "free-assets/props/";
          const guide = assetGuides.get(lang).get(path);
          const original = await readFile(join(path, "index.html"), "utf8");
          const content = renderCatalog("props", { lang, lookup: translate, esc: escapeHtml, products, downloads });
          const document = renderAssetGuide(original, guide, path, t, escapeHtml, lang)
            .replace('data-catalog="props"></div>', () => `data-catalog="props">${content}</div>`);
          await send(res, req.url, htmlFor(prefixLocalizedHrefs(document, lang), lang, "/" + path, guide.title, guide.description));
        } else if (channel) {
          const root = assetGuides.get(lang).get(sfxPath);
          const realisticOnly = category === "realistic";
          const guide = realisticOnly ? sfxRealisticGuide(lang, root) : category ? sfxCategoryGuide(lang, category, root) : root;
          const original = await readFile(join(sfxPath, "index.html"), "utf8");
          const content = renderSfxPage(original, { lang, guide, library: sfx, packs: sfxPacks, category: realisticOnly ? undefined : category, realisticOnly, t });
          await send(res, req.url, htmlFor(prefixLocalizedHrefs(content, lang), lang, "/" + sfxPath + (category ? category + "/" : ""), guide.title, guide.description));
        } else {
          const original = await readFile("free-assets/index.html", "utf8");
          const content = renderCatalog("assets", { lang, lookup: translate, esc: escapeHtml, products, downloads, sfxPacks });
          const title = t("r2.assetsH");
          const description = t("r2.assetsD");
          const document = original.replace('data-catalog="assets"></div>', () => `data-catalog="assets">${content}</div>`)
            .replace(/(<(?:h1|p)[^>]+data-i18n="(r2\.assets[HD])"[^>]*>)[^<]+/g, (_, open, key) => open + escapeHtml(t(key)));
          await send(res, req.url, htmlFor(prefixLocalizedHrefs(document, lang), lang, "/free-assets/", title, description));
        }
      } else if (/^\/(?:previews\/home|free-assets\/downloads|sfx-library\/packs)\/[\w.-]+\.(?:webp|png|zip)$/.test(pathname)) {
        const bytes = await readFile(join(temp, pathname));
        const ext = extname(pathname).slice(1);
        res.setHeader("Content-Type", ext === "zip" ? "application/zip" : `image/${ext}`);
        res.end(bytes);
      } else next();
    } catch (error) {
      next(error.code === "ENOENT" ? undefined : error);
    }
  });
}
