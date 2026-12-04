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

export const codeCopy = t => ({ label: t("gf.copy"), ok: t("gf.copyOk"), manual: t("gf.copyManual") });
