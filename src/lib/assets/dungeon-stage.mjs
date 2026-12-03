import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export const primaryAngle = Math.PI / 5;

/** @param {THREE.WebGLRenderer} renderer */
export function dungeonStage(renderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  const scene = new THREE.Scene();
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.72;
  scene.add(new THREE.HemisphereLight(0xc9ddf8, 0x807052, 1.05));
  for (const [color, power, pos] of [
    [0xffdfb5, 3, [-3, 6, 4]], [0xaccbff, 1.55, [3, 2, -3]], [0xffb470, 0.65, [4, 2, 4]],
  ]) {
    const light = new THREE.DirectionalLight(color, power);
    light.position.set(...pos);
    scene.add(light);
  }

  return { scene, dispose() { env.dispose(); pmrem.dispose(); room.dispose(); } };
}
