import { contentStandards, technologyDisclosure } from './lib/content-standards.mjs';
import { commercialCopy, commercialPage, commercialTerms } from './lib/commercial.mjs';
import { mcpCopy } from "../src/lib/mcp-copy.mjs";
import { renderMcpPage, skillPath } from "./lib/mcp-page.mjs";
import { treeCopy } from "../src/tree-gen/copy.mjs";
import { treeGuides } from "../src/tree-gen/guides.mjs";
import { renderTreePage } from "./lib/tree-page.mjs";
import { copyTreeTextures } from "./lib/tree-textures.mjs";
import { seedRecipeControls, seedReloadControls } from "./lib/lab-initial-layout.mjs";
import { renderPageGuides } from "./lib/guide-sections.mjs";
import { renderFaqItems } from "./lib/guide-cards.mjs";
import { renderGeneratorGuide } from "./lib/vfx-generator-guide.mjs";
import { renderPropWorkbench } from "./lib/prop-workbench.mjs";
import { gameViewCopy } from "../src/data/game-view-copy.mjs";
import { escapeHtml as esc, loadSiteTranslation, prefixLocalizedHrefs, readDictionary } from "./lib/site-copy.mjs";
import { prepareHomeMedia } from "./lib/home-media.mjs";
import { renderHome } from "./lib/home-page.mjs";
import { assetGuidePaths, loadAssetGuides, renderAssetGuide } from "./lib/asset-guides.mjs";
import { buildAssetDownloads, dungeonProducts } from "./lib/asset-products.mjs";
import { renderPropPairs } from "./lib/prop-pairs.mjs";
import { renderPixelReady } from "./lib/prop-ready.mjs";
import { renderDungeonPropPage, renderPropGuide } from "./lib/dungeon-prop-page.mjs";
import { propCopy } from "../src/data/dungeon-prop-copy.mjs";
import { catalogFilterGate, renderCatalog, templateFile } from "./lib/r2-catalog.mjs";
import { buildSfxDownloads, readSfxLibrary, realisticSfxPath, renderSfxPage, sfxCategoryGuide, sfxCategoryPaths, sfxPath, sfxRealisticGuide } from "./lib/sfx-library.mjs";
import { readUiKitLibrary, renderUiKitPage, uiKitPath } from "./lib/ui-kit-page.mjs";
import { uiKitItemName } from "../src/data/ui-kit-copy.mjs";
import { soundCategories, soundName } from "../src/data/sfx-copy.mjs";
import { writeTemplateDownloads } from "./lib/r2-downloads.mjs";
import { effects as fxMods } from "pixelfx/fx/index";
import { GUIDE_REDIRECTS } from "./preview-routing.mjs";
import { guidePaths, loadGuides, renderGuide, renderGuideLinks, renderTutorial, tutorialPaths } from "./lib/r3-guides.mjs";
import { AD_BOOTSTRAP } from "./lib/site-head.mjs";
import { SITE_URL as SITE } from "../src/lib/site-origin.mjs";
// Produce crawlable static pages in five languages after Vite, without runtime SSR.
import {cp,readFile,writeFile,mkdir,unlink} from 'node:fs/promises';
import {join} from 'node:path';
const outDir=process.env.PIXJUICE_OUTDIR || 'dist';
const langs=['en','zh','ja','ko','es'];
await copyTreeTextures(outDir);
const seo=JSON.parse(await readFile('src/templates/seo.json','utf8'));
const translate = await loadSiteTranslation(langs);
const { renderSiteFooter } = await readDictionary('src/lib/site-footer.ts');
const { renderSiteHeader, SITE_LOCALES, TOOL_GROUPS } = await readDictionary('src/lib/site-header.ts');
const sandbox = await readDictionary('src/feel/sandbox-params.ts');
const { LAYERS, renderSandboxControls, statusParts } = await readDictionary('src/feel/sandbox-controls.ts');
const guides = Object.fromEntries(await Promise.all(langs.map(async lang => [lang, await loadGuides(lang)])));
const assetGuides = Object.fromEntries(await Promise.all(langs.map(async lang => [lang, await loadAssetGuides(lang)])));
const sfxCategories = new Map(sfxCategoryPaths.map((path, i) => [path, soundCategories[i]]));
for (const lang of langs) {
  for (const [path, category] of sfxCategories) {
    const guide = sfxCategoryGuide(lang, category, assetGuides[lang].get(sfxPath));
    assetGuides[lang].set(path, guide);
  }
  assetGuides[lang].set(realisticSfxPath, sfxRealisticGuide(lang, assetGuides[lang].get(sfxPath)));
}
const names = Object.fromEntries(await Promise.all(langs.filter(lang => lang !== "en").map(async lang =>
  [lang, JSON.parse(await readFile(`src/lib/locales/fx-${lang}.json`, "utf8"))])));
const { vfxText }=await readDictionary('src/vfx-gen/copy.ts');
const { guides: vfxGuides }=await readDictionary('src/vfx-gen/guide.ts');
const motion=await readDictionary('src/feel/motion/model.ts');
const reloadModel=await readDictionary('src/lib/reload/params.ts');
const { damageCode }=await readDictionary('src/feel/motion/damage-code.ts');
const { dashCode }=await readDictionary('src/feel/motion/dash-code.ts');
const { renderMotionControls }=await readDictionary('src/feel/motion/controls.ts');
const strip=s=>s.replace(/<[^>]*>/g,'');
const manifest=JSON.parse(await readFile('public/free-assets/manifest.json','utf8'));
const { isPublicListing }=await readDictionary('src/lib/assets/manifest.ts');
const audio=JSON.parse(await readFile('public/audio-scenes/catalog.json','utf8'));
const dungeon = dungeonProducts(manifest.assets, isPublicListing);
const downloads = await buildAssetDownloads(outDir, dungeon, audio);
const homeCopy = Object.fromEntries(await Promise.all(langs.map(async lang =>
  [lang, (await import(`../src/data/home/${lang}.mjs`)).default])));
const sfx = await readSfxLibrary();
const sfxPacks = await buildSfxDownloads(outDir, sfx);
const uiKit = await readUiKitLibrary();
await prepareHomeMedia(outDir, downloads, fxMods);
const guideLinkAnchors = {
  'effects/': '<div class="effects-shell"',
  'game-feel/': '<section class="gf-related"',
};
const r2Pages = {
  'free-assets/': ['assetsH','assetsD'],
  'tools/': ['toolsH','toolsD'],
  'damage-numbers/': ['damageH','damageD'],
  'dash-ghost/': ['dashH','dashD'],
  'templates/upgrade-draft/': ['draftH','draftD'],
  'templates/': ['templateH','templateD'],
  'game-feel/': ['feelH','feelD'],
};
const products=[...new Set(manifest.assets.map(a=>a.product_id).filter(Boolean))];
const COMPLIANCE_PATHS=['about/','privacy/','terms/','contact/','pricing/','refund/'];
// Appended to the existing privacy text; no consent-management interface is implied.
const advertisingDisclosure = {
  en: ['Third-Party Advertising Cookies & Consent Withdrawal', 'Google and third-party advertisers may use cookies or local identifiers to deliver or measure ads. Manage Google ad personalization in <a href="https://adssettings.google.com">Google Ads Settings</a>. To withdraw consent or stop ad requests on this site, use <a href="/privacy/?noads=1">the no-ads preference</a>, enable Global Privacy Control.'],
  zh: ['第三方广告 Cookie 与撤回同意', 'Google 和第三方广告商可能使用 Cookie 或本地标识符投放或衡量广告。您可以在 <a href="https://adssettings.google.com">Google 广告设置</a>中管理广告个性化。如需撤回同意或停止本站广告请求，可使用<a href="/zh/privacy/?noads=1">不显示广告的偏好设置</a>、启用全球隐私控制（Global Privacy Control）。'],
  ja: ['第三者の広告 Cookie と同意の撤回', 'Google および第三者の広告事業者は、広告の配信や効果測定に Cookie やローカル識別子を使用する場合があります。広告のパーソナライズは <a href="https://adssettings.google.com">Google 広告設定</a>で管理できます。同意の撤回や本サイトの広告リクエストの停止には、<a href="/ja/privacy/?noads=1">広告を表示しない設定</a>、Global Privacy Control の有効化をご利用ください。'],
  ko: ['제3자 광고 쿠키 및 동의 철회', 'Google과 제3자 광고주는 광고를 게재하거나 효과를 측정하기 위해 쿠키 또는 로컬 식별자를 사용할 수 있습니다. <a href="https://adssettings.google.com">Google 광고 설정</a>에서 맞춤 광고를 관리할 수 있습니다. 동의를 철회하거나 이 사이트의 광고 요청을 중지하려면 <a href="/ko/privacy/?noads=1">광고 표시 안 함 설정</a>을 사용하거나 Global Privacy Control을 켜세요.'],
  es: ['Cookies publicitarias de terceros y retirada del consentimiento', 'Google y otros anunciantes pueden usar cookies o identificadores locales para mostrar anuncios o medir su eficacia. Gestiona la personalización en <a href="https://adssettings.google.com">Configuración de anuncios de Google</a>. Para retirar tu consentimiento o detener las solicitudes de anuncios de este sitio, usa la <a href="/es/privacy/?noads=1">preferencia sin anuncios</a>, activa Global Privacy Control.'],
};
const paths=['','effects/','credits/',...COMPLIANCE_PATHS,'mcp/',...guidePaths,'vfx-generator/','tree-generator/','editor/','text-fit/','audio-envelope/','camera-shake/','audio-scenes/','weapon-switch/','reload/','typewriter/','image-to-pixel-art/','normal-map/','pixel-art-upscaler/','sprite-sheet/','templates/','templates/gacha/','templates/save-load/','templates/settlement/','tools/','damage-numbers/','dash-ghost/','templates/upgrade-draft/','free-assets/',...assetGuidePaths,...sfxCategoryPaths,realisticSfxPath,'free-resources/','free-icons/','feel/','game-feel/','feel/hit/','feel/boss-hp/','feel/jump/','feel/move/','feel/camera/','feel/spring/',...manifest.assets.map(a=>`free-assets/${a.id}/`),...products.map(id=>`free-assets/${id}/`)];
const listedPaths=paths.filter(path=>{
  if(!path.startsWith('free-assets/')||path==='free-assets/'||assetGuidePaths.includes(path)||sfxCategories.has(path)||path===realisticSfxPath)return true;
  const id=path.slice('free-assets/'.length).replace(/\/$/,'');
  const asset=manifest.assets.find(a=>a.id===id);
  if(asset)return isPublicListing(asset);
  return manifest.assets.some(a=>a.product_id===id&&isPublicListing(a));
});
const url=(l,p)=>`${SITE}/${l==='en'?'':l+'/'}${p}`;

const TOOL_SEO = {
  'text-fit/': { title: 'title.textFit', desc: 'title.textFitDesc',
    copyAttr: 'data-copy', copy: (await readDictionary('src/text-fit/strings.ts')).COPY },
  'audio-envelope/': { title: 'title.uiSounds', desc: 'title.uiSoundsDesc',
    copyAttr: 'data-envelope', copy: (await readDictionary('src/lib/audio-envelope/strings.ts')).STRINGS },
  'camera-shake/': { title: 'title.cameraShake', desc: 'title.cameraShakeDesc',
    copyAttr: 'data-shake', copy: (await readDictionary('src/lib/camera-shake/strings.ts')).STRINGS },
  'audio-scenes/': { title: 'title.audioScenes', desc: 'title.audioScenesDesc',
    copyAttr: 'data-scenes', copy: (await readDictionary('src/lib/audio-scenes/strings.ts')).STRINGS },
  'weapon-switch/': {
    copyAttr: 'data-copy',
    copy: (await readDictionary('src/lib/weapon-switch/strings.ts')).COPY,
    title: 'title.weaponSwitch',
    desc: 'title.weaponSwitchDesc',
  },
  'reload/': {
    copyAttr: 'data-reload',
    copy: (await readDictionary('src/lib/reload/strings.ts')).STRINGS,
    title: 'title.reload',
    desc: 'title.reloadDesc',
  },
  'typewriter/': {
    copyAttr: 'data-typewriter',
    copy: (await readDictionary('src/lib/typewriter/strings.ts')).STRINGS,
    title: 'title.typewriter',
    desc: 'title.typewriterDesc',
  },
  'image-to-pixel-art/': { title: 'title.pa', desc: 'title.paDesc' },
  'normal-map/': { title: 'title.nm', desc: 'title.nmDesc' },
  'pixel-art-upscaler/': { title: 'title.up', desc: 'title.upDesc' },
  'vfx-generator/': { title: 'vfx.title', desc: 'vfx.description' },
  'sprite-sheet/': { title: 'title.sheet', desc: 'title.sheetDesc' },
  'editor/': { title: 'title.editor', desc: 'title.editorDesc' },
  'credits/': { title: 'title.credits', desc: 'r3.creditsDesc' },
  'about/': { title: 'title.about', desc: 'title.aboutDesc' },
  'privacy/': { title: 'title.privacy', desc: 'title.privacyDesc' },
  'terms/': { title: 'title.terms', desc: 'title.termsDesc' },
  'contact/': { title: 'title.contact', desc: 'title.contactDesc' },
};
// These tools print their own five-question FAQ from the locale strings, so only its
// JSON-LD is built here; the page must not gain a second, unrelated FAQ block on top.
const TOOL_FAQ = { 'image-to-pixel-art/': 'pa', 'sprite-sheet/': 'sheet', 'pixel-art-upscaler/': 'up', 'normal-map/': 'nm' };
const SOFTWARE_APP_PATHS = new Set([
  '', 'effects/', 'editor/', 'text-fit/', 'audio-envelope/', 'camera-shake/', 'audio-scenes/',
  'weapon-switch/', 'reload/', 'typewriter/', 'image-to-pixel-art/', 'normal-map/',
  'pixel-art-upscaler/', 'vfx-generator/', 'tree-generator/', 'sprite-sheet/', 'templates/', 'templates/gacha/',
  'templates/save-load/', 'templates/settlement/', 'feel/', 'feel/hit/', 'feel/boss-hp/',
  'feel/jump/', 'feel/move/', 'feel/camera/', 'feel/spring/', 'game-feel/',
]);
function insertBeforeLastFooter(html, snippet) {
  if (!snippet) return html;
  const idx = html.lastIndexOf('<footer');
  if (idx === -1) return html;
  return html.slice(0, idx) + snippet + html.slice(idx);
}

function injectIntoLastFooter(html, snippet) {
  if (!snippet || html.includes('data-site-footer="true"')) return html;
  const idx = html.lastIndexOf('</footer>');
  if (idx === -1) return html;
  return html.slice(0, idx) + '\n  ' + snippet + '\n  ' + html.slice(idx);
}

const noindexUrls=new Set();
const guideShellPath = join(outDir, "r3-guide.html");
const guideShell = await readFile(guideShellPath, "utf8");
const sfxShell = await readFile(join(outDir, sfxPath, "index.html"), "utf8");
await unlink(guideShellPath);
for(const path of paths) {
 const isGuide = guidePaths.includes(path);
 const soundCategory = sfxCategories.get(path);
 const isRealisticSfx = path === realisticSfxPath;
 const isSfx = path === sfxPath || soundCategory || isRealisticSfx;
 const isUiKit = path === uiKitPath;
 const original=isGuide ? guideShell : isSfx ? sfxShell : await readFile(join(outDir,path,'index.html'),'utf8');
 const tool=TOOL_SEO[path];
 const isCompliance=COMPLIANCE_PATHS.includes(path);
 for(const lang of langs) {
  const guide = guides[lang].get(path);
  const assetGuide = assetGuides[lang].get(path);
  const treePage = path === 'tree-generator/';
  const generatorGuide = path === 'vfx-generator/' ? vfxGuides[lang] : undefined;
  const d=seo[lang],key=path==='templates/gacha/'?'gx':path==='templates/save-load/'?'sv':path==='templates/settlement/'?'se':path==='templates/'?'tplIndex':path==='free-resources/'?'fr':path==='free-icons/'?'fi':path==='game-feel/'?'gf':path==='feel/'?'feelIndex':path==='feel/hit/'?'feelHit':path==='feel/boss-hp/'?'feelBoss':path==='feel/jump/'?'jump':path==='feel/move/'?'move':path==='feel/camera/'?'camera':path==='feel/spring/'?'spring':path==='effects/'?'effects':tool?.copy?'lab':'fa';
  const asset=manifest.assets.find(a=>path===`free-assets/${a.id}/`) || manifest.assets.find(a=>path===`free-assets/${a.product_id}/`);
  const hasWorkbench = asset?.game_views && (asset.icon || path === 'free-assets/chest-wood/');
  const styleKey={realistic:'tpl.skin.realistic',stylized:'tpl.skin.stylized','clean-low-poly':'tpl.skin.lowpoly','pixel-art':'tpl.skin.pixel'};
  const name=asset?(asset.product_id === "chest-wood"?[translate(lang,'v3.product'),...(path===`free-assets/${asset.product_id}/`?[]:[translate(lang,styleKey[asset.style_tier]),translate(lang,'v3.'+asset.palette),translate(lang,'v3.'+asset.state)])].join(' · '):(asset.name[lang]||asset.name.en)):null;
  let title=asset?`${name} — ${d.assetTitle}`:translate(lang,['gx','sv','se'].includes(key)?key+'.hero.h1':key+'.h1');
  if (lang === "en" && key === "gx") title = "Gacha System Template & Loot Box UI — Spin Wheel Game Template";
  if (lang === "en" && key === "sv") title = "Save Load System UI — Game Save Menu Template";
  if (lang === "en" && key === "se") title = "Stage Results UI Template — Game Victory and Defeat Screen";
  if (key === "tplIndex") title = translate(lang, "title.templates");
  let desc=hasWorkbench?`${name} — ${gameViewCopy[lang].summary}`:asset?.icon?`${name} — ${propCopy[lang].intro}`:asset?`${name} — ${d.assetDesc}`:strip(translate(lang,['gx','sv','se'].includes(key)?key+'.hero.lede':key+'.lede'));
  if (key === "tplIndex") desc = translate(lang, "home.entryTplD");
  if(path==='') ({ title, description: desc } = homeCopy[lang]);
  if(key==='effects'){title=translate(lang,'title.effects');desc=translate(lang,'title.effectsDesc');}
  if(key==='gf'){title=translate(lang,'title.gameFeel');desc=translate(lang,'title.gameFeelDesc');}
  if(key==='fi'){title=translate(lang,'title.freeIcons');desc=translate(lang,'title.freeIconsDesc');}
  if(TOOL_SEO[path]){
    title=translate(lang,TOOL_SEO[path].title);
    if(path==='audio-scenes/') title+=' — PixelArtVFX';
    if(TOOL_SEO[path].desc) desc=strip(translate(lang,TOOL_SEO[path].desc));
    if(path==='weapon-switch/' || path==='reload/') {
      title=tool.copy[lang].title+' — PixelArtVFX';
      desc=strip(tool.copy[lang].lede);
    }
    if(path==='typewriter/') {
      title=tool.copy[lang].title+' — PixelArtVFX';
      desc=strip(tool.copy[lang].lede);
    }
  }
  if (r2Pages[path]) {
    title=translate(lang,'r2.'+r2Pages[path][0]);
    desc=translate(lang,'r2.'+r2Pages[path][1]);
    if(key==='gf') title+=' – PixelArtVFX';
  }
  if (isGuide || assetGuide) ({ title, description: desc } = guide ?? assetGuide);
  if(treePage){
    title=treeCopy[lang].title+' — PixelArtVFX';
    desc=treeCopy[lang].intro;
  }
  if (path==='mcp/') ({ title, description: desc } = mcpCopy[lang]);
  if (path === 'pricing/' || path === 'refund/') { title = commercialCopy[lang][path.slice(0,-1)] + ' — PixelArtVFX'; desc = commercialCopy[lang].notice; }
  let html=original.replace('<html lang="en">',`<html lang="${lang}">`);
  if (path === 'privacy/') {
    const paidPack = {
      zh: ['付费套装结账与订单恢复', 'Waffo 负责处理付款。我们在 Cloudflare D1 中保留购买邮箱、订单及交易记录，用于验证购买、恢复下载和处理退款。有效期为两小时的 Cookie 可在结账后帮助同一浏览器恢复订单。如需了解保留期限或申请删除，请联系'],
      ja: ['有料パックの決済と注文の復元', '決済は Waffo が処理します。購入確認、ダウンロードの復元、返金対応のため、購入者のメールアドレス、注文・取引記録を Cloudflare D1 に保管します。決済後は有効期限が2時間の Cookie で同じブラウザーから注文を復元できます。保管期間のお問い合わせや削除のご依頼は次の宛先までご連絡ください。'],
      ko: ['유료 팩 결제 및 주문 복구', 'Waffo가 결제를 처리합니다. 구매 확인, 다운로드 복구 및 환불 처리를 위해 구매자 이메일과 주문 및 거래 기록을 Cloudflare D1에 보관합니다. 결제 후 2시간 동안 유효한 쿠키로 같은 브라우저에서 주문을 복구할 수 있습니다. 보관 기간 문의 및 삭제 요청은 다음 주소로 보내 주세요.'],
      es: ['Pago de paquetes y recuperación de pedidos', 'Waffo procesa los pagos. Conservamos el correo del comprador y los registros de pedidos y transacciones en Cloudflare D1 para verificar compras, recuperar descargas y gestionar reembolsos. Una cookie de dos horas permite recuperar el pedido en el mismo navegador. Para consultar el plazo de conservación o solicitar la eliminación de datos, escribe a'],
    }[lang];
    if (paidPack) html = html.replace(/<section id="paid-pack">[\s\S]*?<\/section>/, `<section id="paid-pack"><h2>${paidPack[0]}</h2><p>${paidPack[1]} <a href="mailto:support@pixelartvfx.com">support@pixelartvfx.com</a></p></section>`);
  }
  if(path==='mcp/') html=html.replace('data-mcp-page></main>',()=>`data-mcp-page>${renderMcpPage(lang)}</main>`);
  if(treePage) html=html.replace('data-tree-page></main>',()=>`data-tree-page>${renderTreePage(lang,key=>translate(lang,key),d.faq)}</main>`);
  if (path === 'free-assets/' || path === 'free-assets/props/') {
    html=html.replace('<main class="catalog-page">', opening => opening+catalogFilterGate);
  }
  html=html.replace(/<div data-catalog="([^"]+)"><\/div>/g, (_,kind) =>
    renderCatalog(kind,{ lang, lookup:translate, esc, products:dungeon, downloads, groups:TOOL_GROUPS, sfxPacks, uiKit }));
  if (path === "") html = html.replace('<main class="home-page" data-home-content></main>', () =>
    `<main class="home-page">${renderHome({
      lang, copy: homeCopy[lang], esc, translate, products: dungeon, downloads, sfx,
      tools: TOOL_GROUPS, faqHeading: d.faq,
    })}</main>`);
  if(path==='damage-numbers/' || path==='dash-ghost/'){
    const isDamage=path==='damage-numbers/';
    const mode=isDamage?'damage':'dash';
    const model=isDamage?motion.damagePresets.default:motion.dashPresets.default;
    const specs=isDamage?motion.damageSliders:motion.dashSliders;
    const {presets, sliders}=renderMotionControls(mode,specs,model,key=>translate(lang,key));
    const code=isDamage?damageCode(model,'godot'):dashCode(model,'godot');
    html=html.replace('data-presets></div>',()=>`data-presets>${presets}</div>`)
      .replace('data-controls></div>',()=>`data-controls>${sliders}</div>`)
      .replace('data-snippet></code>',()=>`data-snippet>${esc(code)}</code>`);
  }
  if(path==='templates/upgrade-draft/'){
    const file=templateFile('upgrade-draft',lang);
    html=html.replace(' data-draft-frame',' src="'+file+'" data-draft-frame')
      .replace(' data-draft-download',' href="'+file+'" data-draft-download');
  }
  if(lang==='zh') html=html.replaceAll('/previews/en/','/previews/zh/');
  else html=html.replaceAll('/previews/zh/','/previews/en/');
  // Translate static text and rich text (the same data keys the browser uses).
  if (path === 'pricing/' || path === 'refund/') html=html.replace(/<main class="prose compliance-prose">[\s\S]*?<\/main>/, commercialPage(lang, path));
  if (path === 'terms/') html=html.replace('</main>', commercialTerms(lang) + contentStandards(lang) + '</main>');
  if (['about/', 'pricing/', 'terms/', 'pixel-art-upscaler/'].includes(path)) html=html.replace('</main>', technologyDisclosure(lang) + '</main>');
  html=html.replace(/<([a-z][\w-]*)\b([^>]*\bdata-i18n(?:-html)?="([^"]+)"[^>]*)>[\s\S]*?<\/\1>/gi,(all,tag,attrs,k)=>`<${tag}${attrs}>${attrs.includes('data-i18n-html=')?translate(lang,k):esc(translate(lang,k))}</${tag}>`);
  html=html.replace(/aria-label="[^"]*" data-i18n-aria="([^"]+)"/g, (all,k)=>`aria-label="${esc(translate(lang,k))}" data-i18n-aria="${k}"`);
  // per-locale link targets (an effect's landing page exists in en + zh only; other locales point at the localized editor)
  html=html.replace(/href="[^"]*" data-i18n-href="([^"]+)"/g, (all,k)=>`href="${esc(translate(lang,k))}" data-i18n-href="${k}"`);
  html=html.replace(/alt="[^"]*" data-i18n-alt="([^"]+)"/g, (all,k)=>`alt="${esc(translate(lang,k))}" data-i18n-alt="${k}"`);
  if(tool?.copy){
    const marked=new RegExp(`<([a-z][\\w-]*)\\b([^>]*\\b${tool.copyAttr}="([^"]+)"[^>]*)>[^<]*<\\/\\1>`,'gi');
    if(path==='typewriter/'){
      const { format }=new Intl.NumberFormat(lang);
      const notes={
        inputLimits: { graphemes: format(600), units: format(4096) },
        timing: { short: ',;:，；：、', sentence: '.?!…。？！' },
        shareLimits: { token: format(1800), url: format(2048) },
      };
      html=html.replace(marked,(all,tag,attrs,k)=>{
        const copy=tool.copy[lang][k];
        const values=notes[k];
        const localized=values ? copy.replace(/\{(\w+)\}/g,(placeholder,key)=>values[key]??placeholder) : copy;
        return `<${tag}${attrs}>${esc(localized)}</${tag}>`;
      });
    } else {
      html=html.replace(marked,(all,tag,attrs,k)=>`<${tag}${attrs}>${esc(tool.copy[lang][k])}</${tag}>`);
    }
  }
  title += isGuide || assetGuide || path==='' || key==='effects' || key==='gf' || TOOL_SEO[path] || /PixelArtVFX/i.test(title) ? '' : ' – PixelArtVFX';
  const imagePath=html.match(/<meta property="og:image" content="https:\/\/pixelartvfx\.com([^"]+)"/)?.[1] ?? '/og.png';
  const image=SITE+imagePath;
  html=html.replace(/<title>[\s\S]*?<\/title>/,`<title>${esc(title)}</title>`)
   .replace(/(<meta name="description" content=")[^"]*(")/,`$1${esc(desc)}$2`)
   .replace(/<meta\b(?=[^>]*\s(?:name|property)="(?:og:(?:title|description|image|url|site_name)|twitter:(?:card|title|description|image|url))")[^>]*>\s*/gi,'')
   .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g,'')
   .replace(/<link\b(?=[^>]*\srel="canonical")[^>]*>|<link\b(?=[^>]*\srel="alternate")(?=[^>]*\shreflang=")[^>]*>/gi,'');
  const toolFaq=TOOL_FAQ[path];
  const toolQuestions=toolFaq?[1,2,3,4,5].map(n=>{
    const q=translate(lang,`${toolFaq}.faq${n}q`),a=translate(lang,`${toolFaq}.faq${n}a`);
    if(!q||!a||q===`${toolFaq}.faq${n}q`||a===`${toolFaq}.faq${n}a`)throw new Error(`Missing tool FAQ: ${lang}/${toolFaq}.faq${n}`);
    return [strip(q).trim(),strip(a).trim()];
  }):[];
  const questions=(path==='mcp/' ? [] : null) ?? (treePage ? treeGuides[lang].faq : null) ?? assetGuide?.faq ?? generatorGuide?.faq ?? (asset?.icon ? [[`${name} — ${translate(lang,'v3.license')}`,d.assetA],[propCopy[lang].formats,propCopy[lang].formatAnswer]] : null) ?? guide?.faq ?? (isCompliance||(r2Pages[path]&&!['game-feel/','templates/'].includes(path))?[]:path===''?homeCopy[lang].faq:key==='se'?[[translate(lang,'se.faq.q'),translate(lang,'se.faq.a')],[d.q1,d.a1]]:key==='tplIndex'?[[d.q1,d.a1],[d.q2,d.a2]]:key==='lab'||key==='jump'||key==='move'||key==='camera'||key==='spring'||key==='effects'?[]:asset?[[`${name} — ${translate(lang,'v3.license')}`,d.assetA]]:(key==='fr'||key==='fi')?[[translate(lang,key+'.q'),translate(lang,key+'.a')]]:key==='feelIndex'||key==='feelHit'?[[translate(lang,'feel.faq1q'),translate(lang,'feel.faq1a')],[translate(lang,'feel.faq2q'),translate(lang,'feel.faq2a')],[translate(lang,'feel.faq3q'),translate(lang,'feel.faq3a')]]:key==='gf'?[[translate(lang,'gf.faq1q'),translate(lang,'gf.faq1a')],[translate(lang,'gf.faq2q'),translate(lang,'gf.faq2a')],[translate(lang,'gf.faq3q'),translate(lang,'gf.faq3a')],[translate(lang,'gf.faq4q'),translate(lang,'gf.faq4a')],[translate(lang,'gf.faq5q'),translate(lang,'gf.faq5a')],[translate(lang,'gf.faq6q'),translate(lang,'gf.faq6a')],[translate(lang,'gf.faq7q'),translate(lang,'gf.faq7a')]]:key==='feelBoss'?[[translate(lang,'boss.faq1q'),translate(lang,'boss.faq1a')],[translate(lang,'boss.faq2q'),translate(lang,'boss.faq2a')],[translate(lang,'boss.faq3q'),translate(lang,'boss.faq3a')]]:TOOL_SEO[path]?toolQuestions:key==='fa'?[[d.assetQ,d.assetA]]:[[d.q1,d.a1],[d.q2,d.a2],[d.q3,d.a3]]);
  const json=[{'@context':'https://schema.org','@type':path===''||assetGuide||key==='fr'||key==='fi'||['free-assets/','tools/'].includes(path)?'CollectionPage':isGuide?'Article':'CreativeWork',name:title,description:desc,url:url(lang,path),inLanguage:lang,isAccessibleForFree:true,license:asset?.license.file?`${SITE}/free-assets/${asset.license.file}`:undefined}];
  if(path==='') json.push({'@context':'https://schema.org','@type':'WebSite',name:'PixelArtVFX',url:url(lang,path),inLanguage:lang});
  if (path === '' && lang === 'en') {
    json.push({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'PixelArtVFX',
      url: SITE,
      sameAs: ['https://github.com/knowhyai/pixjuice'],
    });
  }
  if(SOFTWARE_APP_PATHS.has(path)) {
    json.push({
      '@context':'https://schema.org',
      '@type':'SoftwareApplication',
      name:path===''?'PixelArtVFX':title,
      description:desc,
      applicationCategory:'DeveloperApplication',
      operatingSystem:'Web Browser',
      url:url(lang,path),
      inLanguage:lang,
      isAccessibleForFree:true,
      offers:{'@type':'Offer',price:'0',priceCurrency:'USD'},
      publisher:{'@type':'Organization',name:'PixelArtVFX',url:`${SITE}/`},
    });
  }
  const t = key => translate(lang,key);
  html = renderPageGuides(html, path, lang, t);
  html = seedRecipeControls(html, path);
  if (path === "reload/") html = seedReloadControls(html, lang, tool.copy[lang], reloadModel);
  if (isGuide) {
    html = html.replace('<main class="catalog-page" data-vfx-guide></main>', () =>
      '<main class="catalog-page" data-vfx-guide>' + renderGuide(path, guide, {
        lang, t, esc, effects: fxMods, fxName: id => names[lang]?.[id]?.n ?? fxMods[id].meta.name,
      }) + '</main>');
    json.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        [t('nav.home'), url(lang,'')],
        [t('nav.effects'), url(lang,'effects/')],
        [title, url(lang,path)],
      ].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
    });
  } else if (tutorialPaths.includes(path)) {
    html = html.replace('</main>', () => renderTutorial(guide, esc, { lang }) + '</main>');
  }
  if (path in guideLinkAnchors) {
    const anchor = guideLinkAnchors[path];
    html = html.replace(anchor, () => renderGuideLinks(t, esc) + anchor);
  }
  if (generatorGuide) {
    html = html.replace('data-vfx-generator-guide></article>', () =>
      `data-vfx-generator-guide>${renderGeneratorGuide(generatorGuide)}<!-- generator-faq --></article>`);
    json.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        [t('nav.tools'), url(lang,'tools/')],
        [t('vfx.name'), url(lang,path)],
      ].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
    });
  }
  if (isSfx) {
    const sfxItems = isRealisticSfx
      ? sfx.items.filter(item => item.license === 'Apache-2.0')
      : sfx.items.filter(item => !soundCategory || item.cat === soundCategory);
    json[0].hasPart = sfxItems.map(item => ({
      '@type': 'AudioObject', name: soundName(lang, item.theme) + item.id.slice(item.theme.length),
      contentUrl: SITE + item.files.wav.url, encodingFormat: 'audio/wav', duration: `PT${item.dur}S`,
      license: item.license === 'Apache-2.0'
        ? 'https://www.apache.org/licenses/LICENSE-2.0'
        : 'https://creativecommons.org/publicdomain/zero/1.0/',
      isAccessibleForFree: true,
    }));
  }
  if (isUiKit) {
    json[0].hasPart = uiKit.items.map(item => ({
      '@type': 'ImageObject', name: uiKitItemName(lang, item.id),
      contentUrl: SITE + item.file, encodingFormat: 'image/png',
      width: item.width, height: item.height,
      license: 'https://creativecommons.org/publicdomain/zero/1.0/', isAccessibleForFree: true,
    }));
  }
  if (assetGuide) {
    html = isSfx
      ? renderSfxPage(html, { lang, guide: assetGuide, library: sfx, packs: sfxPacks, category: soundCategory, realisticOnly: isRealisticSfx, t })
      : isUiKit
        ? renderUiKitPage(html, { lang, guide: assetGuide, library: uiKit, t })
        : renderAssetGuide(html,assetGuide,path,t,esc,lang);
    json.push({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        [t('nav.home'), url(lang,'')],
        [t('nav.assets'), url(lang,'free-assets/')],
        ...(soundCategory || isRealisticSfx ? [[t('nav.sounds'), url(lang,sfxPath)]] : []),
        [assetGuide.heading, url(lang,path)],
      ].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
    });
  }
  if (path === 'audio-scenes/') {
    const copy = tool.copy[lang];
    const filters = audio.filters.map(({ id, scene }) => {
      const count = scene === null ? audio.items.length : audio.items.filter(clip => clip.filter_id === id).length;
      return `<button class="btn audio-filter" type="button" aria-controls="audio-library" aria-pressed="${id === "all"}" disabled><span>${esc(copy.filters[id])}</span><span class="audio-count">${count}</span></button>`;
    }).join('');
    html = html.replace('id="audio-filters" class="audio-filters" role="group"></div>', () =>
      `id="audio-filters" class="audio-filters" role="group" aria-label="${esc(copy.scenes)}">${filters}</div>`);
    html = html.replace('id="audio-results" class="audio-results" role="status"></p>', () =>
      `id="audio-results" class="audio-results" role="status">${esc(copy.loadingCatalog)}</p>`);
    html = html.replace('</main>', () =>
      `<p><a class="site-action" href="/free-assets/sounds/">${esc(t('nav.sounds'))} · CC0 OGG / WAV →</a></p></main>`);
  }
  if (path === 'free-icons/') {
    html = html.replace('</main>', () => `<p><a class="site-action" href="/free-assets/icons/">${esc(t('nav.icons'))} · CC0 PNG →</a></p></main>`);
  }
  if (hasWorkbench && !asset.icon) {
    html = html.replace(/<!-- chest-workbench:start -->[\s\S]*?<!-- chest-workbench:end -->/, () => renderPropWorkbench(asset, lang, esc));
  }
  if (asset?.icon) {
    html = html.replace(/<!-- prop:start -->[\s\S]*?<!-- prop:end -->/, () => renderDungeonPropPage(asset, lang, t, esc));
    html = html.replace('<span id="fa-crumb">asset</span>', `<span id="fa-crumb">${esc(name)}</span>`);
    json.push({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        [t('nav.home'), url(lang,'')],
        [t('nav.assets'), url(lang,'free-assets/')],
        [name, url(lang,path)],
      ].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
    });
  }
  if(questions.length) json.push({'@context':'https://schema.org','@type':'FAQPage',url:url(lang,path),inLanguage:lang,mainEntity:questions.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))});
  const unpublished=(asset? !isPublicListing(asset) && !(path===`free-assets/${asset.product_id}/` && manifest.assets.some(a=>a.product_id===asset.product_id&&isPublicListing(a))) : path.startsWith('free-assets/') && path!=='free-assets/' && !listedPaths.includes(path));
  const head=`${unpublished?'<meta name="robots" content="noindex, nofollow">\n':''}<meta property="og:url" content="${url(lang,path)}">
<meta property="og:site_name" content="PixelArtVFX">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(path === "" ? t("nav.tagline") : desc)}">
<meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">
<meta name="twitter:url" content="${url(lang,path)}">
<link rel="canonical" href="${url(lang,path)}">\n${langs.map(l=>`<link rel="alternate" hreflang="${l}" href="${url(l,path)}">`).join('\n')}\n<link rel="alternate" hreflang="x-default" href="${url('en',path)}">\n<script type="application/ld+json">${JSON.stringify(json).replaceAll('<','\\u003c')}</script>`;
  const homeLocale=path==='' && lang==='en' ? '<script src="/home-locale.js"></script>\n' : '';
  html=html.replace('<head>', '<head>\n'+homeLocale+AD_BOOTSTRAP).replace('</head>',head+'\n</head>');
  if(/<meta\b(?=[^>]*\sname="robots")(?=[^>]*\scontent="[^"]*\bnoindex\b)[^>]*>/i.test(html)) noindexUrls.add(url(lang,path));
  const faq=path !== "" && !treePage && questions.length && !toolFaq?`<section class="tpl-faq"${guide ? " data-r3-faq" : ""}><h2>${esc(d.faq)}</h2>${renderFaqItems(questions)}</section>\n`:'';
  if(generatorGuide) html=html.replace('<!-- generator-faq -->',()=>faq);
  else if(isGuide) html=html.replace('<!-- vfx-guide-faq -->',()=>faq);
  else if(assetGuide || key==='fi') html=html.replace('</main>',faq+'</main>');
  else html=insertBeforeLastFooter(html,faq);
  if(path==='game-feel/'){
    const t=(key,vars={})=>Object.entries(vars).reduce((value,[name,replacement])=>
      value.replaceAll(`{${name}}`,String(replacement)),translate(lang,key));
    for(const layer of LAYERS){
      const empty=`<div class="feel-layer-controls" data-gf-controls="${layer.id}"></div>`;
      const controls=renderSandboxControls(layer,sandbox.DEFAULT_PARAMS,t,sandbox);
      html=html.replace(empty,()=>empty.slice(0,-6)+controls+'</div>');
    }
    html=html.replace(/(id="gf-status" role="status") data-i18n="gf.statusIdle">[^<]*/,(_,attrs)=>
      attrs+'>'+esc(t('gf.statusReady',{parts:statusParts(sandbox.DEFAULT_PARAMS,t,sandbox.SANDBOX_SLIDERS)})));
  }
  if(lang!=='en') html=prefixLocalizedHrefs(html, lang);
  const catalogProp = asset && dungeon.find(prop => prop.id === (asset.product_id ?? asset.id));
  if (catalogProp && asset.product_id === 'chest-wood') {
    html = html.replace('<span id="fa-crumb">asset</span>', `<span id="fa-crumb">${esc(name)}</span>`);
  }
  if (catalogProp) {
    const archive = downloads.props.get(catalogProp.id);
    const pairs = renderPropPairs(catalogProp.id, lang, t, esc, sfx.items);
    const guide = asset.product_id === 'chest-wood' && path === "free-assets/chest-wood/" ? renderPropGuide(catalogProp, lang, esc) : '';
    // Every prop closes on the same pair of cards: the pixel quick grabs beside what it pairs with.
    const ready = asset.icon || asset.product_id === 'chest-wood' ? await renderPixelReady(catalogProp, lang, t, esc, archive) : '';
    html = html.replace('</main>', () => `${guide}<div class="prop-duo">${ready}${pairs}</div></main>`);
  }
  if (path === 'privacy/') {
    const [heading, paragraph] = advertisingDisclosure[lang];
    html = html.replace('</main>', `<h2>${heading}</h2><p>${paragraph}</p></main>`);
  }
  html=html.replace(/(<header class="head">)[\s\S]*?(<\/header>)/, (_,open,close)=>
    open+renderSiteHeader(lang, '/'+path, (key)=>translate(lang,key), SITE_LOCALES)+close);
  if(asset) html=html.replace(/(<h1 data-asset-heading(?: [^>]+)?>).*?(<\/h1>)/, (_,open,close)=>open+esc(name)+close);
  // Inject localized site footer (already carries locale-prefixed internal paths)
  html=injectIntoLastFooter(html, renderSiteFooter(lang, (key) => translate(lang, key)));
  const folder=join(outDir,lang==='en'?'':lang,path);
  await mkdir(folder,{recursive:true});await writeFile(join(folder,'index.html'),html);
 }
}
const notFoundPath=join(outDir,'404.html');
const notFound=await readFile(notFoundPath,'utf8').catch((error) => {
  if (error.code !== 'ENOENT') throw error;
  return null;
});
if(notFound) {
  const html=notFound.replace('<head>', '<head>\n'+AD_BOOTSTRAP)
    .replace(/(<header class="head">)[\s\S]*?(<\/header>)/, (_,open,close)=>
      open+renderSiteHeader('en','/404.html',(key)=>translate('en',key),SITE_LOCALES)+close);
  await writeFile(notFoundPath,injectIntoLastFooter(html,renderSiteFooter('en',(key)=>translate('en',key))));
}
// Keep existing tool URLs and add all language alternatives for the library.
let sitemap=await readFile('public/sitemap.xml','utf8');
sitemap=sitemap.replace(/<url>\s*<loc>([^<]+)<\/loc>[\s\S]*?<\/url>/g,(entry,loc)=>noindexUrls.has(loc)?'':entry);
// Every effect's landing page (English + 简体中文), stamped by scripts/gen-effect-pages.mjs.
const {LANDING_LANGS,effectSlug}=await import('./lib/effect-pages.mjs');
const effectUrls=Object.keys(fxMods).flatMap(id=>LANDING_LANGS.map(l=>url(l,`effects/${effectSlug(id)}/`)));
const localizedUrls=[...listedPaths.flatMap(p=>langs.map(l=>url(l,p))),...effectUrls].filter(loc=>!noindexUrls.has(loc)&&!sitemap.includes(`<loc>${loc}</loc>`));
sitemap=sitemap.replace('</urlset>',localizedUrls.map(loc=>`  <url><loc>${loc}</loc></url>`).join('\n')+'\n</urlset>');
await writeFile(join(outDir,'sitemap.xml'),sitemap);
const llms = await readFile('public/llms.txt','utf8');
const highlights = [...guidePaths, 'vfx-generator/', 'free-assets/', ...assetGuidePaths,...sfxCategoryPaths,realisticSfxPath,'tools/','damage-numbers/','dash-ghost/','templates/upgrade-draft/'];
const commercialLinks = langs.map(lang => ['pricing/', 'refund/'].map(path => `- [${commercialCopy[lang][path.slice(0,-1)]}](${url(lang,path)})`).join('\n')).join('\n');
const localizedLinks = langs.map(lang => SITE_LOCALES.find(locale => locale.code===lang).native + '\n' +
  highlights.map(path => {
    const guide = assetGuides[lang].get(path) ?? guides[lang].get(path);
    const [name, description] = path === 'vfx-generator/' ? [vfxText(lang, 'h1'), vfxText(lang, 'card')] : guide?.description ? [guide.title, guide.description] : r2Pages[path].map(key => translate(lang, 'r2.'+key));
    return `- [${name}](${url(lang,path)}): ${description}`;
  }).concat(manifest.assets.filter(a => a.icon && isPublicListing(a)).map(a =>
    `- [${a.name[lang]}](${url(lang,`free-assets/${a.id}/`)}): ${a.summary?.[lang] ?? propCopy[lang].intro}`
  )).join('\n')).join('\n\n');
await writeFile(join(outDir,'llms.txt'),llms.trimEnd()+'\n\n## Pricing and refunds\n\n'+commercialLinks+'\n\n## Localized Collections, Guides and Labs\n\n'+localizedLinks+'\n');
await writeTemplateDownloads(outDir,langs);
await cp(skillPath, join(outDir, skillPath), { recursive: true });

console.log(`Localized ${paths.length} library pages × ${langs.length} languages, with canonical/hreflang, FAQ, SoftwareApplication and sitemap.`);

// Pages redirects run before static files; retain old source assets on disk.
const redirects=(await readFile("public/_redirects","utf8")).trimEnd().split("\n");
redirects.push(...[...GUIDE_REDIRECTS].map(([oldPath,newPath])=>`${oldPath} ${newPath} 301`));
for(const a of manifest.assets.filter(a=>['stylized','clean-low-poly','pixel-art'].includes(a.style_tier))){
 const target=manifest.assets.find(b=>b.style_tier==='realistic'&&b.product_id===a.product_id&&b.palette===a.palette&&b.state===a.state);
 for(const lang of langs){const prefix=lang==='en'?'':'/'+lang;redirects.push(`${prefix}/free-assets/${a.id}/ ${prefix}/free-assets/${target?target.id+'/':''} 301`);}
}
// Locale hygiene, same rules the vite-preview middleware enforces locally:
// directory pages canonicalize with a trailing slash in every locale, and any
// /en/ URL (English is the unprefixed default) lands on the canonical English
// page in one hop. The splat at the end catches /en paths outside this list.
for(const p of paths){
 if(p==='')continue;
 const noSlash=p.slice(0,-1);
 for(const lang of langs){const prefix=lang==='en'?'':'/'+lang;redirects.push(`${prefix}/${noSlash} ${prefix}/${p} 301`);}
 redirects.push(`/en/${noSlash} /${p} 301`,`/en/${p} /${p} 301`);
}
redirects.push('/en / 301','/en/* /:splat 301');
await writeFile(join(outDir,'_redirects'),redirects.join('\n')+'\n');
