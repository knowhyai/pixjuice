# VFX and SFX pairing

Use `get_vfx_recipe` for an exact effect ID from the 244-effect catalog and `search_free_assets` with `type: "sfx"` for the sound ID.
These are starting pairs using the 120-clip CC0 DSP library. Audition the sounds in the game mix.

| Event | Pixel effect ID | CC0 DSP sound ID | Shared cue |
| --- | --- | --- | --- |
| Melee swing | `melee/sword-slash` | `sword-whoosh` | Release frame at the blade anchor |
| Critical hit | `impacts/hit-spark` | `critical-hit` | Confirmed contact, even during hitstop |
| Spell explosion | `explosions/big-explosion` | `big-explosion` | First bright frame at impact |
| Chest open | `spawn/coin-drop` | `chest-open` | Latch opens, then loot appears |
| Potion pickup | `holy/heal` | `potion-pickup` | Pickup confirmed at the player |
| Stone footfall | `explosions/dirt-explosion` | `footstep-stone` | Ground contact; use a small muted dust accent |

## Build a mix that reads at speed

- Start the UI bus near −24 LUFS, pickup effects near −20 LUFS, and combat effects near −16 LUFS.
- Compare those tiers over representative rendered sequences. Metering isolated subsecond cues can produce unstable or gated results.
- Use loudness-matched listening for short clips and leave at least 1 dB of true-peak headroom in the busiest mix.
- Keep swing, impact, and reverb on separate voices. Preserve the transient and fade only the noisy or excessive tail.
- Trim pre-roll silence so the attack aligns with the event. Preserve enough release to avoid clicks on cutoffs.
- Pick nearby timbre variants for common contact surfaces and keep pitch variation subtle.
- Apply cooldowns and per-category voice budgets. Prefer the strongest nearby impacts in crowded scenes.
- Start Web Audio after user input, and clear queued sound and loop voices on scene exit.

## Import and verify

- Use recipe frame intervals and pivot coordinates to place the sprite on the same beat as the clip.
- Re-palette a bright effect for the scene and check that its contrast still communicates the event.
- Prefer source WAV for editing and engine import. Use the engine's supported compressed format when shipping.
- Store the selected asset ID, source URL and license. The paired catalog effects and CC0 DSP clips carry separate licenses.
- Compare one example at full speed, with music, on small speakers, and with sound muted for visual readability.

Inspired by [Xyloforge's sound effects guide](https://github.com/Xyloforge/claude-game-skills/blob/31aa45e5a1761fc133cccabf22c7c935346292db/skills/game-asset-pipeline/sfx-guide.md) (MIT).
