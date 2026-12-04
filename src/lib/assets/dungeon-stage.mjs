import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export const primaryAngle = Math.PI / 5;

/** @param {THREE.Object3D} model @param {string} [profile] */
export function gradeDungeonModel(model, profile) {
  if (profile !== "chest-wood") return;
  const oak = new THREE.Color(0.91, 0.77, 0.64);
  /** @type {Set<THREE.MeshStandardMaterial>} */
  const graded = new Set();
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    for (const material of [object.material].flat()) {
      if (!(material instanceof THREE.MeshStandardMaterial) || graded.has(material)) continue;
      material.color.multiply(oak);
      graded.add(material);
    }
  });
}

/** @param {THREE.WebGLRenderer} renderer @param {string} [profile] */
export function dungeonStage(renderer, profile) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = profile === "chest-wood" ? 0.9 : profile === "potion-health" ? 1.24 : 1.14;
  const scene = new THREE.Scene();
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = profile === "potion-health" ? 0.5 : 0.72;
  scene.add(new THREE.HemisphereLight(0xc9ddf8, 0x807052, 1.05));
  for (const [color, power, pos] of [
    [0xffdfb5, 3, [-3, 6, 4]], [0xaccbff, 1.55, [3, 2, -3]], [0xffb470, 0.65, [4, 2, 4]],
  ]) {
    const light = new THREE.DirectionalLight(color, power);
    light.position.set(...pos);
    scene.add(light);
  }

  if (profile === "torch-wall" || profile === "potion-health") {
    const torch = profile === "torch-wall";
    const rim = new THREE.DirectionalLight(torch ? 0xd9e7ff : 0xffece7, torch ? 3.4 : 2.3);
    rim.position.set(4, 4, -3);
    scene.add(rim);
  }
  return { scene, dispose() { env.dispose(); pmrem.dispose(); room.dispose(); } };
}
