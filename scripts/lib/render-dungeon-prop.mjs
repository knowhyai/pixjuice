import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { join } from "node:path";
import sharp from "sharp";
import { zipSync, strToU8 } from "fflate";
import { gameViews } from "../../src/lib/assets/game-views.mjs";
import { chromium } from "@playwright/test";

export async function renderDungeonProp({ root, model, output, thumbOnly = false, viewsOnly = false, thumbName = "thumb.png", profile = "", files }) {
  const server = createServer(async (req, res) => {
    try {
      if (req.url === "/") {
        res.setHeader("Content-Type", "text/html");
        res.end(`<!doctype html><meta charset="utf-8"><script type="importmap">
          {"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}
          </script><script type="module" src="/render.mjs"></script>`);
        return;
      }
      let file;
      if (req.url === "/render.mjs") file = new URL("./dungeon-render-browser.mjs", import.meta.url);
      if (req.url === "/stage.mjs") file = join(root, "src/lib/assets/dungeon-stage.mjs");
      if (["/game-views.mjs", "/game-view-camera.mjs", "/prop-pixels.mjs"].includes(req.url)) {
        file = join(root, "src/lib/assets", req.url.slice(1));
      }
      if (req.url === "/model.glb") file = model;
      if (/^\/three\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+\.js$/.test(req.url) && !req.url.split("/").includes("..")) {
        file = join(root, "node_modules", req.url.slice(1));
      }
      if (!file) { res.writeHead(404).end(); return; }
      res.setHeader("Content-Type", file === model ? "model/gltf-binary" : "text/javascript");
      res.end(await readFile(file));
    } catch {
      res.writeHead(500).end();
    }
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => typeof window.renderProp === "function");
    const images = await page.evaluate(options => window.renderProp(options), { thumbOnly, viewsOnly, profile });
    const viewEntries = {};
    for (const [path, data] of Object.entries(images)) {
      if (files && !files.includes(path)) continue;
      const bytes = Buffer.from(data.split(",")[1], "base64");
      const png = path.endsWith("/pixel-sheet.png")
        ? await sharp(bytes).png({ palette: true, colours: 40, dither: 0 }).toBuffer()
        : path.startsWith("views/")
          ? await sharp(bytes).png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer()
          : bytes;
      if (path.startsWith("views/")) viewEntries[path] = png;
      if (path.includes("/")) await mkdir(join(output, path.split("/")[0]), { recursive: true });
      await writeFile(join(output, path === "thumb.png" ? thumbName : path), png);
    }
    if (Object.keys(viewEntries).length) {
      const angles = gameViews.map(({ id, projection, azimuth, elevation, fov }) =>
        `${id} | ${projection} | ${azimuth}° | ${Number(elevation.toFixed(3))}° | ${fov ? fov + "°" : "—"}`);
      viewEntries["README-CC0.txt"] = strToU8([
        "PixelArtVFX • https://pixelartvfx.com/free-assets/props/",
        "CC0 1.0 Universal • https://creativecommons.org/publicdomain/zero/1.0/",
        "Use, modify and distribute these assets, including commercially, without attribution. No warranty.",
        "",
        "Transparent PNGs: semi-realistic (256px), pixel art (64px and 128px).",
        "Positive elevation looks down. Azimuth 0° faces the front (+Z).",
        "View | Projection | Azimuth | Elevation | Vertical FOV", ...angles, "",
      ].join("\n"));
      await writeFile(join(output, "views-6pack.zip"), zipSync(viewEntries, { level: 0 }));
    }
  } finally {
    await browser?.close();
    server.close();
  }
}
