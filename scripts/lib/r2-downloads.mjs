import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const read = path => readFile(path, "utf8");
const root = "src/templates";
const closeScript = source => source.replace(/<\/script/gi, "<\\/script");

export async function writeTemplateDownloads(outDir, langs) {
  const out = join(outDir, "downloads");
  await mkdir(out, { recursive: true });
  const draftDir = join(root, "upgrade-draft");
  const [draft, style, script, localeData] = await Promise.all(
    ["index.html", "style.css", "draft.js", "strings.json"].map(file => read(join(draftDir, file))),
  );
  const strings = JSON.parse(localeData);
  await Promise.all(langs.map(lang => writeFile(join(out, `upgrade-draft.${lang}.html`), draft
    .replace("__LANG__", lang).replace("__TITLE__", strings[lang][0]).replace("__HEADING__", strings[lang][2])
    .replace("__STYLE__", () => style).replace("__COPY__", () => closeScript(JSON.stringify(strings[lang])))
    .replace("__SCRIPT__", () => closeScript(script)))));

  // The legacy ZIP downloads stay available; these versions inline their existing demos.
  const skins = (await read(join(root, "shared/skins.css"))).replace(/^@font-face[^\n]*\n/gm, "");
  const sprites = Object.fromEntries(await Promise.all(
    ["idle", "open", "close", "locked_shake", "open_burst"].map(async name => [
      name + ".png",
      "data:image/png;base64," + (await readFile(`public/free-assets/chest-wood/realistic/wood/intact/sprites/${name}.png`)).toString("base64"),
    ]),
  ));
  for (const slug of ["gacha", "save-load", "settlement"]) {
    const template = join(root, slug);
    const standalone = join(template, "standalone");
    const [source, css, js] = await Promise.all(["index.html", "styles.css", "main.js"].map(file => read(join(standalone, file))));
    const sources = new Map([["main.js", Promise.resolve(slug === "gacha" ?
      js.replace("img.src = url;", `img.src = (${JSON.stringify(sprites)})[url.split("/").pop()];`) : js)]]);
    const scripts = [...source.matchAll(/<script src="js\/([^"]+)"><\/script>/g)];
    for (const [, name] of scripts) {
      if (!sources.has(name)) sources.set(name, read(join(name === "skins.js" ? root : template, name)));
    }
    let output = source
      .replace('<link rel="stylesheet" href="styles.css">', () => `<meta name="robots" content="noindex">\n<style>${skins}\n${css}</style>`)
      .replace("Demo art (chest sprites) loads from the", "Demo art (chest sprites) is embedded from the")
      .replace(" — see README.md for offline setup.", ".");
    for (const [tag, name] of scripts) {
      const code = await sources.get(name);
      output = output.replace(tag, () => `<script>${closeScript(code)}</script>`);
    }
    await writeFile(join(out, `${slug}.html`), output);
  }
}
