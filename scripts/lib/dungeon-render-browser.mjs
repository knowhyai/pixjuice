import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { dungeonStage, gradeDungeonModel, primaryAngle } from "/stage.mjs";

function canvas2d(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d", { willReadFrequently: true });
}

window.renderProp = async ({ thumbOnly, profile }) => {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0, 0);
  const stage = dungeonStage(renderer, profile);
  const { scene } = stage;
  const chest = profile === "chest-wood";
  const torch = profile === "torch-wall";
  const potion = profile === "potion-health";
  const { scene: model } = await new GLTFLoader().loadAsync("/model.glb");
  gradeDungeonModel(model, profile);
  scene.add(model);
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const radius = size.length();
  if (!Number.isFinite(radius) || radius <= 0) throw Error("Empty model");
  const camera = new THREE.OrthographicCamera();
  camera.near = radius / 100;
  camera.far = radius * 10;
  const corners = [];
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) {
    for (const z of [bounds.min.z, bounds.max.z]) corners.push(new THREE.Vector3(x, y, z));
  }

  function pointCamera(angle) {
    camera.position.copy(center).add(new THREE.Vector3(Math.sin(angle), torch ? 0.48 : 0.66, Math.cos(angle)).multiplyScalar(radius * 3));
    camera.lookAt(center);
    camera.updateMatrixWorld();
  }
  function heightFor(angle, aspect) {
    pointCamera(angle);
    const projected = corners.map(point => point.clone().applyMatrix4(camera.matrixWorldInverse));
    return 2 * Math.max(...projected.map(point => Math.max(Math.abs(point.y), Math.abs(point.x) / aspect)));
  }
  function draw(width, height, angle, span) {
    renderer.setSize(width, height, false);
    pointCamera(angle);
    camera.left = -span * width / height / 2;
    camera.right = -camera.left;
    camera.top = span / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    return renderer.domElement;
  }

  const thumb = canvas2d(800, 450);
  const background = thumb.createRadialGradient(400, 265, 30, 400, 265, 495);
  background.addColorStop(0, "#413831");
  background.addColorStop(0.55, "#262426");
  background.addColorStop(1, "#111116");
  thumb.fillStyle = background;
  thumb.fillRect(0, 0, 800, 450);
  const render = draw(800, 450, primaryAngle, heightFor(primaryAngle, 800 / 450) * (torch ? 1.04 : 1.15));
  // Pixels stay below the silhouette, with the same ground treatment for every prop.
  for (let y = 265; y < 450; y += 12) {
    thumb.fillStyle = "rgba(228, 209, 179, 0.09)";
    for (let x = 4; x < 800; x += 12) thumb.fillRect(x, y, 2, 2);
  }
  const ground = new THREE.Vector3(center.x, bounds.min.y, center.z).project(camera);
  const shadowY = (1 - ground.y) * 225;
  thumb.save();
  thumb.translate(400, shadowY);
  thumb.scale(1, 0.22);
  const shadow = thumb.createRadialGradient(0, 0, 4, 0, 0, 160);
  shadow.addColorStop(0, "#060509b8"); shadow.addColorStop(1, "#06050900");
  thumb.fillStyle = shadow;
  thumb.fillRect(-160, -160, 320, 320);
  thumb.restore();
  if (chest) thumb.filter = "saturate(0.56) contrast(1.08) brightness(0.89)";
  if (potion) thumb.filter = "saturate(1.27) contrast(1.13)";
  thumb.drawImage(render, 0, 0);
  thumb.filter = "none";
  const images = { "thumb.png": thumb.canvas.toDataURL() };

  if (!thumbOnly) {
    const angles = Array.from({ length: 8 }, (_, index) => index * Math.PI / 4);
    const span = Math.max(...angles.map(angle => heightFor(angle, 1))) * 1.13;
    images["sprites/idle.png"] = draw(256, 256, primaryAngle, heightFor(primaryAngle, 1) * (torch ? 1.04 : 1.14)).toDataURL();
    images["icon.png"] = draw(128, 128, primaryAngle, heightFor(primaryAngle, 1) * 1.2).toDataURL();
    const turntable = canvas2d(1024, 128);
    const pixels = canvas2d(512, 64);
    const cell = canvas2d(64, 64);
    cell.imageSmoothingEnabled = false;
    for (const [index, angle] of angles.entries()) {
      const direction = draw(128, 128, angle, span);
      turntable.drawImage(direction, index * 128, 0);
      cell.clearRect(0, 0, 64, 64);
      cell.drawImage(direction, 0, 0, 64, 64);
      pixels.putImageData(pixelate(cell.getImageData(0, 0, 64, 64)), index * 64, 0);
    }
    images["sprites/turntable-8dir.png"] = turntable.canvas.toDataURL();
    images["sprites/pixel-sheet.png"] = pixels.canvas.toDataURL();
  }
  stage.dispose();
  renderer.dispose();
  return images;
};

function pixelate(image) {
  const { data, width, height } = image;
  const alpha = data.filter((_, index) => index % 4 === 3);
  for (let n = 0; n < alpha.length; n++) {
    const x = n % width, y = Math.floor(n / width), i = n * 4;
    if (alpha[n] < 128) {
      data.fill(0, i, i + 4);
      continue;
    }
    const edge = x === 0 || x === width - 1 || y === 0 || y === height - 1 ||
      [n - 1, n + 1, n - width, n + width].some(index => alpha[index] < 128);
    const shade = edge ? 0.77 : 1.04;
    // Channel ramps keep cool metal, warm wood and saturated gems distinct.
    data[i] = Math.round((data[i] * shade + 5) / 19) * 19;
    data[i+1] = Math.round(data[i+1] * shade / 21) * 21;
    data[i+2] = Math.round((data[i+2] * shade + 4) / 23) * 23;
    data[i+3] = 255;
  }
  return image;
}
