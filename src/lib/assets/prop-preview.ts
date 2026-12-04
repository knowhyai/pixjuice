import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { dungeonStage, primaryAngle } from "./dungeon-stage.mjs";

export async function mountPropPreview(host: HTMLElement) {
  const url = host.dataset.propModel;
  if (!url) return;
  const canvas = document.createElement("canvas");
  let renderer: THREE.WebGLRenderer | undefined;
  let cleanupStage: (() => void) | undefined;
  try {
    const { scene: model } = await new GLTFLoader().loadAsync(url);
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0, 0);
    const stage = dungeonStage(renderer, host.dataset.propProfile);
    cleanupStage = stage.dispose;
    stage.scene.add(model);
    const activeRenderer = renderer;
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3()).length();
    const camera = new THREE.PerspectiveCamera(32, 1, size / 50, size * 50);
    const torch = host.dataset.propProfile === "torch-wall";
    const direction = new THREE.Vector3(Math.sin(primaryAngle), torch ? 0.48 : 0.66, Math.cos(primaryAngle)).normalize();
    camera.position.copy(center).addScaledVector(direction, size * (torch ? 1.55 : 1.78));

    const controls = new OrbitControls(camera, canvas);
    controls.target.copy(center);
    controls.enablePan = false;
    controls.minDistance = size * 0.9;
    controls.maxDistance = size * 5;
    controls.update();
    const draw = () => activeRenderer.render(stage.scene, camera);
    const resize = () => {
      const width = host.clientWidth, height = host.clientHeight;
      activeRenderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      draw();
    };
    controls.addEventListener("change", draw);
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", host.getAttribute("aria-label") ?? "");
    canvas.addEventListener("keydown", event => {
      const offset = camera.position.clone().sub(center);
      const angles = new THREE.Spherical().setFromVector3(offset);
      switch (event.key) {
        case "ArrowLeft": angles.theta -= 0.15; break;
        case "ArrowRight": angles.theta += 0.15; break;
        case "ArrowUp": angles.phi -= 0.15; break;
        case "ArrowDown": angles.phi += 0.15; break;
        case "+": case "=": angles.radius /= 1.15; break;
        case "-": angles.radius *= 1.15; break;
        default: return;
      }
      event.preventDefault();
      camera.position.copy(center).add(offset.setFromSpherical(angles.makeSafe()));
      controls.update();
    });
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    host.append(canvas);
    host.dataset.modelReady = "true";
    canvas.addEventListener("webglcontextlost", () => {
      observer.disconnect();
      controls.dispose();
      cleanupStage?.();
      activeRenderer.dispose();
      canvas.remove();
      delete host.dataset.modelReady;
    }, { once: true });
  } catch {
    cleanupStage?.();
    renderer?.dispose();
    // The poster and all downloads remain usable if WebGL is unavailable.
  }
}
