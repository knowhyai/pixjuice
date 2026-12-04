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
const text = html => html.replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, " ").trim();

// A bold lead is a label the writer supplied. The retired first-word rule bolded the opening
// token of an ordinary sentence instead, so a bullet that starts by bolding one of these —
// a function word, a lone character, or a run glued to the rest of a CJK sentence — is it back.
const functionWords = new Set([
  "把", "在", "带", "任意", "不会", "之后", "每次", "请", "用", "给", "点", "切", "对", "让", "做", "加", "全", "半", "两",
  "如果", "也", "再", "还", "就", "才", "并", "或", "与", "和", "是", "有", "会", "要", "可以", "先", "然后",
]);
const latinOpeners = new Set(["in", "on", "with", "for", "en", "con", "para", "si", "al", "de", "del", "por"]);
const isCjk = (char) => Boolean(char) && /[\u3000-\u9fff]/u.test(char);

/** Every guide list on a page: complete sentences, no dangling dash, no first-word bolding. */
export function checkGuideLists(html, route) {
  for (const [, list] of html.matchAll(/<ul class="guide-list[^"]*">([\s\S]*?)<\/ul>/g)) {
    for (const [, item] of list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)) {
      const sentence = text(item);
      assert.ok(!/[—–;；-]$/.test(sentence), `${route}: a bullet ends on a dash or semicolon: ${sentence}`);
      // a bold lead that is not followed by a labelled body is emphasis inside a sentence
      const lead = /^<strong>([^<]+)<\/strong>(?!\s*<span class="guide-point">)/.exec(item);
      if (!lead) continue;
      const label = lead[1].trim();
      const rest = item.slice(lead[0].length).trimStart();
      const opening = `${route}: a bullet bolds the opening of a sentence: ${sentence}`;
      assert.ok(!functionWords.has(label), opening);                               // 在 / 不会 / 每次
      assert.ok(label.length > 1, opening);                                        // 拖 / 点 / 全
      assert.ok(!(isCjk(label.charAt(0)) && isCjk(rest.charAt(0))), opening);      // 设置 glued to 列 × 行
      assert.ok(!latinOpeners.has(label.split(/\s+/)[0].toLowerCase()), opening);  // In the WAV / En preload
    }
  }
}

export function checkGuideCards(html, lang, route, minimum) {
  const width = ["zh", "ja"].includes(lang) ? 105 : 195;
  assert.match(html, /class="guide-bento" data-guide-columns="[23]"/, route);
  assert.doesNotMatch(html, /display:\s*none|<[^>]*\shidden(?:\s|=|>)/, route);
  checkGuideLists(html, route);
  const workflow = cards(html);
  assert.ok(workflow.length, `Card markup: ${route}`);
  for (const [, markup] of workflow) {
    const [card] = markup.split('<div class="code-panel">', 1);
    assert.match(card, /class="(?:guide-number|vfx-step-number)"/, route);
    assert.match(card, /<ul class="guide-list"><li>.+?<\/li>(?:<li>.+?<\/li>)*<\/ul>/s, route);
    assert.doesNotMatch(card, /<p(?! class="guide-intro")\b/, route);
    for (const [, lead] of card.matchAll(/<p class="guide-intro">([\s\S]*?)<\/p>/g)) {
      assert.ok(content(lead).trim().length <= width, `Intro length: ${route}/${lang}`);
      assert.doesNotMatch(content(lead).trim(), /[—–;；-]$/, `Intro is a whole sentence: ${route}/${lang}`);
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
