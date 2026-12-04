import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { dungeonStage, gradeDungeonModel } from "./dungeon-stage.mjs";
import { frameGameViews } from "./game-view-camera.mjs";
import { drawPropImage } from "./prop-pixels.mjs";

export type PropView = { projection: string; azimuth: number; elevation: number; fov?: number };

const isPixel = (size: number) => size === 64 || size === 128;

function outputCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export async function mountPropPreview(
  host: HTMLElement,
  onAngles: (azimuth: number, elevation: number) => void,
  onLost: () => void,
) {
  const surface = outputCanvas(256, 256);
  const context = surface.getContext("2d", { willReadFrequently: true })!;
  const rendererCanvas = document.createElement("canvas");
  const gl = rendererCanvas.getContext("webgl2", { alpha: true, antialias: true, preserveDrawingBuffer: true });
  if (!gl) throw Error("WebGL unavailable");

  const renderer = new THREE.WebGLRenderer({ canvas: rendererCanvas, context: gl });
  renderer.setClearColor(0, 0);
  const profile = host.dataset.propProfile;
  const stage = dungeonStage(renderer, profile);
  let controls: OrbitControls | undefined;
  let frame = 0;

  try {
    const { scene: model } = await new GLTFLoader().loadAsync(host.dataset.propModel!);
    gradeDungeonModel(model, profile);
    stage.scene.add(model);
    const framing = frameGameViews(new THREE.Box3().setFromObject(model));
    const { center, diameter } = framing;
    let camera = framing.cameraFor({ projection: "orthographic", azimuth: 0, elevation: 0 });
    let currentSize = 256;
    let renderSize = 0;

    function cameraAngles() {
      const angles = new THREE.Spherical().setFromVector3(camera.position.clone().sub(center));
      return {
        azimuth: THREE.MathUtils.radToDeg(angles.theta),
        elevation: 90 - THREE.MathUtils.radToDeg(angles.phi),
      };
    }

    function draw(target: CanvasRenderingContext2D, size: number, shot: typeof camera) {
      const sourceSize = isPixel(size) ? 256 : size;
      if (sourceSize !== renderSize) {
        renderer.setSize(sourceSize, sourceSize, false);
        renderSize = sourceSize;
      }
      renderer.render(stage.scene, shot);
      drawPropImage(renderer.domElement, target, size, isPixel(size), profile);
    }

    function update() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        draw(context, currentSize, camera);
        const { azimuth, elevation } = cameraAngles();
        onAngles(azimuth, elevation);
      });
    }

    function setView(view: PropView, orbit: boolean, keepFraming: boolean) {
      const height = camera instanceof THREE.PerspectiveCamera
        ? camera.position.distanceTo(center) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
        : camera.top / camera.zoom;
      controls?.dispose();
      camera = framing.cameraFor(view);
      if (keepFraming && camera instanceof THREE.PerspectiveCamera) {
        const distance = height / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        camera.position.sub(center).setLength(THREE.MathUtils.clamp(distance, diameter * .2, diameter * 20)).add(center);
      } else if (keepFraming && camera instanceof THREE.OrthographicCamera) {
        camera.zoom = THREE.MathUtils.clamp(camera.top / height, .25, 4);
        camera.updateProjectionMatrix();
      }
      controls = new OrbitControls(camera, surface);
      controls.target.copy(center);
      controls.enablePan = false;
      controls.minDistance = diameter * .2;
      controls.maxDistance = diameter * 20;
      controls.minZoom = .25;
      controls.maxZoom = 4;
      controls.enabled = orbit;
      controls.update();
      controls.addEventListener("change", update);
      surface.tabIndex = orbit ? 0 : -1;
      surface.classList.toggle("can-orbit", orbit);
      update();
    }

    surface.setAttribute("aria-label", host.getAttribute("aria-label") ?? "");
    surface.addEventListener("keydown", event => {
      if (!controls?.enabled) return;
      const offset = camera.position.clone().sub(center);
      const angles = new THREE.Spherical().setFromVector3(offset);
      switch (event.key) {
        case "ArrowLeft": angles.theta -= .15; break;
        case "ArrowRight": angles.theta += .15; break;
        case "ArrowUp": angles.phi -= .15; break;
        case "ArrowDown": angles.phi += .15; break;
        case "+":
        case "=":
        case "-": {
          const scale = event.key === "-" ? 1 / 1.15 : 1.15;
          if (camera instanceof THREE.OrthographicCamera) {
            camera.zoom = THREE.MathUtils.clamp(camera.zoom * scale, controls.minZoom, controls.maxZoom);
            camera.updateProjectionMatrix();
          } else {
            angles.radius /= scale;
          }
          break;
        }
        default: return;
      }
      event.preventDefault();
      angles.phi = THREE.MathUtils.clamp(angles.phi, .000001, Math.PI - .000001);
      camera.position.copy(center).add(offset.setFromSpherical(angles));
      controls.update();
      update();
    });
    rendererCanvas.addEventListener("webglcontextlost", () => {
      cancelAnimationFrame(frame);
      controls?.dispose();
      stage.dispose();
      renderer.dispose();
      surface.remove();
      delete host.dataset.modelReady;
      onLost();
    }, { once: true });

    host.append(surface);
    return {
      show(view: PropView, size: number, orbit: boolean, keepCamera: boolean, keepFraming: boolean) {
        currentSize = size;
        surface.width = surface.height = size;
        surface.classList.toggle("is-pixel", isPixel(size));
        if (!keepCamera) setView(view, orbit, keepFraming);
        else update();
        host.dataset.modelReady = "true";
      },
      hide() {
        cancelAnimationFrame(frame);
        if (controls) controls.enabled = false;
        delete host.dataset.modelReady;
      },
      angles: cameraAngles,
      capture(size: number, directions: number, view?: PropView) {
        const output = outputCanvas(size * directions, size);
        const target = output.getContext("2d")!;
        if (directions === 1) {
          draw(target, size, view ? framing.cameraFor(view) : camera);
        } else {
          const selected = view ?? {
            ...cameraAngles(), projection: camera instanceof THREE.PerspectiveCamera ? "perspective" : "orthographic",
            fov: camera instanceof THREE.PerspectiveCamera ? camera.fov : undefined,
          };
          const shots = Array.from({ length: directions }, (_, index) => ({
            ...selected, azimuth: selected.azimuth + index * 360 / directions,
          }));
          const fit = framing.fit(shots);
          const cell = outputCanvas(size, size).getContext("2d", { willReadFrequently: true })!;
          for (const [index, shot] of shots.entries()) {
            draw(cell, size, framing.cameraFor(shot, fit));
            target.drawImage(cell.canvas, index * size, 0);
          }
        }
        return new Promise<Blob>((resolve, reject) => {
          output.toBlob(blob => blob ? resolve(blob) : reject(Error("Unable to encode PNG")), "image/png");
        });
      },
    };
  } catch (error) {
    stage.dispose();
    renderer.dispose();
    throw error;
  }
}
