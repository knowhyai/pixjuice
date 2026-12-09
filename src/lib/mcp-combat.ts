import type { COMBAT_ACTIONS, Engine } from "./mcp-contract.ts";

type Action = typeof COMBAT_ACTIONS[number];

type Impact = {
  stop: number; shake: number; flash: number; settle: number; count: number; speed: number;
  arc: number; life: number; travel: number; clip: string; attack: number; decay: number;
  sustain: number; release: number; gain: number; ink: string; cue: string;
};

const impacts: Record<Action, Impact> = {
  "melee-slash": { stop: 4, shake: 4, flash: 2, settle: 12, count: 9, speed: 135, arc: 70, life: 11, travel: 13,
    clip: "sword-hit", attack: 2, decay: 42, sustain: .18, release: 62, gain: -5, ink: "#fff4de", cue: "Aim the fan along the blade tangent." },
  "projectile-hit": { stop: 2, shake: 2, flash: 1, settle: 8, count: 6, speed: 170, arc: 48, life: 8, travel: 9,
    clip: "damage-thud", attack: 1, decay: 24, sustain: .12, release: 45, gain: -8, ink: "#f8efd6", cue: "Anchor the fan where the projectile first intersects the hurtbox." },
  "boss-slam": { stop: 7, shake: 8, flash: 2, settle: 20, count: 18, speed: 105, arc: 180, life: 17, travel: 22,
    clip: "big-explosion", attack: 3, decay: 76, sustain: .24, release: 146, gain: -4, ink: "#ffd3a0", cue: "Start the ground fan at the slam anchor. Keep the damage telegraph readable." },
  "parry-block": { stop: 3, shake: 3, flash: 1, settle: 9, count: 8, speed: 155, arc: 96, life: 10, travel: 5,
    clip: "shield-block-clang", attack: 1, decay: 32, sustain: .19, release: 102, gain: -7, ink: "#e8f7ff", cue: "Center the fan on the shield normal. Apply recoil to the attacker." },
  "magic-burst": { stop: 4, shake: 5, flash: 2, settle: 15, count: 14, speed: 115, arc: 360, life: 14, travel: 16,
    clip: "fireball-impact", attack: 4, decay: 58, sustain: .22, release: 124, gain: -6, ink: "#edd9ff", cue: "Spawn radially from the contact point and keep the rim palette below the core value." },
  "dash-dodge": { stop: 0, shake: 0, flash: 0, settle: 10, count: 5, speed: 76, arc: 36, life: 9, travel: 0,
    clip: "dash", attack: 3, decay: 45, sustain: .15, release: 64, gain: -9, ink: "#ffffff", cue: "Anchor at the dash origin and point opposite movement. Use the existing dash state for displacement." },
};

const fps = 60;
const ms = (frames: number) => Math.round(frames * 1000 / fps * 1000) / 1000;
const round = (value: number) => Math.round(value * 1000) / 1000;

function integrationCode(engine: Engine, lastFrame: number): string {
  switch (engine) {
    case "godot": return `# In a Node script: wire apply_frame to the returned timeline rows.
# Set simulation gates, visual offsets and SFX in the callback.
func play_impact(apply_frame: Callable) -> void:
    var started := Time.get_ticks_usec()
    var next := 0
    while next <= ${lastFrame}:
        var elapsed := Time.get_ticks_usec() - started
        var frame := mini(${lastFrame}, int(elapsed * 60.0 / 1000000.0))
        while next <= frame:
            apply_frame.call(next)
            next += 1
        if next <= ${lastFrame}:
            await get_tree().process_frame`;
    case "unity": return `// In a MonoBehaviour. StartCoroutine(PlayImpact(ApplyFrame)).
System.Collections.IEnumerator PlayImpact(System.Action<int> applyFrame) {
    var started = UnityEngine.Time.realtimeSinceStartupAsDouble;
    var next = 0;
    while (next <= ${lastFrame}) {
        var frame = System.Math.Min(${lastFrame}, (int)((UnityEngine.Time.realtimeSinceStartupAsDouble - started) * 60));
        while (next <= frame) applyFrame(next++);
        if (next <= ${lastFrame}) yield return null;
    }
}`;
    case "phaser":
    case "canvas": {
      const phaser = engine === "phaser";
      return `// Apply each returned timeline row to your game state and presentation.
function playImpact(${phaser ? "scene, " : ""}applyFrame) {
  const start = performance.now();
  let next = 0;
  function update() {
    const frame = Math.min(${lastFrame}, Math.floor((performance.now() - start) * 60 / 1000));
    while (next <= frame) applyFrame(next++);
    ${phaser ? `if (next > ${lastFrame}) scene.events.off('postupdate', update);` : `if (next <= ${lastFrame}) requestAnimationFrame(update);`}
  }
  ${phaser ? "scene.events.on('postupdate', update);" : ""}
  update();
}`;
    }
  }
}

export function combatHitFeel(action: Action, engine: Engine) {
  const p = impacts[action];
  const duration = Math.max(p.settle, p.life);
  const knockbackCurve = {
    distancePx: p.travel,
    axis: "Away from the impact normal on the gameplay plane",
    startsAtFrame: p.stop,
    endsAtFrame: p.settle,
    easing: "easeOutCubic",
    formula: "offset = distancePx * (1 - (1 - clamp((frame - startsAtFrame) / (endsAtFrame - startsAtFrame), 0, 1)) ^ 3)",
  };
  const timeline = Array.from({ length: duration + 1 }, (_, frame) => {
    const fade = Math.max(0, 1 - frame / p.settle) ** 2 * p.shake;
    const angle = frame * Math.PI * .73;
    const t = Math.min(1, Math.max(0, (frame - p.stop) / (p.settle - p.stop)));
    return {
      frame, atMs: ms(frame), freezeSimulation: frame < p.stop,
      cameraOffsetPx: [Math.round(fade * Math.cos(angle)), Math.round(.65 * fade * Math.sin(angle))],
      flash: frame < p.flash, emitParticles: frame === 0 ? p.count : 0, triggerSfx: frame === 0,
      knockbackOffsetPx: round(p.travel * (1 - (1 - t) ** 3)),
    };
  });
  return {
    action, engine, referenceFps: fps, contactFrame: 0, hitstopMs: ms(p.stop), screenShakePx: p.shake,
    flashFrames: p.flash, flashColor: p.ink, particleBurst: {
      frame: 0, count: p.count, speedPxPerSecond: p.speed, spreadDegrees: p.arc, lifeFrames: p.life,
      sizePx: [1, 3], anchor: "confirmed impact position", placement: p.cue,
    },
    knockbackCurve, timeline,
    sfxEnvelope: {
      startMs: 0, clip: p.clip, attackMs: p.attack, decayMs: p.decay, sustainGain: p.sustain, holdMs: 0,
      releaseMs: p.release, gainDb: p.gain, leadingSilenceMaxMs: 5,
      integration: "Audition the dry clip first. Use the envelope to synthesize or trim a matching transient and schedule it once at frame zero on the audio clock.",
    },
    code: integrationCode(engine, duration),
    integration: [
      "Run after confirmed contact. The snippet calls ApplyFrame with each row index even if the render skips a frame.",
      "Gate actor simulation with freezeSimulation. Keep rendering, input buffering and audio on real time. Convert logical camera pixels at the render boundary.",
      "Apply knockback as the difference between successive offsets through collision-aware motion. Keep the final actor position and reset camera/flash at the last row.",
      "Use one impact controller for overlaps and reset presentation on cancellation. With reduced motion set camera offset to zero and keep one brief tint plus the audio cue.",
    ],
  };
}
