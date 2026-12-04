import { bakeTree, createTree, disposeBakedTree, exportBakedTree, extendDefinition, loadStyle, setTextureOptions, Wind, type StyleName } from "@casmo/tree.js";
import { loadSpecies, type SpeciesName } from "@casmo/tree.js/species";
import { Box3, DirectionalLight, HemisphereLight, Scene, WebGPURenderer } from "three/webgpu";
import { frameGameViews } from "../lib/assets/game-view-camera.mjs";
import { defaultGameView, gameViews } from "../lib/assets/game-views.mjs";
import { drawPropImage } from "../lib/assets/prop-pixels.mjs";
import type { decodeSettings } from "./settings.mjs";

export type Settings = ReturnType<typeof decodeSettings>;
type Tree = ReturnType<typeof createTree>;

export function modelKey(state: Settings) {
  return [state.species, state.style, state.seed, state.bare].join("/");
}

export async function createPreview() {
  const source = document.createElement("canvas");
  const renderer = new WebGPURenderer({ canvas: source, alpha: true, antialias: true, forceWebGL: !("gpu" in navigator) || !navigator.gpu });
  try {
    await renderer.init();
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(1);
  renderer.setSize(512, 512);
  setTextureOptions({ basePath: "/vendor/tree-js-textures/" });

  const scene = new Scene();
  const wind = new Wind();
  const sun = new DirectionalLight(0xffe2b2, 2.1);
  sun.position.set(-4, 8, 6);
  const fill = new DirectionalLight(0xb7e4ff, 0.85);
  fill.position.set(4, 5, -4);
  scene.add(new HemisphereLight(0xe8f4ff, 0x84654b, 1.65), sun, fill);

  let tree: Tree | undefined;
  let frames: ReturnType<typeof frameGameViews>[] = [];
  let disposed = false;

  async function load(state: Settings, current: () => boolean) {
    const [style, base] = await Promise.all([
      loadStyle(state.style as StyleName),
      loadSpecies(state.species === "willow" ? "elm" : state.species as SpeciesName),
    ]);
    if (disposed || !current()) return;
    const species = state.species === "willow" ? {
      ...base, id: "willow", name: "Weeping Willow",
      trunk: { ...base.trunk, length: 6.5, bend: 0.23 },
      branches: base.branches.map((branch, index) => ({
        ...branch, gravity: index === 0 ? -0.32 : -1,
        length: branch.length * (index === 0 ? 1.24 : 1.38),
        bend: Math.max(branch.bend, 0.32),
      })),
      foliage: { ...base.foliage, density: 0.57 },
    } : base;
    const styled = style.apply(species);
    const definition = state.bare ? extendDefinition(styled, { leaves: { count: 0 }, fruit: { count: 0 } }) : styled;
    const next = createTree(definition, { seed: state.seed, growth: state.growth, season: state.season, wind });
    try {
      await next.ready;
      if (disposed || !current()) {
        next.dispose();
        return;
      }
      // Mature geometry fixes sprite scale across growth and season changes.
      // Bake bounds from both foliage and bare branches, including shader-grown tips.
      const baked = bakeTree(next, { growth: 1, season: 0.38 });
      try {
        frames = [0, 1, 2, 3].map(turn => {
          baked.rotation.y = turn * Math.PI / 2;
          return frameGameViews(new Box3().setFromObject(baked, true));
        });
      } finally {
        disposeBakedTree(baked);
      }
      tree?.dispose();
      tree = next;
      scene.add(tree);
    } catch (error) {
      next.dispose();
      throw error;
    }
  }

  function draw(state: Settings, target: HTMLCanvasElement, moving: boolean) {
    const frame = frames[state.rotation];
    if (!tree || !frame) return;
    const orbit = state.mode === "3d";
    const view = orbit
      ? { projection: state.projection, azimuth: state.azimuth, elevation: state.elevation }
      : gameViews.find(({ id }) => id === state.view) ?? defaultGameView;
    tree.rotation.y = state.rotation * Math.PI / 2;
    tree.growth = state.growth;
    tree.season = state.season;
    wind.strength = moving ? 0.45 : 0;
    const camera = frame.cameraFor(view);
    if (orbit) {
      camera.zoom = state.zoom;
      camera.updateProjectionMatrix();
    }
    const outSize = Number(state.pixel);
    if (target.width !== outSize || target.height !== outSize) target.width = target.height = outSize;
    const context = target.getContext("2d", { willReadFrequently: true });
    if (!context) throw Error("2D capture context unavailable");
    // Copy the renderer's transparent canvas in the same frame, before its back
    // buffer can be recycled by either backend. All downloads use this capture.
    renderer.render(scene, camera);
    drawPropImage(source, context, outSize, outSize <= 128);
  }

  async function exportModel(state: Settings) {
    if (!tree) throw Error("Tree unavailable");
    const data = await exportBakedTree(tree, { growth: state.growth, season: state.season });
    if (!(data instanceof ArrayBuffer)) throw Error("GLB exporter returned no binary");
    return new Blob([data], { type: "model/gltf-binary" });
  }

  return {
    load, draw, exportModel,
    backend: "isWebGPUBackend" in renderer.backend ? "webgpu" : "webgl2",
    dispose() {
      disposed = true;
      tree?.dispose();
      renderer.dispose();
    },
  };
}
