import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { join } from "node:path";
import sharp from "sharp";
import { chromium } from "@playwright/test";

export async function renderDungeonProp({ root, model, output, thumbOnly = false, thumbName = "thumb.png", profile = "", files }) {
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
    const images = await page.evaluate(options => window.renderProp(options), { thumbOnly, profile });
    if (!thumbOnly) await mkdir(join(output, "sprites"), { recursive: true });
    for (const [path, data] of Object.entries(images)) {
      if (files && !files.includes(path)) continue;
      const bytes = Buffer.from(data.split(",")[1], "base64");
      const png = path.endsWith("/pixel-sheet.png")
        ? await sharp(bytes).png({ palette: true, colours: 40, dither: 0 }).toBuffer()
        : bytes;
      await writeFile(join(output, path === "thumb.png" ? thumbName : path), png);
    }
  } finally {
    await browser?.close();
    server.close();
  }
}
