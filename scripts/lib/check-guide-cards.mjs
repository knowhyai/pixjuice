import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { assetGuidePaths } from "./asset-guides.mjs";
import { guidePaths, tutorialPaths } from "./r3-guides.mjs";

const tutorial = /data-r3-tutorial[^>]*>([\s\S]*?)<\/article>/;
const home = /<article class="home-guide"[^>]*>([\s\S]*?)<\/article>/;
const generator = /data-vfx-generator-guide>([\s\S]*?)<section class="tpl-faq"/;
const sheet = /<section class="sheet-doc">([\s\S]*?)<h2[^>]*\.faqH"/;
const asset = /data-asset-guide>([\s\S]*?)<\/article>/;

// Word counts from the five published guides before the layout changed.
const baselines = {
  en: [683, 497, 383, 379], zh: [600, 532, 184, 208], ja: [701, 552, 186, 210],
  ko: [410, 410, 122, 131], es: [647, 503, 184, 194],
};
const content = html => html.replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/g, "").replace(/<[^>]+>/g, " ");
const cards = html => [...html.matchAll(/<section class="guide-card"[^>]*>([\s\S]*?)<\/section>/g)];

export function checkGuideCards(html, lang, route, minimum) {
  const width = ["zh", "ja"].includes(lang) ? 105 : 195;
  assert.match(html, /class="guide-bento" data-guide-columns="[23]"/, route);
  assert.doesNotMatch(html, /display:\s*none|<[^>]*\shidden(?:\s|=|>)/, route);
  const workflow = cards(html);
  assert.ok(workflow.length, `Card markup: ${route}`);
  for (const [, markup] of workflow) {
    const [card] = markup.split('<div class="code-panel">', 1);
    assert.match(card, /class="(?:guide-number|vfx-step-number)"/, route);
    assert.match(card, /<ul class="guide-list"><li>.+?<\/li>(?:<li>.+?<\/li>)*<\/ul>/s, route);
    assert.doesNotMatch(card, /<p(?! class="guide-intro")\b/, route);
    for (const [, lead] of card.matchAll(/<p class="guide-intro">([\s\S]*?)<\/p>/g)) {
      assert.ok(content(lead).trim().length <= width, `Intro length: ${route}/${lang}`);
    }
  }
  if (minimum) {
    const words = [...new Intl.Segmenter(lang, { granularity: "word" }).segment(content(html))]
      .filter(word => word.isWordLike).length;
    assert.ok(words >= minimum, `Static content: ${route}/${lang} ${words} < ${minimum}`);
  }
}

export async function checkLocalizedGuides(dist, lang) {
  const prefix = lang === "en" ? "" : lang;
  const [homeWords, generatorWords, audioWords, templateWords] = baselines[lang];
  const checks = [
    ["", home, homeWords], ["vfx-generator/", generator, generatorWords],
    ...[...guidePaths, ...tutorialPaths].map(path => [
      path, tutorial, { "audio-envelope/": audioWords, "templates/upgrade-draft/": templateWords }[path],
    ]),
    ...["image-to-pixel-art/", "sprite-sheet/", "normal-map/", "pixel-art-upscaler/"].map(path => [path, sheet]),
    ...assetGuidePaths.map(path => [path, asset]),
  ];
  for (const [route, pattern, words] of checks) {
    const html = await readFile(join(dist, prefix, route, "index.html"), "utf8");
    const section = html.match(pattern)?.[1];
    assert.ok(section, `Static guide exists: ${route}/${lang}`);
    assert.doesNotMatch(html, /knowhy\.net/i, route);
    checkGuideCards(section, lang, route || "/", words);
    if (route === "vfx-generator/") {
      assert.equal(cards(section).length, 4, route);
      assert.equal([...section.matchAll(/class="guide-bento"/g)].length, 1, route);
      for (const [, card] of cards(section)) {
        assert.match(card, /<p class="guide-intro">/);
        assert.equal([...card.matchAll(/<li><strong>/g)].length, 3, route);
      }
    }
  }
}
