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
      // A dash joins two halves of one thought, so it never ends a bullet there. A semicolon
      // between clauses does, and the bullet marker takes its place.
      if (!splitClauses) return [{ text: segment, clause: false }];
      const pieces = segment.split(/(?<=[；;])(?=\s*[^\s]|$)|(?<=。(?!$))/u);
      return pieces.map((piece, index) => ({
        text: piece.replace(/[；;]\s*$/, ""),
        clause: index === 0 && pieces.length > 1 && /[；;]\s*$/.test(piece),
      }));
    })
    .map(piece => ({ ...piece, text: piece.text.replace(/\uE000(\d+)\uE001/g, (_, index) => tokens[index]) }));
}

// A bullet carries a bold lead only when the writer labelled it: a leading
// <b>/<strong> in the source or a label the caller passed. Ordinary sentences stay
// plain, so no function word is emphasized merely for starting a bullet.
function emphasis(content) {
  const strong = content.replace(/<b>([\s\S]*?)<\/b>/g, "<strong>$1</strong>");
  const lead = /^\s*<strong>([^<]+)<\/strong>(?:\s*[:：]\s*|\s+)([\s\S]*)$/.exec(strong);
  if (!lead || !lead[2].trim() || /^[—–]/.test(lead[2])) return strong;
  return `<strong>${lead[1]}</strong> <span class="guide-point">${lead[2]}</span>`;
}

// The original sentence order and inline links are retained. A compact first
// sentence can stand on its own; the remaining sentences stay in reading order.
export function guideChunks(paragraphs, lang, { intro, labels = [], splitClauses = false } = {}) {
  const chunks = paragraphs.flatMap(paragraph => sentences(paragraph + " ", lang, splitClauses)).filter(part => part.text.trim());
  const parts = chunks.map(part => part.text);
  const summaryLimit = ["zh", "ja"].includes(lang) ? 44 : 96;
  // a clause that a semicolon cut loose is one item of a list, not a sentence that stands on its own
  const hasLead = intro === undefined && !chunks[0]?.clause && parts.length > 2 && visible(parts[0]).trim().length <= summaryLimit;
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
      return labels[index] ? `<strong>${escapeHtml(labels[index])}</strong> <span class="guide-point">${content}</span>` : emphasis(content);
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
