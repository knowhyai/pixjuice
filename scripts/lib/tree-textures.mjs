import { cp, mkdir, readdir, readFile, copyFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const packageDir = dirname(createRequire(import.meta.url).resolve("@casmo/tree.js/package.json"));
export const textureDir = join(packageDir, "dist/textures");
export const texturePath = "/vendor/tree-js-textures/";
const folders = ["enchanted", "painterly", "realistic"];

export async function copyTreeTextures(outDir) {
  const dest = join(outDir, texturePath);
  await mkdir(dest, { recursive: true });
  for (const style of folders) await cp(join(textureDir, style), join(dest, style), { recursive: true });
  await mkdir(join(outDir, "licenses"), { recursive: true });
  await copyFile(join(packageDir, "LICENSE"), join(outDir, "licenses/tree-js-LICENSE.txt"));
}

export async function serveTreeTextures(req, res, next) {
  const { pathname } = new URL(req.url, "http://vite.local");
  if (pathname === "/licenses/tree-js-LICENSE.txt") {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end(await readFile(join(packageDir, "LICENSE")));
    return;
  }
  if (!pathname.startsWith(texturePath)) return next();
  const asset = pathname.slice(texturePath.length);
  if (!/^(enchanted|painterly|realistic)\/[a-z-]+\.png$/.test(asset)) return next();
  try {
    const bytes = await readFile(join(textureDir, asset));
    res.setHeader("Content-Type", "image/png");
    res.end(bytes);
  } catch (error) {
    next(error.code === "ENOENT" ? undefined : error);
  }
}

export async function treeTextureFiles() {
  return (await Promise.all(folders.map(async style => (await readdir(join(textureDir, style)))
    .filter(name => name.endsWith(".png")).map(name => `${style}/${name}`)))).flat();
}
