import { strToU8, zipSync } from "fflate";
import { download } from "../lib/download";
import { gameViews } from "../lib/assets/game-views.mjs";
import { gameViewCopy } from "../data/game-view-copy.mjs";
import { treeCopy, treeLabels } from "./copy.mjs";
import { encodeSettings, seasons } from "./settings.mjs";
import type { createPreview, Settings } from "./preview";

const png = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) =>
  canvas.toBlob(blob => blob ? resolve(blob) : reject(Error("PNG capture failed")), "image/png"));
const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

export async function runExports(
  action: string, state: Settings, preview: Awaited<ReturnType<typeof createPreview>>,
  lang: keyof typeof treeCopy, progress: (index: number, total: number) => void,
) {
  const name = `tree-${state.species}-${state.style}-${state.seed}`;
  if (action === "glb") {
    await nextFrame();
    download(await preview.exportModel(state), `${name}.glb`);
    return;
  }
  const frame = document.createElement("canvas");
  const suffix = state.mode === "3d" ? "orbit" : state.view;
  if (action === "png") {
    await nextFrame();
    preview.draw(state, frame, false);
    download(await png(frame), `${name}-${suffix}-${state.pixel}px.png`);
    return;
  }
  if (action === "strip") {
    const strip = document.createElement("canvas");
    const size = Number(state.pixel);
    strip.width = size * seasons.length;
    strip.height = size;
    const context = strip.getContext("2d");
    if (!context) throw Error("No sprite sheet context");
    for (const [index, season] of seasons.entries()) {
      progress(index + 1, seasons.length);
      await nextFrame();
      preview.draw({ ...state, season }, frame, false);
      context.drawImage(frame, index * size, 0);
    }
    download(await png(strip), `${name}-${suffix}-seasons-${size}px.png`);
    return;
  }
  const entries: Record<string, Uint8Array> = {};
  for (const [index, view] of gameViews.entries()) {
    progress(index + 1, gameViews.length);
    await nextFrame();
    preview.draw({ ...state, mode: "2d", view: view.id }, frame, false);
    entries[`views/${view.id}.png`] = new Uint8Array(await (await png(frame)).arrayBuffer());
  }
  entries["settings.json"] = strToU8(JSON.stringify({
    ...state, width: Number(state.pixel), height: Number(state.pixel),
    settingsLink: new URL(`?${encodeSettings(state)}`, location.href).href,
    views: gameViews.map(view => ({ ...view, file: `views/${view.id}.png`, label: gameViewCopy[lang].presets[view.id][0] })),
  }, null, 2));
  entries["README.txt"] = strToU8([
    treeCopy[lang].title, `${treeLabels[lang][state.species!]} · ${treeLabels[lang][state.style!]}`,
    `${state.pixel} × ${state.pixel} px · PNG`, treeCopy[lang].license, "",
    "https://github.com/Casmo/tree.js",
  ].join("\n"));
  download(new Blob([zipSync(entries, { level: 0 })], { type: "application/zip" }), `${name}-six-views-${state.pixel}px.zip`);
}
