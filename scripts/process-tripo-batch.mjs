#!/usr/bin/env node
// Usage: node scripts/process-tripo-batch.mjs RAW_DIR [slug ...]
// Install Chromium with pnpm exec playwright install chromium, or set CHROME_PATH.
// Omit slugs to process all GLBs in RAW_DIR. Set an asset’s longest dimension
// (metres) and Y rotation in src/data/dungeon-props.mjs if it needs adjustment.
// Use --views-only [slug ...] to add game views to published LOD0 models.
// The asset registry supplies localized metadata (including optional assetKind).
// Registered assets refresh the public manifest after a successful batch.
// A separate process releases each source mesh before the next one is opened.
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dequantize, reorder } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { renderDungeonProp } from "./lib/render-dungeon-prop.mjs";
import { dungeonProps, MAX_PROP_BYTES } from "../src/data/dungeon-props.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const publicDir = join(root, "public/free-assets");
const refreshManifest = () => execFileSync(process.execPath, [join(root, "scripts/build-assets-manifest.mjs"), "--props-only"], { stdio: "inherit" });
const bySlug = new Map(dungeonProps.map(prop => [prop.id, prop]));
const license = `CC0 1.0 Universal

To the extent possible under law, the person who associated CC0 with this work
has waived all copyright and related or neighboring rights to this work worldwide.
You can copy, modify, distribute and use this work, including for commercial
purposes, without asking permission or giving attribution. The work is provided
as-is without warranty. CC0 does not waive trademark or patent rights.

https://creativecommons.org/publicdomain/zero/1.0/legalcode
`;

async function optimize(input, model, { size = 1, yaw = 0, maxBytes = MAX_PROP_BYTES }) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  const source = await io.read(input);
  await source.transform(dequantize());
  const meshes = source.getRoot().listMeshes();
  const primitives = meshes.flatMap(mesh => mesh.listPrimitives());
  if (primitives.length !== 1) throw Error("Expected one baked Tripo primitive");
  const mesh = primitives[0];
  const positions = mesh.getAttribute("POSITION").getArray();
  const normals = mesh.getAttribute("NORMAL").getArray();
  const uv = mesh.getAttribute("TEXCOORD_0").getArray();
  const indices = mesh.getIndices().getArray();
  const attributes = new Float32Array(uv.length / 2 * 5);
  for (let i = 0; i < uv.length / 2; i++) {
    attributes[i*5] = normals[i*3];
    attributes[i*5+1] = normals[i*3+1];
    attributes[i*5+2] = normals[i*3+2];
    attributes[i*5+3] = uv[i*2];
    attributes[i*5+4] = uv[i*2+1];
  }
  await MeshoptSimplifier.ready;
  const [reduced] = MeshoptSimplifier.simplifyWithAttributes(
    indices, positions, 3, attributes, 5, [0.18, 0.18, 0.18, 0.35, 0.35], null,
    Math.min(indices.length, 36_000), 0.04, ["Permissive", "Regularize"]
  );
  // Collapses near UV seams can leave triangles whose three indices are
  // distinct but whose positions are coincident or collinear.
  const surviving = [];
  for (let i = 0; i < reduced.length; i += 3) {
    const a = reduced[i] * 3, b = reduced[i+1] * 3, c = reduced[i+2] * 3;
    const ax = positions[b] - positions[a], ay = positions[b+1] - positions[a+1], az = positions[b+2] - positions[a+2];
    const bx = positions[c] - positions[a], by = positions[c+1] - positions[a+1], bz = positions[c+2] - positions[a+2];
    const areaSquared = (ay*bz - az*by)**2 + (az*bx - ax*bz)**2 + (ax*by - ay*bx)**2;
    if (areaSquared > 1e-16) surviving.push(reduced[i], reduced[i+1], reduced[i+2]);
  }
  const triangles = surviving.length / 3;
  if (triangles < 6_000 || triangles > 15_000) throw Error(`Unexpected triangle count: ${triangles}`);

  const remap = new Uint32Array(uv.length / 2).fill(0xffffffff);
  const vertices = [];
  const compact = Uint16Array.from(surviving, index => {
    if (remap[index] === 0xffffffff) {
      remap[index] = vertices.length;
      vertices.push(index);
    }
    return remap[index];
  });
  const radians = yaw * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  const rotate = (data, index) => {
    const [x, y, z] = data.subarray(index * 3, index * 3 + 3);
    return [x * cos + z * sin, y, z * cos - x * sin];
  };
  const points = new Float32Array(vertices.flatMap(index => rotate(positions, index)));
  const axes = [0, 1, 2].map(axis => points.filter((_, i) => i % 3 === axis));
  const min = axes.map(axis => Math.min(...axis)), max = axes.map(axis => Math.max(...axis));
  const origin = [(max[0] + min[0]) / 2, min[1], (max[2] + min[2]) / 2];
  const scale = size / Math.max(...max.map((v, i) => v - min[i]));

  const document = new Document();
  const buffer = document.createBuffer();
  const accessor = (array, type) => document.createAccessor().setBuffer(buffer).setType(type).setArray(array);
  const sourceMaterial = mesh.getMaterial();
  const material = document.createMaterial("Tripo PBR")
    .setMetallicFactor(sourceMaterial.getMetallicFactor()).setRoughnessFactor(sourceMaterial.getRoughnessFactor())
    .setBaseColorFactor(sourceMaterial.getBaseColorFactor());
  async function texture(original, name, jpeg) {
    if (!original) return null;
    const image = sharp(original.getImage()).resize(1024, 1024, { fit: "inside", withoutEnlargement: true });
    const bytes = await (jpeg ? image.jpeg({ quality: 88, chromaSubsampling: "4:4:4" }) : image.png({ compressionLevel: 9, adaptiveFiltering: true })).toBuffer();
    return document.createTexture(name).setImage(bytes).setMimeType(jpeg ? "image/jpeg" : "image/png");
  }
  material.setBaseColorTexture(await texture(sourceMaterial.getBaseColorTexture(), "Albedo", sourceMaterial.getAlphaMode() === "OPAQUE"))
    .setMetallicRoughnessTexture(await texture(sourceMaterial.getMetallicRoughnessTexture(), "Metallic Roughness", true))
    .setNormalTexture(await texture(sourceMaterial.getNormalTexture(), "Normal", false))
    .setNormalScale(sourceMaterial.getNormalScale())
    .setAlphaMode(sourceMaterial.getAlphaMode()).setAlphaCutoff(sourceMaterial.getAlphaCutoff())
    .setDoubleSided(sourceMaterial.getDoubleSided());

  // Normalized unsigned-short UVs are core glTF. Keep positions and normals
  // as floats so older Godot 4 imports also work without an extension.
  const uv16 = accessor(Uint16Array.from(
    vertices.flatMap(index => [uv[index*2], uv[index*2+1]]), value => Math.round(value * 65535)
  ), "VEC2").setNormalized(true);
  // Dequantizing signed-byte Tripo normals restores their range, but not
  // unit length. Normalize the surviving normals before writing float glTF.
  const unitNormals = Float32Array.from(vertices.flatMap(index => {
    const direction = rotate(normals, index);
    const length = Math.hypot(...direction);
    if (!length) throw Error(`Zero-length source normal at vertex ${index}`);
    return direction.map(value => value / length);
  }));
  const primitive = document.createPrimitive().setMaterial(material).setIndices(accessor(compact, "SCALAR"))
    .setAttribute("POSITION", accessor(points.map((n, i) => (n - origin[i % 3]) * scale), "VEC3"))
    .setAttribute("NORMAL", accessor(unitNormals, "VEC3"))
    .setAttribute("TEXCOORD_0", uv16);
  const scene = document.createScene().addChild(document.createNode().setMesh(document.createMesh().addPrimitive(primitive)));
  document.getRoot().setDefaultScene(scene);
  await document.transform(reorder({ encoder: MeshoptEncoder }));
  const bytes = await io.writeBinary(document);
  if (bytes.byteLength > maxBytes) throw Error(`GLB exceeds limit: ${bytes.byteLength} bytes`);
  await writeFile(model, bytes);
  console.log(`${input}: ${indices.length / 3} → ${triangles} triangles, ${bytes.byteLength} bytes`);
}

const [inputDir, ...slugs] = process.argv.slice(2);
if (inputDir === "--chest-thumb") {
  await renderDungeonProp({
    root,
    model: join(publicDir, "chest-wood/realistic/chest-wood-lod0.glb"),
    output: join(publicDir, "chest-wood/realistic"),
    thumbOnly: true,
    thumbName: "catalog-thumb.png",
  });
} else if (inputDir === "--views-only") {
  const manifest = JSON.parse(await readFile(join(publicDir, "manifest.json"), "utf8"));
  const ids = slugs.length ? slugs : ["chest-wood", ...bySlug.keys()];
  for (const id of ids) {
    const asset = manifest.assets.find(asset => asset.id === (id === "chest-wood" ? "chest-wood-realistic-wood-intact" : id));
    if (!asset?.glb?.lod0) throw Error(`No LOD0 model for ${id}`);
    await renderDungeonProp({
      root, model: join(publicDir, asset.glb.lod0), output: join(publicDir, id, "realistic"),
      viewsOnly: true, profile: id,
    });
    console.log(`${id}: rendered six game views`);
  }
  refreshManifest();
} else if (inputDir === "--one") {
  const [folder, id] = slugs;
  if (!folder || !id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw Error("Expected a source directory and a valid slug");
  const output = join(publicDir, id, "realistic");
  const stage = await mkdtemp(join(tmpdir(), "tripo-prop-"));
  try {
    const model = join(stage, `${id}_LOD0.glb`);
    await optimize(join(folder, `${id}.glb`), model, bySlug.get(id)?.model ?? {});
    await renderDungeonProp({ root, model, output: stage, profile: id });
    await writeFile(join(stage, "LICENSE.txt"), license);
    await mkdir(output, { recursive: true });
    for (const file of await readdir(stage)) {
      if (file === "sprites" || file === "views") {
        await mkdir(join(output, file), { recursive: true });
        for (const image of await readdir(join(stage, file))) await rename(join(stage, file, image), join(output, file, image));
      } else {
        await rename(join(stage, file), join(output, file));
      }
    }
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
} else {
  if (!inputDir) throw Error("Usage: node scripts/process-tripo-batch.mjs RAW_DIR [slug ...]");
  const ids = slugs.length ? slugs : (await readdir(inputDir)).filter(p => p.endsWith(".glb")).map(p => p.slice(0, -4));
  for (const id of ids) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw Error(`Invalid slug: ${id}`);
    execFileSync(process.execPath, ["--max-old-space-size=4096", fileURLToPath(import.meta.url), "--one", resolve(inputDir), id], { stdio: "inherit" });
  }
  if (ids.some(id => bySlug.has(id))) refreshManifest();
}
