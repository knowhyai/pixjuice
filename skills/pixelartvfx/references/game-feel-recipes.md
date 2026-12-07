# Game Feel recipes

Measure wall-clock feedback in milliseconds and camera travel in reference-render pixels.
Treat these values as starting points for tuning. Pull a live preset with `get_game_feel_recipe` when integrating.
At 60 fps, 30–80 ms is roughly two to five frames. Keep the intended duration when refresh rate changes.

| Confirmed event | Hitstop | Shake travel and settle time | Flash | Knockback |
| --- | --- | --- | --- | --- |
| Light hit or parry | 30 ms | 1–2 px over 80–100 ms | One rendered frame | Small impulse |
| Standard melee impact | 45–60 ms | 2–4 px over 110–150 ms | One or two rendered frames | Medium impulse away from contact |
| Critical or finisher | 70–80 ms | 4–6 px over 150–220 ms | Two rendered frames | Larger impulse, resistance applies |
| UI, footsteps, ordinary loot | 0 ms | 0 px | Brief local tint if useful | None |

## Timing and motion

- Give each event a stable ID. Confirm contact once, start audio and local VFX, then suspend only the intended simulation.
- Recover from hitstop using a real-time deadline. If impacts overlap, keep one deadline with a capped extension.
- For the table's settle times, let `k = ln(100) / settleSeconds` and decay with `A * exp(-k * elapsedSeconds)`.
- Apply that envelope to a bounded directional kick or smooth oscillation. At one percent of peak, clear the additive offset.
- Drive the offset from the current follow camera transform. Keep look-ahead, world bounds and HUD rendering separate.
- Flash a material that preserves the victim's alpha and restore the previous material on completion or interruption.
- Apply knockback in world units on resume. Start from a tuned velocity impulse, then apply `v *= exp(-damping * simDelta)`.
- Use a stable contact normal for glancing or stationary hits. Test walls, blocked or invulnerable targets, and boss resistance.

## Repeated feedback

- Give the opening hits a small cue and reserve the strongest combination for the finisher.
- Gate duplicate audio and particle spawns within the same event. Cap the total shake contributed by multiple hits.
- Reduce shake and flash independently for motion-sensitive players. Preserve a small contact sprite, sound, or local icon.
- Keep focus, UI, input buffering, audio and accessibility feedback responsive during a pause.
- Test both isolated hits and repeated inputs at the scene's intended frame rate. Watch for accumulated camera drift.

Inspired by [Xyloforge's action combat guide](https://github.com/Xyloforge/claude-game-skills/blob/31aa45e5a1761fc133cccabf22c7c935346292db/skills/game-detail-bar/genres/action-combat.md) (MIT).
