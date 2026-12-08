# PixelArtVFX All-Access Studio Pack

Use the included files offline. Start with the engine folder for your project, or
look up files and checksums in `manifest.json`.

## Assets

- `assets/props/<prop>/` contains the GLB, a transparent inventory icon, six
  original-size renders, and packed 64 px and 128 px sheets. Each sheet is three
  columns by two rows. The companion JSON contains the six camera names and
  frame rectangles in top-left pixel coordinates. Use nearest-neighbor filtering.
- `assets/sfx/` contains lossless PCM WAV and FLAC-in-Ogg masters alongside
  Vorbis Ogg game-ready copies. Use WAV with an engine that cannot decode
  Ogg FLAC. The SFX manifest includes timing, loop points, variants, and loudness.
- `assets/vfx/<preset>/` contains a transparent 4×4 sprite sheet and exact
  source settings, including seed, palette and playback timing. The `palettes`
  file contains every procedural palette.
- The file manifest records exact SHA-256 hashes for every packaged input and output.

## Starter projects

- **Godot 4:** import `godot/project.godot`, then press F6 on `demo.tscn`
  or F5. Press Space to replay the hit. Read `godot/HitFeel.gd` for the
  combat-node hookup. Apply `godot/HitFlash.gdshader` via a ShaderMaterial
  on any CanvasItem and animate its `strength` parameter.
- **Unity 2021.2+:** copy `unity/Assets` into a 2D project and choose
  **Tools → PixelArtVFX → Create Hit Feel Demo**. Enter Play mode and click
  the game view to fire a hit. Save the demo scene under your own project
  directory. The runner uses legacy mouse input, so enable the old input
  backend or Both in Player settings. The shader source ships in the same
  folder.
- **Phaser 3.90:** serve the root of this archive with
  `python3 -m http.server 8080` and visit `http://localhost:8080/phaser/`.
  Click or tap to replay the hit. Phaser, shaders, sprites and sound are all
  included locally.

## Updates and support

Return to PixelArtVFX pricing, enter the order ID or checkout reference and
purchase email, and download the current edition when an asset batch ships.
Keep the purchase receipt to restore access on another device. For questions
contact support@pixelartvfx.com. See `LICENSE.txt` and the included upstream
notices before redistributing any part of the pack.
