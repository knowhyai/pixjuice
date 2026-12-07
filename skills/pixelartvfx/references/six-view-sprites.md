# Six-view sprites

Choose a preset for the whole scene and keep the same ground anchor across sprites and meshes.
Angles refer to the camera position. The catalog uses +Y up, +Z front and +X right.

| Preset | Azimuth | Elevation | Projection and use |
| --- | ---: | ---: | --- |
| `front-ortho` | 0° | 0° | Orthographic side-scroller and front-on sprites |
| `topdown-30` | 0° | 30° | Orthographic oblique view for frontal terrain and tops |
| `iso-standard` | 45° | ≈35.264° | True orthographic isometric, equal axis foreshortening |
| `iso-low-20` | 45° | 20° | Orthographic oblique view with taller silhouettes |
| `iso-high-60` | 45° | 60° | Orthographic oblique view with clearer ground footprint |
| `low-angle` | 0° | −18° | Perspective at 42° vertical FOV for a low camera |

A strict 2:1 diamond projected from a square orthographic grid at 45° azimuth uses 30° elevation.
Check the geometry against a known tile before using the catalog's true-isometric front as a match for a 2:1 map.

## Select and import

- Use `search_free_assets` with `type: "2d"` and the preset ID. The returned view image is a 64 px PNG when present.
- Download the matching bundle or use the asset page to select a larger render. Keep the published alpha and padding.
- Treat the eight 64 × 64 cells of the dungeon turntable sheet as yaw directions. Use the separate six-view files for camera angles.
- Godot 4: set CanvasItem texture filtering to Nearest, set atlas region size explicitly, and use AnimatedSprite2D for SpriteFrames.
- Unity: use Sprite (2D and UI), Point filtering, no mipmaps for fixed-scale 2D, and a shared pixels-per-unit. Slice a sheet by cell size.
- Phaser 3: use `pixelArt: true` and `roundPixels: true`. Load sheets with fixed cell dimensions or atlases with named rectangles.
- Three.js: set `NearestFilter` on both filters for fixed-scale sprites, disable mipmap generation, and preserve atlas padding.
- Align on an integer render grid after mapping the scene into the viewport. Fit or letterbox the world and let the HUD reflow.

## Match the GLB and the sprite

- Normalize the model's transformed bounds with `minY = 0` and the XZ footprint centered on the placement origin.
- Preserve scene scale and orientation on import. Use a parent placement node to correct offsets and axis conversion once.
- Project the floor anchor from the same placement origin into the reference camera for the sprite pivot.
- Check wall-mounted fixtures against their mounting height. Keep floor anchors and collision shapes independent of the artwork.
- Preview an adjacent pair of tiles with both variants. Check footprints, sorting, silhouette padding, and crisp edges.
