import { escapeHtml as esc } from "./site-copy.mjs";

// The recipe workbenches replace these inert rows in one pass. Use the same
// CSS as the live controls so the editorial notes keep their initial position.
const feelRows = {
  "feel/hit/": { hitStop: [1, 0], shake: [2, 0], feedback: [2, 2], knockback: [2, 0], vfx: [1, 1], sfx: [1, 3] },
  "feel/boss-hp/": { lag: [2, 0], react: [3, 0], ticks: [1, 1], layers: [1, 0], alarm: [2, 1] },
};

export function seedRecipeControls(html, route) {
  const rows = feelRows[route];
  if (!rows) return html;
  return html.replace(/(<div class="feel-layer-controls[^"]*" data-controls="(\w+)">)<\/div>/g, (full, open, layer) => {
    if (layer === "motion") {
      return `${open}<span class="feel-motion-loading" aria-hidden="true"></span></div>`;
    }
    const [sliders, switches] = rows[layer];
    const boxes = '<span class="feel-sub">&nbsp;</span>'.repeat(switches);
    const ranges = `<div class="feel-slider"><div class="feel-slider-top">&nbsp;</div>
      <input type="range" disabled><span class="feel-slider-rec">&nbsp;</span></div>`.repeat(sliders);
    return `${open}<span class="feel-switch" inert aria-hidden="true"><span class="feel-switch-track"></span></span>
      <div class="feel-layer-sliders" inert aria-hidden="true">${boxes}${ranges}</div></div>`;
  });
}

export function seedReloadControls(html, lang, copy, { STARTER: defaults, NUMBER_FIELDS: fields }) {
  const number = new Intl.NumberFormat(lang);
  const ms = value => number.format(value) + " " + copy.ms;
  const sliders = fields.map(key => `<label data-reload-field="${key}"><span>${esc(copy[key])}</span>
    <span aria-hidden="true">${esc(key.endsWith("Ms") ? ms(defaults[key]) : number.format(defaults[key]))}</span>
    <input type="range" step="1" disabled></label>`).join("");
  return html.replace('<label class="reload-toggle">', () => sliders + '<label class="reload-toggle">')
    .replace('id="reload-phase"></strong>', () => `id="reload-phase">${esc(copy.idle)}</strong>`);
}
