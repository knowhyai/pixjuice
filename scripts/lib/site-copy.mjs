import { readFile } from "node:fs/promises";
import ts from "typescript";

export async function readDictionary(path) {
  const src = ts.transpileModule(await readFile(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext },
  }).outputText;
  return import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
}

export async function loadSiteTranslation(languages) {
  await import("../../src/templates/gacha/strings.js");
  await import("../../src/templates/settlement/strings.js");
  const dicts = Object.fromEntries(await Promise.all(languages.map(async lang => [
    lang, (await readDictionary(`src/lib/locales/${lang}.ts`)).default,
  ])));
  const { r2Text } = await readDictionary("src/data/r2-copy.ts");
  const { r3Text } = await readDictionary("src/data/r3-ui.ts");
  const { vfxText } = await readDictionary("src/vfx-gen/copy.ts");
  const lookup = (dictionary, key) => key.split(".").reduce((value, part) => value?.[part], dictionary);
  return (lang, key) =>
    (key.startsWith("vfx.") ? vfxText(lang, key.slice(4)) : undefined) ??
    (key.startsWith("r2.") ? r2Text(lang, key.slice(3)) : undefined) ??
    (key.startsWith("r3.") ? r3Text(lang, key.slice(3)) : undefined) ??
    globalThis.PixStrings[lang]?.[key] ?? lookup(dicts[lang], key) ?? lookup(dicts.en, key) ?? key;
}

export const escapeHtml = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const LOCALE_PREFIXES = ['/zh/', '/ja/', '/ko/', '/es/', '/zh', '/ja', '/ko', '/es'];
const STATIC_HREF = /\.(svg|png|jpg|jpeg|webp|gif|css|js|json|xml|ico|woff2?|map|txt|md|glb|wav|ogg|m4a|mp3|zip)(\?|$)/i;
export function prefixLocalizedHrefs(html, lang) {
  if (lang === 'en') return html;
  return html.replace(/href="(\/[^"]*)"/g, (all, href) => {
    if (STATIC_HREF.test(href) || href.startsWith('/licenses/') || href.startsWith('/downloads/')) return all;
    if (LOCALE_PREFIXES.some((p) => href === p.replace(/\/$/, '') || href.startsWith(p) || href.startsWith(p.replace(/\/$/, '') + '#'))) return all;
    return `href="/${lang}${href}"`;
  });
}
