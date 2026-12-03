import { searchKeyAction } from "./quick-search-keys";
import fxIndex from "./fx-search-index.json";
import { fxName, getLocale, t } from "./i18n";

interface SearchItem {
  id: string;
  group: "feel" | "templates" | "tools" | "fx";
  title: string;
  subtitle: string;
  badge: string;
  href: string;
  keywords: string;
  featured?: boolean;
}

const FX_ROWS = fxIndex as [string, string, string, string][];

function buildItems(): SearchItem[] {
  const locale = getLocale();
  const prefix = locale === "en" ? "" : `/${locale}`;
  const url = (path: string) => `${prefix}${path}`;

  const feel: SearchItem[] = [
    ...(["damage-numbers", "dash-ghost"] as const).map((id, index): SearchItem => ({
      id, group: "feel", title: t(index ? "r2.dashH" : "r2.damageH"),
      subtitle: t(index ? "r2.dashD" : "r2.damageD"),
      badge: t("gf.badgeEngines"), href: url(`/${id}/`),
      keywords: index ? "dash afterimage invincibility 冲刺 残影 无敌" : "damage numbers crit 伤害 飘字 暴击",
    })),
    {
      id: "game-feel",
      group: "feel",
      title: t("gf.crumbs"),
      subtitle: t("gf.card"),
      badge: "Godot + Unity + Phaser",
      href: url("/game-feel/"),
      keywords: "game feel sandbox hit stop screen shake hit flash knockback squash sparks recipe 手感 沙盒 顿帧 屏震 闪白 ゲームフィール サンドボックス ヒットストップ 게임 필 샌드박스 히트스톱 sandbox golpe sacudida",
      featured: true,
    },
    {
      id: "feel-hit",
      group: "feel",
      title: t("feel.recipe.hit.t"),
      subtitle: t("feel.recipe.hit.solves"),
      badge: "Godot + Unity",
      href: url("/feel/hit/"),
      keywords: "hit feel stop shake knockback sparks combat 打击感 顿帧 ヒットストップ 타격감 golpe",
      featured: true,
    },
    {
      id: "feel-boss",
      group: "feel",
      title: t("feel.recipe.boss.t"),
      subtitle: t("feel.recipe.boss.solves"),
      badge: "Boss UI",
      href: url("/feel/boss-hp/"),
      keywords: "boss hp health bar lag trail damage 血条 ボス 체력 barra jefe",
      featured: true,
    },
    {
      id: "feel-jump",
      group: "feel",
      title: t("jump.h1"),
      subtitle: t("jump.card"),
      badge: "Coyote + Buffer",
      href: url("/feel/jump/"),
      keywords: "jump coyote time buffer platformer 跳跃 土狼时间 缓冲 ジャンプ 점프 salto",
      featured: true,
    },
    {
      id: "feel-move",
      group: "feel",
      title: t("move.h1"),
      subtitle: t("move.card"),
      badge: "Accel / Air",
      href: url("/feel/move/"),
      keywords: "move movement acceleration braking air control 移动 加速 慣性 이동 movimiento",
    },
    {
      id: "feel-camera",
      group: "feel",
      title: t("camera.h1"),
      subtitle: t("camera.card"),
      badge: "Deadzone",
      href: url("/feel/camera/"),
      keywords: "camera follow deadzone bounds lookahead 镜头 跟随 カメラ 카메라 cámara",
    },
    {
      id: "feel-spring",
      group: "feel",
      title: t("spring.h1"),
      subtitle: t("spring.card"),
      badge: "Damped Spring",
      href: url("/feel/spring/"),
      keywords: "spring physics bounce overshoot damping 弹簧 物理 ばね 스프링 resorte",
    },
  ];

  const templates: SearchItem[] = [
    { id: "upgrade-draft", group: "templates", title: t("r2.draftH"), subtitle: t("r2.draftD"),
      badge: "CC0", href: url("/templates/upgrade-draft/"), keywords: "roguelike upgrade 肉鸽 三选一" },
    {
      id: "tpl-gacha",
      group: "templates",
      title: t("gx.card.h"),
      subtitle: t("home.gachaCardD"),
      badge: "CC0 UI",
      href: url("/templates/gacha/"),
      keywords: "gacha lucky wheel loot box pity rates 扭蛋 抽卡 转盘 保底 ガチャ 가챠 ruleta",
      featured: true,
    },
    {
      id: "tpl-save",
      group: "templates",
      title: t("sv.hero.h1"),
      subtitle: t("sv.hero.lede"),
      badge: "CC0 UI",
      href: url("/templates/save-load/"),
      keywords: "save load slot journal codex 存档 读档 セーブ 세이브 guardar",
      featured: true,
    },
    {
      id: "tpl-settlement",
      group: "templates",
      title: t("se.hero.h1"),
      subtitle: t("se.hero.lede"),
      badge: "CC0 UI",
      href: url("/templates/settlement/"),
      keywords: "stage results victory defeat settlement grade 关卡结算 胜利 失败 リザルト 스테이지",
    },
    {
      id: "tpl-all",
      group: "templates",
      title: t("nav.templates"),
      subtitle: t("home.entryTplD"),
      badge: "CC0",
      href: url("/templates/"),
      keywords: "templates ui gacha save settlement 游戏模板 テンプレート 템플릿 plantillas",
    },
    {
      id: "assets",
      group: "templates",
      title: t("nav.assets"),
      subtitle: t("r2.assetsD"),
      badge: t("nav.assets"),
      href: url("/free-assets/"),
      keywords: "free assets sprites 3d models glb cc0 免费素材 素材 에셋 recursos",
      featured: true,
    },
    {
      id: "free-icons",
      group: "templates",
      title: t("nav.freeIcons"),
      subtitle: t("fi.lede"),
      badge: "12 Packs",
      href: url("/free-icons/"),
      keywords: "icons svg pixel icons lucide game-icons kenney 图标 アイコン 아이콘 iconos",
    },
    {
      id: "free-resources",
      group: "templates",
      title: t("fr.h1"),
      subtitle: t("fr.lede"),
      badge: "Directory",
      href: url("/free-resources/"),
      keywords: "more free assets kenney quaternius polyhaven 资源 目录 リソース",
    },
  ];

  const tools: SearchItem[] = [
    { id: "tools", group: "tools", title: t("r2.toolsH"), subtitle: t("r2.toolsD"),
      badge: t("nav.tools"), href: url("/tools/"), keywords: "browser tools 工具" },
    {
      id: "tool-editor",
      group: "tools",
      title: t("nav.editor"),
      subtitle: t("home.fxCardD"),
      badge: "PNG / GIF / WAV",
      href: url("/editor/?fx=fire/fireball"),
      keywords: "effects editor recolor export fireball 特效编辑器 换色 导出 エディター 에디터",
      featured: true,
    },
    {
      id: "tool-pixel",
      group: "tools",
      title: t("home.toolPa"),
      subtitle: t("home.toolPaD"),
      badge: "Local",
      href: url("/image-to-pixel-art/"),
      keywords: "image to pixel art converter dither lospec palette 图片转像素画 像素化 ドット 픽셀화",
      featured: true,
    },
    {
      id: "tool-normal",
      group: "tools",
      title: t("home.toolNm"),
      subtitle: t("home.toolNmD"),
      badge: "Sobel 2D",
      href: url("/normal-map/"),
      keywords: "normal map generator lighting sobel 2d sprite 法线贴图 法線 노멀 맵",
      featured: true,
    },
    {
      id: "tool-upscale",
      group: "tools",
      title: t("home.toolUp"),
      subtitle: t("home.toolUpD"),
      badge: "2x–8x xBR",
      href: url("/pixel-art-upscaler/"),
      keywords: "pixel art upscaler scale2x xbr nearest 像素画放大 アップスケーラー 업스케일러",
    },
    {
      id: "tool-sheet",
      group: "tools",
      title: t("home.toolSh"),
      subtitle: t("home.toolShD"),
      badge: "GIF / ZIP / JSON",
      href: url("/sprite-sheet/"),
      keywords: "sprite sheet cutter gif maker slicer atlas 精灵表切割 切图 スプライトシート 스프라이트",
    },
    {
      id: "tool-textfit",
      group: "tools",
      title: t("nav.textFit"),
      subtitle: t("home.toolTextFitD"),
      badge: "5 Locales",
      href: url("/text-fit/"),
      keywords: "ui text fit localization overflow css 界面文案适配 文本溢出 テキスト 문구",
    },
    {
      id: "tool-uisounds",
      group: "tools",
      title: t("nav.uiSounds"),
      subtitle: t("home.toolUiSoundsD"),
      badge: "WAV / JSON",
      href: url("/audio-envelope/"),
      keywords: "ui sounds sfx click coin wav synth 界面音效 提示音 効果音 효과음 sonido",
    },
    {
      id: "tool-shake",
      group: "tools",
      title: t("nav.cameraShake"),
      subtitle: t("home.toolCameraShakeD"),
      badge: "Trauma Lab",
      href: url("/camera-shake/"),
      keywords: "camera shake screen trauma 镜头震动 震屏 カメラシェイク 카메라 흔들림",
    },
    {
      id: "tool-audioscenes",
      group: "tools",
      title: t("nav.audioScenes"),
      subtitle: t("home.toolAudioScenesD"),
      badge: "OGG",
      href: url("/audio-scenes/"),
      keywords: "audio scenes ogg sound effects 按场景 音效 効果音 효과음",
    },
    {
      id: "tool-weaponswitch",
      group: "tools",
      title: t("nav.weaponSwitch"),
      subtitle: t("home.toolWeaponSwitchD"),
      badge: "Timing Lab",
      href: url("/weapon-switch/"),
      keywords: "weapon switch timing interrupt buffer 武器切换 武器切り替え 무기 전환",
    },
    {
      id: "tool-reload",
      group: "tools",
      title: t("nav.reload"),
      subtitle: t("home.toolReloadD"),
      badge: "Timing Lab",
      href: url("/reload/"),
      keywords: "reload checkpoint cancel magazine 换弹 检查点 リロード 재장전 recarga",
    },
    {
      id: "tool-typewriter",
      group: "tools",
      title: t("nav.typewriter"),
      subtitle: t("home.toolTypewriterD"),
      badge: "Dialogue",
      href: url("/typewriter/"),
      keywords: "dialogue typewriter reveal pause 对话打字机 タイプライター 타자",
    },
  ];

  const featuredFx = new Set([
    "fire/fireball",
    "melee/slash-arc",
    "explosions/pixel-boom",
    "lightning/bolt-strike",
    "ice/frost-nova",
    "moves/dash-strike",
  ]);

  const fx: SearchItem[] = FX_ROWS.map(([id, name, cat, tags]) => {
    const localized = fxName({ id, name });
    const catLabel = t(`cat.${cat}`);
    return {
      id: `fx:${id}`,
      group: "fx",
      title: localized,
      subtitle: localized !== name ? `${name} · ${catLabel}` : catLabel,
      badge: catLabel,
      href: url(`/editor/?fx=${encodeURIComponent(id)}#${encodeURIComponent(cat)}`),
      keywords: `${id} ${name} ${localized} ${cat} ${catLabel} ${tags}`.toLowerCase(),
      featured: featuredFx.has(id),
    };
  });

  return [...feel, ...templates, ...tools, ...fx];
}

let overlay: HTMLElement | null = null;
let lastFocus: HTMLElement | null = null;
let items: SearchItem[] = [];
let visible: SearchItem[] = [];
let activeIdx = 0;

function esc(s: string): string {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function groupLabel(g: SearchItem["group"]): string {
  if (g === "feel") return t("cmdk.groupFeel");
  if (g === "templates") return t("cmdk.groupTemplates");
  if (g === "tools") return t("cmdk.groupTools");
  return t("cmdk.groupFx");
}

function scoreItem(item: SearchItem, terms: string[]): number {
  const titleL = item.title.toLowerCase();
  const hay = `${titleL} ${item.subtitle.toLowerCase()} ${item.keywords}`;
  for (const term of terms) {
    if (!hay.includes(term)) return -1;
  }
  let score = 0;
  const full = terms.join(" ");
  if (titleL === full) score += 100;
  else if (titleL.startsWith(full)) score += 60;
  else if (titleL.includes(full)) score += 35;
  if (item.group !== "fx") score += 12;
  if (item.featured) score += 6;
  return score;
}

function renderList(query: string): void {
  if (!overlay) return;
  const listEl = overlay.querySelector<HTMLElement>(".cmdk-list")!;
  const q = query.trim().toLowerCase();

  if (!q) {
    visible = items.filter((it) => it.featured);
  } else {
    const terms = q.split(/\s+/).filter(Boolean);
    const scored: { item: SearchItem; score: number }[] = [];
    for (const item of items) {
      const s = scoreItem(item, terms);
      if (s >= 0) scored.push({ item, score: s });
    }
    scored.sort((a, b) => b.score - a.score);
    visible = scored.slice(0, 28).map((x) => x.item);
  }

  activeIdx = 0;

  if (!visible.length) {
    listEl.innerHTML = `<div class="cmdk-empty">${esc(t("cmdk.empty"))}</div>`;
    return;
  }

  const order: SearchItem["group"][] = ["fx", "feel", "templates", "tools"];
  const ordered: SearchItem[] = [];
  let html = "";
  let idx = 0;

  for (const g of order) {
    const bucket = visible.filter((it) => it.group === g);
    if (!bucket.length) continue;
    html += `<div class="cmdk-group-title">${esc(groupLabel(g))}</div>`;
    for (const item of bucket) {
      ordered.push(item);
      const isCur = idx === activeIdx;
      html += `<a class="cmdk-item${isCur ? " is-active" : ""}" href="${esc(item.href)}" data-idx="${idx}" role="option" aria-selected="${isCur}">
        <span class="cmdk-item-main">
          <span class="cmdk-item-title">${esc(item.title)}</span>
          <span class="cmdk-item-sub">${esc(item.subtitle)}</span>
        </span>
        <span class="cmdk-item-badge">${esc(item.badge)}</span>
      </a>`;
      idx++;
    }
  }
  visible = ordered;
  listEl.innerHTML = html;
}

function setActive(next: number): void {
  if (!overlay || !visible.length) return;
  activeIdx = (next + visible.length) % visible.length;
  const rows = overlay.querySelectorAll<HTMLAnchorElement>(".cmdk-item");
  rows.forEach((row, i) => {
    const on = i === activeIdx;
    row.classList.toggle("is-active", on);
    row.setAttribute("aria-selected", String(on));
    if (on) row.scrollIntoView({ block: "nearest" });
  });
}

function ensureModal(): HTMLElement {
  if (overlay) return overlay;
  const el = document.createElement("div");
  el.id = "pixjuice-cmdk";
  el.className = "cmdk-backdrop";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.hidden = true;
  el.innerHTML = `<div class="cmdk-panel">
    <div class="cmdk-head">
      <svg class="cmdk-ico" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4 4"/></svg>
      <input class="cmdk-input" type="search" autocomplete="off" spellcheck="false" />
      <button class="cmdk-esc" type="button" aria-label="Close">Esc</button>
    </div>
    <div class="cmdk-list" role="listbox"></div>
    <div class="cmdk-foot">
      <span><kbd>↑</kbd><kbd>↓</kbd> <em data-cmdk="move"></em></span>
      <span><kbd>↵</kbd> <em data-cmdk="open"></em></span>
      <span><kbd>Esc</kbd> <em data-cmdk="close"></em></span>
    </div>
  </div>`;

  el.addEventListener("click", (e) => {
    if (e.target === el) closeQuickSearch();
  });

  const input = el.querySelector<HTMLInputElement>(".cmdk-input")!;
  const escBtn = el.querySelector<HTMLButtonElement>(".cmdk-esc")!;
  const list = el.querySelector<HTMLElement>(".cmdk-list")!;

  escBtn.addEventListener("click", closeQuickSearch);
  input.addEventListener("input", () => renderList(input.value));
  list.addEventListener("mousemove", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLAnchorElement>(".cmdk-item");
    if (!row) return;
    const idx = Number(row.dataset.idx);
    if (Number.isFinite(idx) && idx !== activeIdx) setActive(idx);
  });

  el.addEventListener("keydown", (e) => {
    const focusable = [...el.querySelectorAll<HTMLElement>("input, button, a[href]")];
    const focused = focusable.findIndex(element => element === document.activeElement);
    switch (searchKeyAction(e.key, focused, focusable.length, e.shiftKey)) {
      case "close":
        e.preventDefault();
        e.stopPropagation();
        closeQuickSearch();
        break;
      case "first-focus":
      case "last-focus":
        e.preventDefault();
        focusable[e.shiftKey ? focusable.length - 1 : 0].focus();
        break;
      case "next":
      case "previous":
        e.preventDefault();
        setActive(activeIdx + (e.key === "ArrowDown" ? 1 : -1));
        break;
      case "open": {
        const target = visible[activeIdx];
        if (!target) break;
        e.preventDefault();
        closeQuickSearch();
        location.assign(target.href);
        break;
      }
    }
  });

  document.body.appendChild(el);
  overlay = el;
  return el;
}

export function openQuickSearch(): void {
  const el = ensureModal();
  if (!el.hidden) {
    el.querySelector<HTMLInputElement>(".cmdk-input")?.focus();
    return;
  }
  lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  items = buildItems();
  el.setAttribute("aria-label", t("cmdk.aria"));
  const input = el.querySelector<HTMLInputElement>(".cmdk-input")!;
  input.placeholder = t("cmdk.placeholder");
  input.setAttribute("aria-label", t("cmdk.aria"));
  input.value = "";
  el.querySelector<HTMLElement>('[data-cmdk="move"]')!.textContent = t("cmdk.hintMove");
  el.querySelector<HTMLElement>('[data-cmdk="open"]')!.textContent = t("cmdk.hintOpen");
  el.querySelector<HTMLElement>('[data-cmdk="close"]')!.textContent = t("cmdk.hintClose");
  renderList("");
  el.hidden = false;
  document.documentElement.classList.add("cmdk-open");
  input.focus();
}

export function closeQuickSearch(): void {
  if (!overlay || overlay.hidden) return;
  overlay.hidden = true;
  document.documentElement.classList.remove("cmdk-open");
  if (lastFocus && lastFocus.isConnected) lastFocus.focus();
  lastFocus = null;
}
