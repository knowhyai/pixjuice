import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { assetGuidePaths } from "./asset-guides.mjs";
import { readSfxLibrary, realisticSfxPath, sfxPath, sfxCategoryPaths } from "./sfx-library.mjs";
import { SITE_URL } from "../../src/lib/site-origin.mjs";

const decode = html => html.replace(/&(amp|quot|lt|gt);/g, (_, key) => ({ amp: "&", quot: '"', lt: "<", gt: ">" })[key]);
const length = value => [...decode(value)].length;

export async function checkAssetPages(root, lang, sitemapUrls, llms) {
  const prefix = lang === "en" ? "" : `${lang}/`;
  const get = path => readFile(join(root, prefix, path, "index.html"), "utf8");
  const hub = await get("free-assets/");
  assert.deepEqual([...hub.matchAll(/data-filter="([^"]+)"/g)].map(match => match[1]), ["all", "props", "buildings", "sounds", "ui-kit", "icons"]);
  assert.deepEqual(new Set([...hub.matchAll(/data-asset-category="([^"]+)"/g)].map(match => match[1])),
    new Set(["props", "buildings", "sounds", "ui-kit", "icons"]));
  assert.equal([...hub.matchAll(/class="asset-cross-channel"/g)].length, 1);
  assert.doesNotMatch(hub, /<meta name="robots" content="[^"]*noindex/);
  const results = [];
  const headings = new Set();
  for (const path of assetGuidePaths) {
    const html = await get(path);
    const url = `${SITE_URL}/${prefix}${path}`;
    assert.ok(sitemapUrls.has(url), url);
    assert.ok(llms.includes(`](${url})`), url);
    assert.ok(html.includes(`rel="canonical" href="${url}"`), url);
    assert.doesNotMatch(html, /<meta name="robots" content="[^"]*noindex/, url);
    const h1 = [...html.matchAll(/<h1>([^<]+)<\/h1>/g)].map(match => match[1]);
    assert.equal(h1.length, 1, url);
    assert.ok(!headings.has(h1[0]), url);
    headings.add(h1[0]);
    const title = length(html.match(/<title>([^<]+)<\/title>/)[1]);
    const description = length(html.match(/<meta name="description" content="([^"]+)">/)[1]);
    assert.ok(title >= 50 && title <= 58, `${url} title: ${title}`);
    assert.ok(description >= 135 && description <= 155, `${url} description: ${description}`);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const faq = schema.find(node => node["@type"] === "FAQPage").mainEntity;
    assert.equal(faq.length, 4, url);
    for (const question of faq) assert.ok(html.includes(`<summary>${question.name}</summary>`), url);
    const breadcrumbs = schema.find(node => node["@type"] === "BreadcrumbList").itemListElement;
    assert.deepEqual(breadcrumbs.map(crumb => crumb.item),
      [`${SITE_URL}/${prefix}`, `${SITE_URL}/${prefix}free-assets/`, url], url);
    const prose = html.match(/data-asset-guide>([\s\S]*?)<\/article>/)[1].replace(/<[^>]+>/g, " ");
    const wordCount = [...new Intl.Segmenter(lang, { granularity: "word" }).segment(prose)]
      .filter(word => word.isWordLike).length;
    assert.ok(wordCount >= (path === sfxPath ? 120 : 300), `${url}: ${wordCount} words`);
    results.push({ path, title, description, wordCount });
  }
  const { items } = await readSfxLibrary();
  for (const path of sfxCategoryPaths) {
    const html = await get(path);
    const url = `${SITE_URL}/${prefix}${path}`;
    assert.ok(sitemapUrls.has(url) && llms.includes("](" + url + ")"), url);
    assert.doesNotMatch(html, /<meta name="robots" content="[^"]*noindex/, url);
    assert.equal([...html.matchAll(/data-sfx-card\b/g)].length, items.filter(i => i.theme === i.id && path === sfxPath + i.cat + "/").length, url);
  }
  const realisticHtml = await get(realisticSfxPath);
  const realisticUrl = `${SITE_URL}/${prefix}${realisticSfxPath}`;
  assert.ok(sitemapUrls.has(realisticUrl) && llms.includes("](" + realisticUrl + ")"), realisticUrl);
  assert.doesNotMatch(realisticHtml, /<meta name="robots" content="[^"]*noindex/, realisticUrl);
  assert.equal([...realisticHtml.matchAll(/data-sfx-card\b/g)].length, items.filter(i => i.license === "Apache-2.0").length, realisticUrl);
  assert.ok(!realisticHtml.includes("https://creativecommons.org/publicdomain/zero/1.0/"), `${realisticUrl}: realistic page must not emit CC0 AudioObject license`);
  assert.ok(realisticHtml.includes("https://www.apache.org/licenses/LICENSE-2.0"), `${realisticUrl}: missing Apache-2.0 AudioObject license`);
  return results;
}
