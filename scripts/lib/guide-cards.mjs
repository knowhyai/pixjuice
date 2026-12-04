import { escapeHtml } from "./site-copy.mjs";

const entity = /&(?:[a-z]+|#\d+);/gi;
const visible = html => html.replace(/<[^>]*>/g, "").replace(entity, "x");

// Published editorials may include trusted inline code or links. Keep these spans
// and decimal version numbers intact when finding sentence boundaries.
function sentences(paragraph, lang, splitClauses) {
  const tokens = [];
  const protectedText = paragraph.replace(/<(a|b|strong|code|em)\b[^>]*>[\s\S]*?<\/\1>|\b(?:[A-Z]\.\s*){2,}|&(?:[a-z]+|#\d+);/gi, match => {
    tokens.push(match);
    return `\uE000${tokens.length - 1}\uE001`;
  });
  return [...new Intl.Segmenter(lang, { granularity: "sentence" }).segment(protectedText)]
    .flatMap(({ segment }) => {
      if (!splitClauses) return [segment];
      return segment.split(/(?<=[；;])(?=\s*[^\s]|$)|(?<= — )|(?<=。(?!$))/u);
    })
    .map(segment => segment.replace(/\uE000(\d+)\uE001/g, (_, index) => tokens[index]));
}

function emphasis(content, lang) {
  if (/^\s*<(?:b|strong)\b/.test(content)) return content.replace(/^<b>(.*?)<\/b>/, "<strong>$1</strong>");
  const prefix = content.split("<", 1)[0];
  const safePrefix = prefix.replace(entity, token => " ".repeat(token.length));
  const words = [...new Intl.Segmenter(lang, { granularity: "word" }).segment(safePrefix)]
    .filter(({ isWordLike }) => isWordLike);
  if (!words.length) {
    const firstInline = content.match(/^<(a|code|em)\b[^>]*>[\s\S]*?<\/\1>/)?.[0];
    return firstInline ? `<strong>${firstInline}</strong>${content.slice(firstInline.length)}` : content;
  }
  const leadWords = ["en", "es"].includes(lang) ? 2 : 1;
  const unfinished = /^(the|a|an|in|on|with|for|de|a|un|la|el|en)$/i;
  let lastIndex = Math.min(leadWords - 1, words.length - 1);
  while (lastIndex < words.length - 1 && unfinished.test(words[lastIndex].segment)) lastIndex++;
  const last = words[lastIndex];
  const end = last.index + last.segment.length;
  return `<strong>${content.slice(0, end)}</strong>${content.slice(end)}`;
}

// The original sentence order and inline links are retained. A compact first
// sentence can stand on its own; the remaining sentences stay in reading order.
export function guideChunks(paragraphs, lang, { intro, labels = [], splitClauses = false } = {}) {
  const parts = paragraphs.flatMap(paragraph => sentences(paragraph + " ", lang, splitClauses)).filter(part => part.trim());
  const summaryLimit = ["zh", "ja"].includes(lang) ? 44 : 96;
  const hasLead = intro === undefined && parts.length > 2 && visible(parts[0]).trim().length <= summaryLimit;
  const lead = intro ?? (hasLead ? parts.shift().trim() : "");
  const groups = [];
  // Keep neighboring sentences together and distribute the text across up to
  // three bullets. Weight by rendered text so link markup cannot skew the split.
  const count = Math.min(3, parts.length);
  for (let i = 0; i < count; i++) {
    const target = parts.reduce((sum, part) => sum + visible(part).length, 0) / (count - i);
    let group = parts.shift();
    while (parts.length > count - i - 1 &&
      Math.abs(visible(group + parts[0]).length - target) < Math.abs(visible(group).length - target)) {
      group += parts.shift();
    }
    groups.push(group);
  }
  return {
    intro: lead,
    points: groups.map((group, index) => {
      const content = group.trim();
      return labels[index] ? `<strong>${escapeHtml(labels[index])}</strong> <span class="guide-point">${content}</span>` : emphasis(content, lang);
    }),
  };
}

function renderGuideCard({ title, intro, points, extra = "" }, index, { heading = "h3", step = false } = {}) {
  return `<section class="guide-card">
    <span class="${step ? "vfx-step-number" : "guide-number"}" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
    <${heading}>${title}</${heading}>
    ${intro ? `<p class="guide-intro">${intro}</p>\n    ` : ""}<ul class="guide-list">${points.map(point => `<li>${point}</li>`).join("")}</ul>
${extra ? "    " + extra + "\n" : ""}  </section>`;
}

export function renderGuideBento(cards, options = {}) {
  if (!cards.length) return "";
  const columns = [3, 6].includes(cards.length) ? 3 : 2;
  return `<div class="guide-bento" data-guide-columns="${columns}">${cards.map((card, index) =>
    renderGuideCard(card, index + (options.offset ?? 0), options)).join("")}</div>`;
}

export function renderFaqItems(questions) {
  return questions.map(([question, answer]) => `<details class="guide-disclosure"><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`).join("");
}
