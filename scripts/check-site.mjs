import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { SITE_URL as site } from "../src/lib/site-origin.mjs";

const dist = "dist";
const formerBrand = /knowhy\.net|knowhy|pixjuice\.pages\.dev/i;
const sitemap = await readFile(join(dist, "sitemap.xml"), "utf8");
const sitemapUrls = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url));
assert.ok(sitemapUrls.size > 500, "sitemap contains the localized pages and per-effect detail pages");
assert.ok([...sitemapUrls].every((url) => url.startsWith(site + "/") && url.endsWith("/")));
assert.equal(await readFile(join(dist, "ads.txt"), "utf8"),
  "google.com, pub-6985995128507886, DIRECT, f08c47fec0942fa0\n");
assert.equal(await readFile(join(dist, "robots.txt"), "utf8"),
  `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
const llms = await readFile(join(dist, "llms.txt"), "utf8");
assert.ok(llms.startsWith("# PixelArtVFX "));
assert.ok(llms.includes(`[Home](${site}/)`));

const pageCount = { html: 0, documents: 0 };
const content = (html, field) => {
  const meta = [...html.matchAll(new RegExp(`<meta (?:property|name)="${field}" content="([^"]*)">`, "g"))];
  assert.equal(meta.length, 1, field);
  return meta[0][1];
};
const noindex = /<meta name="robots" content="[^"]*noindex/;
const languagePrefixes = ["", "zh/", "ja/", "ko/", "es/"];
const r2 = ["assets/", "tools/", "damage-numbers/", "dash-ghost/", "templates/upgrade-draft/"];
for (const locale of languagePrefixes) {
  for (const path of r2) {
    const url = site + "/" + locale + path;
    assert.ok(sitemapUrls.has(url), `sitemap: ${url}`);
    assert.ok(llms.includes(`](${url})`), `llms.txt: ${url}`);
  }
}
const trust = ["about/", "contact/", "privacy/", "terms/"];

async function checkDirectory(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) {
      await checkDirectory(file);
      continue;
    }
    const bytes = await readFile(file);
    assert.doesNotMatch(bytes.toString("latin1"), formerBrand, file);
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
      for (const [, href] of [...html.matchAll(/<link rel="alternate" hreflang="[^"]+" href="([^"]+)">/g)]) {
        assert.ok(href.startsWith(site + "/") && href.endsWith("/"), file);
      }
    }
    if (languagePrefixes.some(locale => ["assets/", "tools/", "game-feel/", "templates/"].some(slug => path === locale + slug))) {
      for (const [, asset] of html.matchAll(/(?:src|href)="(\/(?:previews|downloads)\/[^"]+)"/g)) {
        await readFile(join(dist, asset));
      }
    }
    if (noindex.test(html)) assert.ok(!sitemapUrls.has(url), file);
    if (languagePrefixes.some((locale) => trust.some((slug) => path === locale + slug))) {
      assert.doesNotMatch(html, noindex, file);
      assert.ok(sitemapUrls.has(url), file);
    }
    for (const match of html.matchAll(/<footer\b[\s\S]*?<\/footer>/g)) {
      assert.doesNotMatch(match[0], /<a\b[^>]*href="(?:https?:)?\/\//, file);
    }
  }
}
await checkDirectory(dist);
for (const url of sitemapUrls) {
  await readFile(join(dist, new URL(url).pathname, "index.html"));
}

const home = await readFile(join(dist, "index.html"), "utf8");
const textLength = (value) => [...value.replace(/&(?:amp|quot|lt|gt|#\d+);/g, " ")].length;
const title = home.match(/<title>(.*?)<\/title>/)?.[1] ?? "";
const description = content(home, "description");
assert.match(title, /^Pixel Art VFX\b/);
assert.ok(textLength(title) >= 50 && textLength(title) <= 58, title);
assert.ok(textLength(description) >= 135 && textLength(description) <= 155, description);
for (const part of ["recolor", "sprite sheets", "Godot", "Unity", "Phaser", "Game Feel sandbox"]) {
  assert.ok(description.includes(part), part);
}

console.log(`Site checks passed: ${pageCount.html} HTML pages, ${pageCount.documents} public documents, ${sitemapUrls.size} sitemap URLs, 0 former-brand matches.`);
