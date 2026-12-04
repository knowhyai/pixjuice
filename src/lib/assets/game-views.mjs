// Camera position uses +Z as front, +X as right and +Y as up.
export const ISO_ELEVATION = Math.atan(1 / Math.SQRT2) * 180 / Math.PI;
export const gameViews = Object.freeze([
  { id: "front-ortho", projection: "orthographic", azimuth: 0, elevation: 0 },
  { id: "low-angle", projection: "perspective", azimuth: 0, elevation: -18, fov: 42 },
  { id: "topdown-30", projection: "orthographic", azimuth: 0, elevation: 30 },
  { id: "iso-standard", projection: "orthographic", azimuth: 45, elevation: ISO_ELEVATION },
  { id: "iso-low-20", projection: "orthographic", azimuth: 45, elevation: 20 },
  { id: "iso-high-60", projection: "orthographic", azimuth: 45, elevation: 60 },
].map(view => Object.freeze(view)));

export const defaultGameView = gameViews[3];
export const viewSizes = [256, 64, 128];
export const viewFile = (id, size = 256) => `views/${id}${size === 256 ? "" : `-${size}px`}.png`;
