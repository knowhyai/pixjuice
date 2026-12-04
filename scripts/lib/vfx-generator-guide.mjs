import { renderFaqItems, renderGuideBento } from "./guide-cards.mjs";
import { escapeHtml as esc } from "./site-copy.mjs";

export function renderGeneratorGuide(guide) {
  const cards = guide.cards.map(({ title, intro, points }) => ({
    title: esc(title),
    intro: esc(intro),
    points: points.map(([label, body]) => `<strong>${esc(label)}</strong> <span class="guide-point">${esc(body)}</span>`),
  }));
  return `<h2>${esc(guide.heading)}</h2>${renderGuideBento(cards)}
    <div class="vfx-guide-notes">${renderFaqItems(guide.notes)}</div>`;
}
