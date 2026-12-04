import { readFile, mkdtemp, rm } from "node:fs/promises";
import { extname, join } from "node:path";
import { tmpdir } from "node:os";
import { effects } from "pixelfx/fx/index";
import { buildAssetDownloads, dungeonProducts } from "./asset-products.mjs";
import { prepareHomeMedia } from "./home-media.mjs";
import { renderHome } from "./home-page.mjs";
import { escapeHtml, loadSiteTranslation, prefixLocalizedHrefs, readDictionary } from "./site-copy.mjs";

export async function configureHomeDev(server) {
  const json = async filename => JSON.parse(await readFile(filename, "utf8"));
  const { isPublicListing } = await readDictionary("src/lib/assets/manifest.ts");
  const { renderSiteHeader, SITE_LOCALES, TOOL_GROUPS } = await readDictionary("src/lib/site-header.ts");
  const { renderSiteFooter } = await readDictionary("src/lib/site-footer.ts");
  const languages = SITE_LOCALES.map(({ code }) => code);
  const [{ assets }, audio, seo, translate] = await Promise.all([
    json("public/free-assets/manifest.json"), json("public/audio-scenes/catalog.json"),
    json("src/templates/seo.json"), loadSiteTranslation(languages),
  ]);
  const temp = await mkdtemp(join(tmpdir(), "pixjuice-home-dev-"));
  const products = dungeonProducts(assets, isPublicListing);
  const downloads = await buildAssetDownloads(temp, products, audio);
  const sounds = await prepareHomeMedia(temp, downloads, audio, effects);
  const pages = new Map();
  for (const lang of languages) {
    const { default: copy } = await import(`../../src/data/home/${lang}.mjs`);
    const t = key => translate(lang, key);
    const content = renderHome({
      lang, copy, esc: escapeHtml, translate, products, downloads, sounds,
      tools: TOOL_GROUPS, faqHeading: seo[lang].faq,
    });
    pages.set(lang, {
      copy, content: prefixLocalizedHrefs(content, lang),
      header: renderSiteHeader(lang, "/", t, SITE_LOCALES), footer: renderSiteFooter(lang, t),
    });
  }
  server.httpServer?.once("close", () => void rm(temp, { recursive: true, force: true }));
  server.middlewares.use(async (req, res, next) => {
    const pathname = new URL(req.url, "http://vite.local").pathname;
    try {
      const home = /^\/(?:(zh|ja|ko|es)\/)?(?:index\.html)?$/.exec(pathname);
      if (home) {
        const lang = home[1] || "en";
        const { content, header, footer, copy } = pages.get(lang);
        const input = await readFile("index.html", "utf8");
        const document = input.replace('<html lang="en">', `<html lang="${lang}">`)
          .replace(/<title>.*?<\/title>/, () => `<title>${escapeHtml(copy.title)}</title>`)
          .replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${escapeHtml(copy.description)}">`)
          .replace("<header class=\"head\"></header>", () =>
          `<header class="head">${header}</header>`)
          .replace("<main class=\"home-page\" data-home-content></main>", () => `<main class="home-page">${content}</main>`)
          .replace("</footer>", () => footer + "</footer>");
        const output = await server.transformIndexHtml(req.url, document);
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(output);
      } else if (/^\/(?:previews\/home|free-assets\/downloads)\/[\w.-]+\.(?:webp|png|zip)$/.test(pathname)) {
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
