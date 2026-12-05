import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { dungeonStage, gradeDungeonModel } from "./dungeon-stage.mjs";
import { frameGameViews } from "./game-view-camera.mjs";
import type { PropView } from "./prop-preview";

export async function mountPropOrbit(
  host: HTMLElement, url: string, profile: string, view: PropView, signal: AbortSignal, onLost: () => void,
) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error("Model unavailable");
  const bytes = await response.arrayBuffer();
  if (signal.aborted) return;
  const { scene: model } = await new GLTFLoader().parseAsync(bytes, new URL(".", response.url).href);
  if (signal.aborted) {
    disposeModel(model);
    return;
  }

  const canvas = document.createElement("canvas");
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", host.getAttribute("aria-label") ?? "");
  let renderer: THREE.WebGLRenderer | undefined;
  let context: WebGL2RenderingContext | null = null;
  let stage: ReturnType<typeof dungeonStage> | undefined;
  let controls: OrbitControls | undefined;
  let resize: ResizeObserver | undefined;
  let frame = 0;

  function dispose() {
    signal.removeEventListener("abort", dispose);
    canvas.removeEventListener("webglcontextlost", onLost);
    cancelAnimationFrame(frame);
    resize?.disconnect();
    controls?.dispose();
    disposeModel(model);
    stage?.dispose();
    if (renderer) {
      renderer.forceContextLoss();
      renderer.dispose();
    } else {
      context?.getExtension("WEBGL_lose_context")?.loseContext();
    }
    canvas.remove();
  }

  try {
    context = canvas.getContext("webgl2", { antialias: true });
    if (!context) throw Error("WebGL unavailable");
    const display = renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true });
    const { scene } = stage = dungeonStage(display, profile);
    scene.background = new THREE.Color(0x17141d);
    gradeDungeonModel(model, profile);
    scene.add(model);
    const framing = frameGameViews(new THREE.Box3().setFromObject(model));
    const shot = framing.cameraFor({ ...view, projection: "orthographic" }) as THREE.OrthographicCamera;
    const radius = Math.max(shot.top, framing.diameter * .52);
    const orbit = controls = new OrbitControls(shot, canvas);
    orbit.target.copy(framing.center);
    orbit.enablePan = false;
    orbit.enableDamping = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    orbit.minZoom = .55;
    orbit.maxZoom = 3.5;
    orbit.update();
    orbit.saveState();

    // OrbitControls emits another change while its damping still moves the camera.
    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        orbit.update();
        display.render(scene, shot);
      });
    }
    orbit.addEventListener("change", schedule);
    canvas.addEventListener("keydown", event => {
      const step = .25;
      switch (event.key) {
        case "ArrowLeft": orbit.rotateLeft(step); break;
        case "ArrowRight": orbit.rotateLeft(-step); break;
        case "ArrowUp": orbit.rotateUp(step); break;
        case "ArrowDown": orbit.rotateUp(-step); break;
        case "+":
        case "=": orbit.dollyIn(.87); break;
        case "-": orbit.dollyOut(.87); break;
        default: return;
      }
      event.preventDefault();
    });
    function fit() {
      const { clientWidth: width, clientHeight: height } = host;
      if (!width || !height) return;
      const aspect = width / height;
      const vertical = radius / Math.min(aspect, 1);
      shot.top = vertical;
      shot.bottom = -vertical;
      shot.right = vertical * aspect;
      shot.left = -shot.right;
      shot.updateProjectionMatrix();
      display.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      display.setSize(width, height, false);
      schedule();
    }
    canvas.addEventListener("webglcontextlost", onLost, { once: true });
    signal.addEventListener("abort", dispose, { once: true });
    host.append(canvas);
    resize = new ResizeObserver(fit);
    resize.observe(host);
    fit();
    return {
      canvas,
      reset() {
        // Flush any pending damping before restoring the original pose.
        const damping = orbit.enableDamping;
        orbit.enableDamping = false;
        orbit.update();
        orbit.reset();
        orbit.enableDamping = damping;
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

function disposeModel(model: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const bitmaps = new Set<ImageBitmap>();
  model.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    geometries.add(node.geometry);
    for (const material of [node.material].flat()) materials.add(material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (!(value instanceof THREE.Texture)) continue;
      textures.add(value);
      if (value.image instanceof ImageBitmap) bitmaps.add(value.image);
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
  for (const bitmap of bitmaps) bitmap.close();
  for (const geometry of geometries) geometry.dispose();
}
