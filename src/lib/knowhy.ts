// Shared KNOWHY ecosystem cross-links and compliance footer definitions.
// Used at runtime (src/lib/navmenu.ts) and at build time (scripts/localize-pages.mjs)
// so static HTML and hydrated DOM stay identical across all five locales.

export type SiteLocale = "en" | "zh" | "ja" | "ko" | "es";

export interface KnowhySiteLink {
  href: string;
  label: string;
  primary?: boolean;
}

export interface ComplianceLink {
  path: string;
  label: string;
}

export interface KnowhyCopy {
  brandTitle: string;
  brandAria: string;
  backMain: string;
  suiteLabel: string;
  ecosystemTitle: string;
  legalTitle: string;
  sites: KnowhySiteLink[];
  compliance: ComplianceLink[];
}

export const KNOWHY_COPY: Record<SiteLocale, KnowhyCopy> = {
  en: {
    brandTitle: "Back to KNOWHY Curated Directory",
    brandAria: "KNOWHY Curated Directory",
    backMain: "Curated Directory",
    suiteLabel: "KNOWHY Tools",
    ecosystemTitle: "More from KNOWHY",
    legalTitle: "Site & Legal",
    sites: [
      { href: "https://knowhy.net", label: "Curated Directory", primary: true },
      { href: "https://design.knowhy.net", label: "UI Design Techniques" },
      { href: "https://news.knowhy.net", label: "AI News Flashes" },
      { href: "https://lab.knowhy.net", label: "AI Tutorials" },
      { href: "https://models.knowhy.net", label: "AI Model Specs & Pricing" },
      { href: "https://scope.knowhy.net", label: "Startup & Funding Radar" },
      { href: "https://apps.knowhy.net", label: "Extensions & Utility Apps" },
      { href: "https://noaitell.com", label: "AI Text Cleaner" },
      { href: "https://game.knowhy.net", label: "Mini Web Games" },
    ],
    compliance: [
      { path: "/about/", label: "About" },
      { path: "/privacy/", label: "Privacy" },
      { path: "/terms/", label: "Terms" },
      { path: "/contact/", label: "Contact" },
      { path: "/credits/", label: "Credits & Licenses" },
    ],
  },
  zh: {
    brandTitle: "返回 KNOWHY 精选导航主站",
    brandAria: "KNOWHY 精选导航主站",
    backMain: "精选导航主站",
    suiteLabel: "KNOWHY 全家桶",
    ecosystemTitle: "KNOWHY 工具矩阵",
    legalTitle: "站点与合规",
    sites: [
      { href: "https://knowhy.net", label: "精选导航主站", primary: true },
      { href: "https://design.knowhy.net", label: "UI 设计技巧查询" },
      { href: "https://news.knowhy.net", label: "AI 每日快讯" },
      { href: "https://lab.knowhy.net", label: "AI 实战教程" },
      { href: "https://models.knowhy.net", label: "AI 模型比价与参数库" },
      { href: "https://scope.knowhy.net", label: "全球项目与融资雷达" },
      { href: "https://apps.knowhy.net", label: "浏览器插件与效率工具" },
      { href: "https://noaitell.com", label: "AI 文本去痕清理" },
      { href: "https://game.knowhy.net", label: "轻量网页小游戏" },
    ],
    compliance: [
      { path: "/about/", label: "关于我们" },
      { path: "/privacy/", label: "隐私政策" },
      { path: "/terms/", label: "使用条款" },
      { path: "/contact/", label: "联系我们" },
      { path: "/credits/", label: "致谢与许可" },
    ],
  },
  ja: {
    brandTitle: "KNOWHY 厳選ナビゲーションへ戻る",
    brandAria: "KNOWHY 厳選ナビゲーション",
    backMain: "厳選ナビゲーション",
    suiteLabel: "KNOWHY ツール群",
    ecosystemTitle: "KNOWHY の関連ツール",
    legalTitle: "サイト情報・規約",
    sites: [
      { href: "https://knowhy.net", label: "厳選ナビゲーション", primary: true },
      { href: "https://design.knowhy.net", label: "UI デザイン技法リファレンス" },
      { href: "https://news.knowhy.net", label: "AI デイリー速報" },
      { href: "https://lab.knowhy.net", label: "AI 実践チュートリアル" },
      { href: "https://models.knowhy.net", label: "AI モデル仕様・価格比較" },
      { href: "https://scope.knowhy.net", label: "スタートアップ・資金調達レーダー" },
      { href: "https://apps.knowhy.net", label: "拡張機能・効率化ツール" },
      { href: "https://noaitell.com", label: "AI テキスト自然な整形ツール" },
      { href: "https://game.knowhy.net", label: "軽量ブラウザミニゲーム" },
    ],
    compliance: [
      { path: "/about/", label: "サイトについて" },
      { path: "/privacy/", label: "プライバシーポリシー" },
      { path: "/terms/", label: "利用規約" },
      { path: "/contact/", label: "お問い合わせ" },
      { path: "/credits/", label: "クレジットとライセンス" },
    ],
  },
  ko: {
    brandTitle: "KNOWHY 큐레이션 디렉터리로 이동",
    brandAria: "KNOWHY 큐레이션 디렉터리",
    backMain: "큐레이션 디렉터리",
    suiteLabel: "KNOWHY 도구 모음",
    ecosystemTitle: "KNOWHY 관련 서비스",
    legalTitle: "사이트 및 정책",
    sites: [
      { href: "https://knowhy.net", label: "큐레이션 디렉터리", primary: true },
      { href: "https://design.knowhy.net", label: "UI 디자인 기법 사전" },
      { href: "https://news.knowhy.net", label: "AI 데일리 속보" },
      { href: "https://lab.knowhy.net", label: "AI 실전 튜토리얼" },
      { href: "https://models.knowhy.net", label: "AI 모델 사양·가격 비교" },
      { href: "https://scope.knowhy.net", label: "스타트업·투자 레이더" },
      { href: "https://apps.knowhy.net", label: "확장 프로그램·생산성 앱" },
      { href: "https://noaitell.com", label: "AI 텍스트 자연화 클리너" },
      { href: "https://game.knowhy.net", label: "가벼운 웹 미니게임" },
    ],
    compliance: [
      { path: "/about/", label: "소개" },
      { path: "/privacy/", label: "개인정보처리방침" },
      { path: "/terms/", label: "이용약관" },
      { path: "/contact/", label: "문의하기" },
      { path: "/credits/", label: "크레딧 및 라이선스" },
    ],
  },
  es: {
    brandTitle: "Volver al Directorio curado de KNOWHY",
    brandAria: "Directorio curado de KNOWHY",
    backMain: "Directorio curado",
    suiteLabel: "Suite KNOWHY",
    ecosystemTitle: "Más herramientas de KNOWHY",
    legalTitle: "Sitio y legal",
    sites: [
      { href: "https://knowhy.net", label: "Directorio curado", primary: true },
      { href: "https://design.knowhy.net", label: "Técnicas de diseño UI" },
      { href: "https://news.knowhy.net", label: "Noticias diarias de IA" },
      { href: "https://lab.knowhy.net", label: "Tutoriales prácticos de IA" },
      { href: "https://models.knowhy.net", label: "Precios y fichas de modelos IA" },
      { href: "https://scope.knowhy.net", label: "Radar de startups e inversión" },
      { href: "https://apps.knowhy.net", label: "Extensiones y utilidades" },
      { href: "https://noaitell.com", label: "Limpiador de texto IA" },
      { href: "https://game.knowhy.net", label: "Minijuegos web ligeros" },
    ],
    compliance: [
      { path: "/about/", label: "Acerca de" },
      { path: "/privacy/", label: "Privacidad" },
      { path: "/terms/", label: "Términos" },
      { path: "/contact/", label: "Contacto" },
      { path: "/credits/", label: "Créditos y licencias" },
    ],
  },
};

function esc(s: string): string {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export function getKnowhyCopy(locale: string): KnowhyCopy {
  return KNOWHY_COPY[(locale in KNOWHY_COPY ? locale : "en") as SiteLocale];
}

export function renderKnowhyHeaderMenuSection(locale: string): string {
  const c = getKnowhyCopy(locale);
  const links = c.sites
    .map(
      (s) =>
        `<a class="tools-ext${s.primary ? " tools-ext-main" : ""}" href="${esc(s.href)}" target="_blank" rel="noopener">${esc(s.label)} ↗</a>`,
    )
    .join("");
  return `<div class="tools-divider" role="separator"></div><div class="tools-group-label">${esc(c.suiteLabel)}</div>${links}`;
}

export function renderKnowhyFooterBlock(locale: string): string {
  const c = getKnowhyCopy(locale);
  const prefix = locale === "en" ? "" : `/${locale}`;
  const legal = c.compliance
    .map((item) => `<a href="${prefix}${item.path}">${esc(item.label)}</a>`)
    .join("");
  const ecosystem = c.sites
    .map(
      (s) =>
        `<a href="${esc(s.href)}" target="_blank" rel="noopener"${s.primary ? ' class="foot-eco-main"' : ""}>${esc(s.label)}</a>`,
    )
    .join("");

  return `<div class="foot-knowhy" data-knowhy-footer="true"><div class="foot-knowhy-row"><div class="foot-brand-tag"><a class="knowhy-wordmark" href="https://knowhy.net" target="_blank" rel="noopener" aria-label="${esc(c.brandAria)}">KNOWHY</a><span class="foot-sep" aria-hidden="true">/</span><span class="foot-site-name">PixJuice</span></div><nav class="foot-legal" aria-label="${esc(c.legalTitle)}">${legal}</nav></div><div class="foot-eco-wrap"><span class="foot-eco-label">${esc(c.ecosystemTitle)}</span><nav class="foot-eco" aria-label="${esc(c.ecosystemTitle)}">${ecosystem}</nav></div></div>`;
}
