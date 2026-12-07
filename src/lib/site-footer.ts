const tools = [
  ["/effects/", "legal.footerEffects"],
  ["/free-assets/", "nav.assets"],
  ["/templates/", "nav.templates"],
  ["/game-feel/", "legal.footerFeel"],
  ["/vfx-generator/", "vfx.name"],
  ["/sprite-sheet/", "nav.sheet"],
  ["/image-to-pixel-art/", "nav.pixel"],
  ["/pixel-art-upscaler/", "nav.upscale"],
  ["/normal-map/", "nav.normal"],
  ["/mcp/", "MCP"],
];

const guides = [
  ["/unity-pixel-art-vfx/", "r3.unity"],
  ["/godot-pixel-art-vfx/", "r3.godot"],
  ["/phaser-pixel-art-vfx/", "r3.phaser"],
  ["/pixel-art-explosion-sprites/", "r3.explosions"],
];

const legal = [
  ["/pricing/", "commercial.pricing"],
  ["/refund/", "commercial.refund"],
  ["/about/", "legal.about.h1"],
  ["/contact/", "legal.contact.h1"],
  ["/privacy/", "legal.privacy.h1"],
  ["/terms/", "legal.terms.h1"],
  ["/credits/", "nav.credits"],
];

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** The one footer every page shares: the wordmark, three link rows, then the pixelfx MIT credit. */
export function renderSiteFooter(locale: string, t: (key: string) => string): string {
  const prefix = locale === "en" ? "" : `/${locale}`;
  const links = (items: string[][]) =>
    items.map(([path, key]) => `<a href="${prefix}${path}">${escapeHtml(t(key))}</a>`).join("");
  return `<div class="brand-footer" data-site-footer="true">
    <a class="foot-wordmark" href="${prefix}/">PixelArt<span>VFX</span></a>
    <nav class="foot-tools" aria-label="${escapeHtml(t("nav.tools"))}">${links(tools)}</nav>
    <nav class="foot-tools" aria-label="${escapeHtml(t("r3.guides"))}">${links(guides)}</nav>
    <nav class="foot-legal" aria-label="${escapeHtml(t("legal.footerLabel"))}">${links(legal)}</nav>
    <a href="mailto:support@pixelartvfx.com">support@pixelartvfx.com</a>
    <p class="foot-credit">${escapeHtml(t("foot.credit"))}</p>
  </div>`;
}
