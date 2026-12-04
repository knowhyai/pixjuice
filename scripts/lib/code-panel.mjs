import { escapeHtml as esc } from "./site-copy.mjs";

export function renderCodePanel({ code, lang, label }, copy) {
  return `<div class="code-panel">
    <div class="code-panel-bar">
      <span>${esc(label)}</span>
      <button class="site-action code-panel-copy" type="button" data-copy-code data-copied="${esc(copy.ok)}" data-manual="${esc(copy.manual)}">
        <span>${esc(copy.label)}</span><span aria-hidden="true">${esc(copy.ok)}</span>
      </button>
    </div>
    <pre tabindex="0" aria-label="${esc(label)}"><code class="language-${esc(lang)}">${esc(code)}</code></pre>
    <p class="code-panel-status visually-hidden" role="status"></p>
  </div>`;
}

/**
 * One full-width panel that switches between the engine snippets of an effect page.
 * The static markup shows the first snippet in its final layout, so the page never
 * shifts when the module boots; the module adds the switching, and without JavaScript
 * every snippet stays stacked under the tabs. The snippets that are off share the cell
 * of the visible one (`data-off`), which keeps the panel as tall as its longest code.
 */
export function renderEngineTabs(engines, copy, label) {
  const parts = engines.map(({ id, lang, label, code }, index) => ({
    tab: `<button class="engine-tab" type="button" role="tab" id="fxp-tab-${id}" aria-controls="fxp-code-${id}" aria-selected="${index === 0}" tabindex="${index === 0 ? 0 : -1}">${esc(label)}</button>`,
    panel: `<pre tabindex="0" role="tabpanel" id="fxp-code-${id}" aria-labelledby="fxp-tab-${id}" data-engine="${esc(label)}"${index === 0 ? "" : " data-off"}><code class="language-${esc(lang)}">${esc(code)}</code></pre>`,
  }));
  return `<div class="code-panel engine-tabs" data-engine-tabs>
    <div class="code-panel-bar">
      <div class="engine-tablist" role="tablist" aria-label="${esc(label)}">${parts.map(part => part.tab).join("")}</div>
      <button class="site-action code-panel-copy" type="button" data-copy-code data-copied="${esc(copy.ok)}" data-manual="${esc(copy.manual)}">
        <span>${esc(copy.label)}</span><span aria-hidden="true">${esc(copy.ok)}</span>
      </button>
    </div>
    <div class="engine-panels">${parts.map(part => part.panel).join("")}</div>
    <p class="code-panel-status visually-hidden" role="status"></p>
    <noscript><style>.engine-panels{display:block}.engine-panels>pre[data-off]{visibility:visible}.engine-panels>pre+pre{border-top:1px solid var(--line)}.engine-panels>pre::before{content:attr(data-engine);display:block;margin-bottom:8px;color:var(--dim);font:650 .8125rem/1.4 var(--mono)}</style></noscript>
  </div>`;
}

export const codeCopy = t => ({ label: t("gf.copy"), ok: t("gf.copyOk"), manual: t("gf.copyManual") });
