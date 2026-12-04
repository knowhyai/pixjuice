import { MathUtils, OrthographicCamera, PerspectiveCamera, Vector3 } from "three";

/** @param {import("three").Box3} bounds */
export function frameGameViews(bounds) {
  const center = bounds.getCenter(new Vector3());
  const diameter = bounds.getSize(new Vector3()).length();
  if (!Number.isFinite(diameter) || diameter <= 0) throw Error("Empty model bounds");
  const corners = [];
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) corners.push(new Vector3(x, y, z));
    }
  }

  /** @typedef {{ projection: string, azimuth: number, elevation: number, fov?: number }} View */
  /** @typedef {{ halfSpan: number, distance: number }} Frame */
  /** @param {View} view @param {Frame} [frame] */
  function cameraFor(view, frame = fit([view])) {
    const { distance, halfSpan } = frame;
    const near = diameter / 1000;
    const far = diameter * 100;
    const camera = view.projection === "perspective"
      ? new PerspectiveCamera(view.fov ?? 42, 1, near, far)
      : new OrthographicCamera(-halfSpan, halfSpan, halfSpan, -halfSpan, near, far);
    const azimuth = MathUtils.degToRad(view.azimuth);
    const elevation = MathUtils.degToRad(view.elevation);
    camera.position.copy(center).addScaledVector(new Vector3(
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(azimuth) * Math.cos(elevation),
    ), distance);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    return camera;
  }

  // Project the box corners onto each camera basis. For perspective, include
  // the depth of each corner in the minimum distance so the nearest one fits.
  /** @param {View[]} views */
  function fit(views) {
    let halfSpan = 0;
    let distance = diameter;
    for (const view of views) {
      const basis = cameraFor(view, { halfSpan: 1, distance: diameter });
      const tan = Math.tan(MathUtils.degToRad((view.fov ?? 42) / 2));
      for (const corner of corners) {
        const point = corner.clone().applyMatrix4(basis.matrixWorldInverse);
        const span = Math.max(Math.abs(point.x), Math.abs(point.y)) * 1.13;
        halfSpan = Math.max(halfSpan, span);
        distance = Math.max(distance, diameter + point.z + span / tan);
      }
    }
    return { halfSpan, distance };
  }

  return { center, diameter, fit, cameraFor };
}
