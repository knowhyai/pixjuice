/** Pixel mark used in the static HTML of every entry. Kept here so remounting
 *  the shared header doesn't drop the logo. Colors match src/style.css tokens. */
const MARK = `<svg class="mark" viewBox="0 0 16 16" shape-rendering="crispEdges" role="img" aria-hidden="true">
  <rect width="16" height="16" fill="#0b0a10"/>
  <rect x="7" y="1" width="2" height="2" fill="#ff4d6d"/>
  <rect x="6" y="3" width="4" height="2" fill="#ff4d6d"/>
  <rect x="5" y="5" width="6" height="1" fill="#ff4d6d"/>
  <rect x="4" y="6" width="8" height="3" fill="#ff4d6d"/>
  <rect x="5" y="9" width="6" height="1" fill="#d63a58"/>
  <rect x="6" y="10" width="4" height="1" fill="#d63a58"/>
  <rect x="7" y="11" width="2" height="1" fill="#d63a58"/>
  <rect x="6" y="5" width="2" height="2" fill="#ffd9e0"/>
  <rect x="12" y="2" width="2" height="2" fill="#4cd7ff"/>
  <rect x="11" y="1" width="1" height="1" fill="#4cd7ff"/>
  <rect x="14" y="4" width="1" height="1" fill="#4cd7ff"/>
</svg>`;

export const TOOL_GROUPS = [
  { title: "r2.pixelGroup", tools: [
    ["/vfx-generator/", "vfx.name", "vfx.card", "vfx-generator"],
    ["/editor/", "nav.editor", "r2.editorD", "editor", "?fx=fire/fireball"],
    ["/image-to-pixel-art/", "nav.pixel", "home.toolPaD", "pixel"],
    ["/sprite-sheet/", "nav.sheet", "home.toolShD", "sheet"],
    ["/pixel-art-upscaler/", "nav.upscale", "home.toolUpD", "upscale"],
    ["/normal-map/", "nav.normal", "home.toolNmD", "normal"],
    ["/tree-generator/", "nav.treeGenerator", "home.toolTreeD", "tree-generator"],
  ] },
  { title: "r2.audioGroup", tools: [
    ["/audio-envelope/", "nav.uiSounds", "home.toolUiSoundsD", "audio-envelope"],
    ["/text-fit/", "nav.textFit", "home.toolTextFitD", "text-fit"],
  ] },
] as const;
export const TOOL_PATHS = TOOL_GROUPS.flatMap(group => group.tools.map(([path]) => path));
const FEEL_PATHS = ["/game-feel/", "/camera-shake/", "/weapon-switch/", "/reload/", "/typewriter/", "/damage-numbers/", "/dash-ghost/"];
const ASSET_PATHS = ["/free-assets/", "/free-icons/", "/free-resources/", "/audio-scenes/"];

export function renderSiteHeader(
  locale: string,
  path: string,
  t: (key: string) => string,
  locales: readonly { code: string; native: string }[],
  { effects = path.startsWith("/effects/") } = {},
): string {
  const prefix = locale === "en" ? "" : `/${locale}`;
  const inTools = path === "/tools/" || TOOL_PATHS.slice(2).some((tool) => path === tool);
  const label = (key: string) => t(key).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  const link = (href: string, text: string, current: boolean): string =>
    `<a href="${prefix}${href}"${current ? ' aria-current="page" class="cur"' : ""}>${text}</a>`;
  const toolGroups = TOOL_GROUPS.map(({title, tools}) =>
    `<div class="tools-group"><b>${label(title)}</b>${tools.map(([href, key, , , query]) => link(href + (query ?? ""), label(key), path === href)).join("")}</div>`
  ).join("");
  const effectLinks = [
    ["/effects/", "nav.effectLibrary"], ["/vfx-generator/", "vfx.name"], ["/editor/", "nav.editor"],
  ];
  const guides = [
    ["/unity-pixel-art-vfx/", "r3.unity"], ["/godot-pixel-art-vfx/", "r3.godot"],
    ["/phaser-pixel-art-vfx/", "r3.phaser"], ["/pixel-art-explosion-sprites/", "r3.explosions"],
  ];
  const assets = [
    ["/free-assets/", "nav.allAssets"], ["/free-assets/props/", "nav.props"],
    ["/free-assets/sounds/", "nav.sounds"], ["/free-assets/icons/", "nav.icons"],
  ];
  const links = (items: string[][]) => items.map(([href, key]) => link(href, label(key), path === href)).join("");
  const disclosure = (id: string, key: string, current: boolean, content: string) =>
    `<details class="tools" data-channel="${id}"><summary${current ? ' class="cur" aria-current="true"' : ""}>${label(key)}</summary><div class="tools-menu">${content}</div></details>`;
  const channels = [
    link("/", label("nav.home"), path === "/"),
    disclosure("effects", "nav.effects", effects || [...effectLinks, ...guides].some(([href]) => path === href),
      `<div class="tools-group">${links(effectLinks)}</div><div class="tools-group"><b>${label("nav.engines")}</b>${links(guides)}</div>`),
    disclosure("assets", "nav.assets", path.startsWith("/free-assets/") || ASSET_PATHS.includes(path), links(assets)),
    link("/game-feel/", label("nav.feel"), path.startsWith("/feel/") || FEEL_PATHS.includes(path)),
    link("/templates/", label("nav.templates"), path.startsWith("/templates/")),
    disclosure("tools", "nav.tools", inTools,
      `${toolGroups}<div class="tools-all">${link("/tools/", label("r2.allTools"), path === "/tools/")}</div>`),
  ].join("");
  return `<div class="head-in"><div class="brand-cluster"><a class="brand" href="${prefix}/" aria-label="PixelArtVFX · ${label("nav.home")}">${MARK}<div><span class="brand-name">PixelArt<em>VFX</em></span><p class="sub">${label("nav.tagline")}</p></div></a></div><nav class="nav" aria-label="${label("nav.main")}"><button class="btn nav-toggle" type="button" aria-controls="site-channels" aria-expanded="false">${label("nav.menu")}</button><div class="nav-channels" id="site-channels">${channels}</div><button class="cmdk-trigger" type="button" aria-label="${label("cmdk.aria")}" title="${label("cmdk.aria")} (⌘K / /)"><svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4 4"/></svg><span class="cmdk-trigger-label">${label("nav.search")}</span><kbd class="cmdk-kbd">⌘K</kbd></button><select data-shared-lang="true" id="lang" class="lang" aria-label="${label("lang.aria")}">${locales.map((x) => `<option value="${x.code}"${x.code === locale ? " selected" : ""}>${x.native}</option>`).join("")}</select><button class="btn theme-toggle" type="button" aria-label="${label("nav.theme")}" title="${label("nav.theme")}"><svg class="icon-sun" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><svg class="icon-moon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5 7 7 0 1 0 19 14.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button></nav></div>`;
}

// The same picker entries are used in runtime and in generated static headers.
export const SITE_LOCALES = [
  { code: "en", native: "English" },
  { code: "zh", native: "简体中文" },
  { code: "ja", native: "日本語" },
  { code: "ko", native: "한국어" },
  { code: "es", native: "Español" },
] as const;
