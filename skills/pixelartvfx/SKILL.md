---
name: pixelartvfx
description: Build cohesive pixel-art game scenes and tune game feel with PixelArtVFX assets, VFX recipes, and 150 commercial-free sound effects (120 CC0 code DSP + 30 Apache-2.0 realistic Foley). Use for combat impact, loot feedback, six-view dungeon props, and sprite import in Godot 4, Unity, Phaser 3, or Three.js.
---

# PixelArtVFX

Use this workflow for one playable event or scene at a time.
Start from the project's existing engine, camera, pixel grid, and art direction.
Identify the confirmed event, contact point, expected response, and target device.
Aim to deliver importable assets, a working trigger, and a reproducible playtest.

## Connect the catalog

Use the PixelArtVFX Streamable HTTP MCP endpoint at https://pixelartvfx.com/api/mcp.
MCP v2.3 exposes ten read-only tools and requires no API key or approval.
Use the connected client tool and its discovered schema when available.

- Claude Code: `claude mcp add --transport http pixelartvfx https://pixelartvfx.com/api/mcp`
- Codex: `codex mcp add pixelartvfx --url https://pixelartvfx.com/api/mcp`
- Cursor: use `{"mcpServers":{"pixelartvfx":{"url":"https://pixelartvfx.com/api/mcp"}}}` in the appropriate MCP configuration.
- See the [MCP setup and inspector](https://pixelartvfx.com/mcp/) for other clients and HTTP examples.

If MCP is unavailable, use the site's [asset shelf](https://pixelartvfx.com/free-assets/props/),
[Pixel UI Kit](https://pixelartvfx.com/free-assets/ui-kit/), [effect catalog](https://pixelartvfx.com/effects/), and [Game Feel lab](https://pixelartvfx.com/game-feel/).
Distinguish assets you verified from candidates still awaiting verification.

## Start with a vague brief

1. Call `clarify_game_juice_brief` with a short `brief` or open the three-step guide on the MCP page.
2. Ask its questions about perspective, engine, polish gap, and pixel density. Offer the recommended defaults. Send the complete `answers` object back when the choices are agreed.
3. Follow the returned `calls` in order. Each contains the exact tool name and JSON arguments. An explicit brief such as “Godot 4 isometric boss slam at 64px” goes directly to a plan.

Use `design_combat_hit_feel` for a contact-frame timeline, hitstop, knockback, particles, and an engine adapter.
Use `design_ui_hud_juice` for timed HUD tracks, snapping, reduced-motion variants, and matching CC0 9-Slice UI Kit sprites.
Use `plan_cohesive_sprite_pack` for the dark-fantasy kit checklist, six camera specs, and published matching sprites.
Use `get_pixel_vfx_craft` for a focused technique such as `audio-hitstop-sync` or `pixel-perfect-scaling`.
Browse `pixelartvfx://crafts/{slug}` and `pixelartvfx://perspectives/{view}` for reference data.
The MCP prompt picker includes **Socratic game juice kickoff** and **Polish boss combat**.

## 1. Lock the art direction and camera

Record the palette, materials, outline treatment, pixel density, lighting, and ground anchor.
Use a single matching dark-fantasy kit where it fits the project.
Choose one camera preset for the scene and use sprites rendered for that preset.

| View ID | Azimuth / elevation | Projection |
| --- | --- | --- |
| `front-ortho` | 0° / 0° | Orthographic |
| `topdown-30` | 0° / 30° | Orthographic |
| `iso-standard` | 45° / ≈35.264° | Orthographic true isometric |
| `iso-low-20` | 45° / 20° | Orthographic low oblique |
| `iso-high-60` | 45° / 60° | Orthographic high oblique |
| `low-angle` | 0° / −18° | Perspective, 42° FOV |

For a strict 2:1 tile grid, match the project's dimetric projection.
The catalog's true-isometric preview and a strict 2:1 footprint have different slopes.
Check a placed sprite against the tile diamond or render a matching view from the GLB.

Call `search_free_assets` with an English or Chinese term or a known ID.
Use `type: "2d"` with `view` for a specific sprite, or `type: "3d"` for the GLB.
For example, use `{"query":"dungeon-stone-arch","type":"2d","view":"iso-standard","limit":2}`.
Search by name or material and check the returned `category` for `buildings` and `props`.
Use `type: "sfx"` for sound and `type: "icon"` for icons, omitting the camera filter for both.

The twelve matching entries can be looked up by these IDs:

- Buildings: `stone-watchtower`, `blacksmith-forge-hut`, `dungeon-stone-arch`, `rune-altar-shrine`.
- Props: `chest-wood`, `barrel-wood`, `gold-pile`, `torch-wall`, `potion-health`, `knight-shield`, `potion-mana`, `dungeon-iron-sword`.
- Pixel UI Kit (36 CC0 9-Slice PNGs across `bars`, `panels`, `slots`, `buttons`, `badges`, `overlays` with 5 live palettes at `/free-assets/ui-kit/`): search with `type: "2d"` using English, Chinese, Japanese, Korean, or Spanish UI terms such as `hp bar`, `9-slice`, `inventory slot`, `血条`, `背包`, `弹窗`, or `体力バー`.

Prefer `viewDownloadUrl` for a fixed-view sprite. Use the bundle when the project needs
larger renders, the turntable sheet, the GLB, or the corresponding license.
Confirm the asset ID, angle, scale, style, and license before importing.

## 2. Build the VFX, SFX, and feel together

Start from a short description of a single trigger such as a confirmed sword hit.
Call `compose_juice_pack` with a genre, event, and engine.
For example, use `{"genre":"action-roguelike","event":"melee sword hit","engine":"godot"}`.
Supported pack and Game Feel engines are `godot`, `unity`, `phaser`, and `canvas`.
For Three.js, request `canvas` for timing and adapt it to the scene's existing update loop.

Call `get_vfx_recipe` for the effect ID and desired engine.
The 244 catalog effects provide frame size, frame count, FPS, grid, pivot, and loop settings.
Keep the effect attached to a gameplay anchor and use the returned export settings.
Check candidate packs for missing or weak matches and pick exact assets when needed.

Call `get_game_feel_recipe` for `subtle`, `crisp`, or `heavy` to refine the impact.
Read the returned hitstop, shake, flash, and knockback parameters in their original units.
Treat presets as starting points and recheck durations against the project's action cadence.
For an exact clip, search `type: "sfx"` by event or sample ID and check the returned `license` before importing.
The library offers 150 commercial-free clips, strictly partitioned by license: 120 pure-code DSP clips under CC0 1.0 (108 themes plus 12 alternate takes across 14 categories, zero AI) plus 30 realistic dark-fantasy Foley masters under Apache-2.0 (OpenMOSS MOSS-SoundEffect-v2.0, 48 kHz WAV, 6 categories including 5 seamless ambience loops at `/free-assets/sounds/realistic/`).
Search ui, pickup, movement, melee, impact, magic, dungeon, game-state, retro-8bit, boss-monsters, scifi-laser, loot-progression, dialogue-voices, ambience-weather, or realistic Foley terms (`dragon roar`, `sword clash`, `armor clank`, `stone door`, `potion break`, `campfire`). Use WAV loop points for continuous ambience.

Play swing audio and trails on release, then apply impact feedback once on confirmed contact.
Align the burst, hit sound, flash, and shake to that event before tuning their intensity.
Keep UI, input buffering, audio, and shake on a clock that continues through hitstop.
Route repeated impacts through a shared controller so they restore the correct prior state.

## 3. Import into the engine

Open the one reference that matches the current decision. Consult another if the task changes.

- [Game Feel recipes](references/game-feel-recipes.md) for hitstop, shake, flash, knockback, and combo tuning.
- [VFX and SFX pairing](references/vfx-sfx-pairing.md) for event timing, clip choice, loudness, and voice limits.
- [Six-view sprites](references/six-view-sprites.md) for camera matching, pixel filtering, imports, and origin alignment.

Use `search_templates_and_guides` when a published engine example would help.
Import sheets with the actual grid and pivot. Slice an atlas by its named frame rectangles.
Use nearest or point texture filtering and integer display scaling where the target viewport allows.
Keep gameplay in the engine's simulation units and convert recipe pixel offsets at the render boundary.
Use alternate layouts or letterboxing when the narrow viewport cannot fit the intended pixel scale.
Keep HUD orientation and screen edges independent of camera shake.

- Godot 4: use nearest canvas textures and SpriteFrames on AnimatedSprite2D.
- Unity: use Point filtering and the project's pixels-per-unit, with consistent sprite pivots.
- Phaser 3: use pixelArt and load the atlas or sheet with its true frame geometry.
- Three.js: use nearest minification and magnification, correct atlas UVs, and an independent HUD.

Keep the transient sound attack in sync with the rendered contact frame.
Trim excess silence and preserve the tail with a short release where needed.
Record asset IDs, source URLs, import settings, and licenses next to the integration.
Retain CC0 provenance, keep MIT notices for MIT effects, and keep Apache-2.0 license + NOTICE files when redistributing the 30 realistic Foley clips.

## 4. Verify the feel in play

Profile a representative viewport and device against 16.67 ms per frame at 60 fps.
Record a quiet baseline, then repeat several hits, pickups, or overlapping bursts.
Use bounded particle and voice pools. Set caps with the target device's measured budget.
Exercise a miss, a normal hit, a heavy hit, overlapping hits, and interruption during hitstop.
Confirm there are no stuck time scales, offsets, flash materials, or looping voices.

Inspect 1× and scaled output for crisp edges, clean transparency, and stable ground contact.
Check visible HUD bounds and touch access at the narrowest supported viewport.
Compare default and reduced-motion settings for a readable contact cue in both.
Confirm the chosen sources and licensed files are present in the delivered project.
Report the tested scene, device, frame timing, peak particle count, and any untested cases.

This workflow draws on the action-feedback and audio timing ideas in [Xyloforge's claude-game-skills](https://github.com/Xyloforge/claude-game-skills) (MIT).
