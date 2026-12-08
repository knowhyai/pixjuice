import { checkGuideCards, checkGuideLists, checkLocalizedGuides } from "./lib/check-guide-cards.mjs";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { checkAssetPages } from "./lib/check-asset-pages.mjs";
import { assetGuidePaths } from "./lib/asset-guides.mjs";
import { guidePaths, tutorialPaths } from "./lib/r3-guides.mjs";
import { SITE_URL as site } from "../src/lib/site-origin.mjs";

const dist = "dist";
const formerBrand = /knowhy\.net|knowhy|pixjuice\.pages\.dev/i;
const sitemap = await readFile(join(dist, "sitemap.xml"), "utf8");
const sitemapUrls = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url));
assert.ok(sitemapUrls.size > 500, "sitemap contains the localized pages and per-effect detail pages");
assert.ok([...sitemapUrls].every((url) => url.startsWith(site + "/") && url.endsWith("/")));
assert.equal(await readFile(join(dist, "ads.txt"), "utf8"),
  "google.com, pub-6985995128507886, DIRECT, f08c47fec0942fa0\n");
const robots = await readFile(join(dist, "robots.txt"), "utf8");
assert.ok(robots.startsWith("User-agent: *\nAllow: /\n\n"));
assert.ok(robots.endsWith(`\nSitemap: ${site}/sitemap.xml\n`));
const llms = await readFile(join(dist, "llms.txt"), "utf8");
assert.ok(llms.startsWith("# PixelArtVFX "));
assert.ok(llms.includes(`[Home](${site}/)`));

const pageCount = { html: 0, documents: 0, effects: 0 };
const content = (html, field) => {
  const meta = [...html.matchAll(new RegExp(`<meta (?:property|name)="${field}" content="([^"]*)">`, "g"))];
  assert.equal(meta.length, 1, field);
  return meta[0][1];
};
const noindex = /<meta\b(?=[^>]*\bname="robots")(?=[^>]*\bcontent="[^"]*\bnoindex\b)[^>]*>/i;
const languagePrefixes = ["", "zh/", "ja/", "ko/", "es/"];
const r2 = [...guidePaths, "vfx-generator/", "free-assets/", "tools/", "damage-numbers/", "dash-ghost/", "templates/upgrade-draft/"];
for (const locale of languagePrefixes) {
  await checkAssetPages(dist, locale.slice(0, -1) || "en", sitemapUrls, llms);
  await checkLocalizedGuides(dist, locale.slice(0, -1) || "en");
  for (const path of r2) {
    const url = site + "/" + locale + path;
    assert.ok(sitemapUrls.has(url), `sitemap: ${url}`);
    assert.ok(llms.includes(`](${url})`), `llms.txt: ${url}`);
  }
}
for (const locale of languagePrefixes) {
  const page = await readFile(join(dist, locale, "vfx-generator/index.html"), "utf8");
  const schema = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(schema.find(x => x["@type"] === "FAQPage").mainEntity.length, 4);
  assert.equal(schema.find(x => x["@type"] === "BreadcrumbList").itemListElement.at(-1).item,
    site + "/" + locale + "vfx-generator/");
  const guide = page.match(/data-vfx-generator-guide>([\s\S]*?)<section class="tpl-faq"/)?.[1];
  assert.ok(guide, `Guide exists: ${locale || "en"}`);
  const words = [...new Intl.Segmenter(locale.slice(0, -1) || "en", { granularity: "word" })
    .segment(guide.replace(/<[^>]+>/g, " "))].filter(word => word.isWordLike);
  assert.ok(words.length > 400, `Guide has over 400 words: ${locale || "en"} (${words.length})`);
  if (!locale) {
    const title = page.match(/<title>([^<]+)<\/title>/)[1].replaceAll("&amp;", "&");
    assert.ok(title.length >= 50 && title.length <= 58);
    const description = content(page, "description");
    assert.ok(description.length >= 135 && description.length <= 155);
  }
  const href = `href="/${locale}vfx-generator/"`;
  for (const [path, linkClass] of [
    ["index.html", "home-tile"],
    ["tools/index.html", "catalog-card"],
    ["effects/index.html", "btn effects-generator-link"],
  ]) {
    const entry = await readFile(join(dist, locale, path), "utf8");
    assert.ok(entry.includes(`class="${linkClass}" ${href}`), `Generator entry: ${locale}${path}`);
    if (path === "tools/index.html") {
      assert.equal([...entry.matchAll(/<a class="catalog-card" /g)].length, 9);
      assert.ok(entry.includes(`class="catalog-card" href="/${locale}tree-generator/"`));
    }
  }
  for (const region of ["header", "footer"]) {
    const fragment = page.match(new RegExp(`<${region}\\b[\\s\\S]*?</${region}>`))?.[0];
    assert.ok(fragment?.includes(href), `Generator link in ${region}: ${locale}`);
  }
}
const oldAssets = /\/(?:en\/|zh\/|ja\/|ko\/|es\/)?assets\/?$/;
// The pixel tools keep their own five-question FAQ, and its JSON-LD says the same thing. The
// generic template FAQ used to land in a second block under it (and on the editor and credits).
const templateFaq = JSON.parse(await readFile("src/templates/seo.json", "utf8"));
const readPage = async (locale, path) => readFile(join(dist, locale, path, "index.html"), "utf8");
for (const tool of ["image-to-pixel-art/", "sprite-sheet/", "pixel-art-upscaler/", "normal-map/"]) {
  for (const locale of languagePrefixes) {
    const html = await readPage(locale, tool);
    const file = `${locale}${tool}`;
    assert.doesNotMatch(html, /<section class="tpl-faq"/, `${file}: the page's own FAQ is the only FAQ section`);
    const questions = [...html.matchAll(/<details class="faq">\s*<summary[^>]*>([^<]*)<\/summary>/g)].map(([, question]) => question);
    assert.equal(questions.length, 5, `${file}: five tool questions`);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const faqPages = schema.filter(node => node["@type"] === "FAQPage");
    assert.equal(faqPages.length, 1, `${file}: one FAQPage`);
    assert.deepEqual(faqPages[0].mainEntity.map(node => node.name), questions, `${file}: JSON-LD mirrors the visible FAQ`);
    assert.equal(new Set(faqPages[0].mainEntity.map(node => node.acceptedAnswer.text)).size, 5, `${file}: five answers`);
    assert.ok(!html.includes(templateFaq[locale.slice(0, -1) || "en"].q1), `${file}: no template FAQ`);
  }
}
for (const tool of ["editor/", "credits/"]) {
  for (const locale of languagePrefixes) {
    const html = await readPage(locale, tool);
    assert.ok(!html.includes(templateFaq[locale.slice(0, -1) || "en"].q1) && !html.includes('"@type":"FAQPage"'),
      `${locale}${tool}: no template FAQ`);
  }
}
assert.ok([...sitemapUrls].every(url => !oldAssets.test(new URL(url).pathname)), "No legacy assets page in sitemap");
assert.ok([...llms.matchAll(/\]\((https?:[^)]+)\)/g)].every(([, url]) =>
  !oldAssets.test(new URL(url).pathname)), "No legacy assets page in llms.txt");
const redirects = (await readFile(join(dist, "_redirects"), "utf8")).split("\n");
const trust = ["about/", "contact/", "privacy/", "terms/"];

async function checkDirectory(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) {
      await checkDirectory(file);
      continue;
    }
    const bytes = await readFile(file);
    assert.ok(bytes.length < 15_000_000, file + " must be smaller than 15 MB");
    // The install command contains the GitHub repository ID, which is also required on the localized pages.
    assert.doesNotMatch(bytes.toString("latin1").replaceAll("knowhyai/pixjuice", ""), formerBrand, file);
    if (!/\.(html|xml|txt|json)$/i.test(file) && !entry.name.startsWith("manifest")) continue;
    const html = bytes.toString("utf8");
    assert.doesNotMatch(html, /\bPIXJUICE\s*\//, file);
    pageCount.documents++;
    if (!file.endsWith(".html")) continue;
    pageCount.html++;
    assert.equal([...html.matchAll(/<h1\b/gi)].length, 1, file);
    if (dir === join(dist, "downloads")) {
      assert.match(html, noindex, file);
      assert.doesNotMatch(html, /<script\b[^>]*src=|<link[^>]*rel="stylesheet"/i, file);
      continue;
    }
    assert.equal([...html.matchAll(/<script src="\/adsense\.js"><\/script>/g)].length, 1, file);
    assert.doesNotMatch(html, /<script\b[^>]+src="[^"]+adsbygoogle\.js/i, file);
    if (entry.name === "404.html") {
      assert.match(html, noindex);
      assert.equal([...html.matchAll(/<footer\b/g)].length, 1, `${file}: exactly one footer`);
      continue;
    }

    const path = relative(dist, file).split(sep).join("/").replace(/index\.html$/, "");
    const url = site + "/" + path;
    assert.equal([...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map((m) => m[1]).join(), url, file);
    assert.equal(content(html, "og:site_name"), "PixelArtVFX", file);
    assert.equal(content(html, "og:url"), url, file);
    assert.ok(content(html, "og:image").startsWith(site + "/"), file);
    assert.ok(content(html, "twitter:image").startsWith(site + "/"), file);

    if (!path.startsWith("guides/")) {
      assert.equal(content(html, "twitter:url"), url, file);
      assert.ok(html.includes('data-site-footer="true"'), file);
      // one site footer per page: the brand block inside it, with the pixelfx credit line last
      assert.equal([...html.matchAll(/<footer\b/g)].length, 1, `${file}: exactly one footer`);
      assert.equal([...html.matchAll(/<\/footer>/g)].length, 1, `${file}: exactly one footer`);
      assert.match(html, /<footer\b[^>]*>\s+<div class="brand-footer" data-site-footer="true">[\s\S]*?<p class="foot-credit">[^<]+<\/p>\s+<\/div>\s+<\/footer>/, file);
      assert.doesNotMatch(html, /class="foot-in"|data-i18n-html="foot\./, `${file}: no legacy footer row`);
      // every guide list on the page reads as plain, complete sentences
      checkGuideLists(html, file);
      for (const [, href] of [...html.matchAll(/<link rel="alternate" hreflang="[^"]+" href="([^"]+)">/g)]) {
        assert.ok(href.startsWith(site + "/") && href.endsWith("/"), file);
      }
    }
    if (languagePrefixes.some(locale => ["free-assets/", "tools/", "game-feel/", "templates/", ...guidePaths].some(slug => path === locale + slug))) {
      for (const [, asset] of html.matchAll(/(?:src|href)="(\/(?:previews|downloads)\/[^"]+)"/g)) {
        await readFile(join(dist, asset));
      }
    }
    if (noindex.test(html)) assert.ok(!sitemapUrls.has(url), file);
    if (languagePrefixes.some((locale) => [...trust, "free-assets/", ...assetGuidePaths].some((slug) => path === locale + slug))) {
      assert.doesNotMatch(html, noindex, file);
      assert.ok(sitemapUrls.has(url), file);
    }
    assert.doesNotMatch(html, /href="\/(?:zh\/|ja\/|ko\/|es\/)?assets\/?(?:[?#][^"]*)?"/, file);
    if (/^(?:zh\/)?effects\/[^/]+\/$/.test(path)) {
      const effectTitle = html.match(/<title>(.*?)<\/title>/)?.[1] ?? "";
      assert.ok(textLength(effectTitle) >= 48 && textLength(effectTitle) <= 59, `${file}: ${effectTitle}`);
      const engines = html.match(/<div class="fxp-engines">([\s\S]+?)<details class="fxp-license/)?.[1];
      assert.ok(engines, file);
      checkGuideCards(engines, path.startsWith("zh/") ? "zh" : "en", file);
      pageCount.effects++;
    }
    for (const match of html.matchAll(/<footer\b[\s\S]*?<\/footer>/g)) {
      assert.doesNotMatch(match[0], /<a\b[^>]*href="(?:https?:)?\/\//, file);
    }
  }
}
for (const locale of languagePrefixes) {
  for (const path of ["", "effects/", "game-feel/"]) {
    const file = join(dist, locale, path, "index.html");
    const html = await readFile(file, "utf8");
    const guides = path === ""
      ? html.match(/<article class="home-guide"[\s\S]*?<\/article>/)?.[0]
      : html.match(/<nav class="vfx-guide-links"[\s\S]*?<\/nav>/)?.[0];
    const footer = html.match(/<div class="brand-footer"[\s\S]*?<\/div>/)?.[0];
    for (const guide of guidePaths) {
      const href = `href="/${locale}${guide}"`;
      assert.ok(guides?.includes(href) && footer?.includes(href), `${file}: missing ${href}`);
    }
  }
  const legacy = `/${locale}assets`;
  const canonical = `/${locale}free-assets/`;
  for (const suffix of ["", "/"]) assert.ok(redirects.includes(`${legacy}${suffix} ${canonical} 301`), legacy);
  for (const path of [...tutorialPaths, ...guidePaths]) {
    const file = join(dist, locale, path, "index.html");
    const html = await readFile(file, "utf8");
    const article = html.match(/<article class="vfx-tutorial" data-r3-tutorial[^>]*>([\s\S]*?)<\/article>/)?.[1];
    const faq = html.match(/data-r3-faq>([\s\S]*?)<\/section>/)?.[1];
    assert.ok(article && faq, file);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const mainEntity = schema.find(node => node["@type"] === "FAQPage")?.mainEntity;
    const faqCount = [...faq.matchAll(/<details\b[^>]*>/g)].length;
    assert.ok(faqCount >= 4 && faqCount <= 5, file);
    assert.equal(mainEntity?.length, faqCount, file);
    if (guidePaths.includes(path)) {
      assert.equal(schema.find(node => node["@type"] === "BreadcrumbList")?.itemListElement.length, 3, file);
      assert.ok(sitemapUrls.has(site + "/" + locale + path), file);
      assert.doesNotMatch(html, noindex, file);
    }
    if (locale === "") {
      const visible = article.replace(/<pre>[\s\S]*?<\/pre>/g, "").replace(/<[^>]+>/g, " ");
      const count = visible.trim().split(/\s+/).length;
      assert.ok(count >= (guidePaths.includes(path) ? 500 : 350), `${file}: ${count} words`);
    }
  }
}
const textLength = (value) => [...value.replace(/&(?:amp|quot|lt|gt|#\d+);/g, " ")].length;
await checkDirectory(dist);
assert.equal(pageCount.effects, 488, "244 effect titles per landing locale");
for (const url of sitemapUrls) {
  await readFile(join(dist, new URL(url).pathname, "index.html"));
}

const home = await readFile(join(dist, "index.html"), "utf8");
const credits = await readFile(join(dist, "credits/index.html"), "utf8");
const creditsDescription = content(credits, "description");
assert.ok(textLength(creditsDescription) >= 130 && textLength(creditsDescription) <= 155, creditsDescription);
const title = home.match(/<title>(.*?)<\/title>/)?.[1] ?? "";
const description = content(home, "description");
assert.match(title, /^Pixel Art VFX\b/);
assert.ok(textLength(title) >= 50 && textLength(title) <= 58, title);
assert.ok(textLength(description) >= 135 && textLength(description) <= 155, description);
for (const part of ["recolor", "sprite sheets", "godot", "unity", "phaser", "game feel labs"]) {
  assert.ok(description.toLowerCase().includes(part), part);
}

console.log(`Site checks passed: ${pageCount.html} HTML pages, ${pageCount.documents} public documents, ${sitemapUrls.size} sitemap URLs, 0 former-brand matches.`);
