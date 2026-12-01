// Pure simulation for the /game-feel/ sandbox — no DOM, no canvas. The demo
// renderer (sandbox-demo.ts) steps this world at a fixed 60 Hz and draws what it
// reads back; the unit tests drive it directly to prove every slider reaches the
// simulation.
//
// Two clocks, on purpose:
//   real time — hit stop countdown, flash frames, screen shake. These must keep
//               ticking while the world is frozen, or the freeze would freeze
//               itself, the flash would never be seen and the shake would lock.
//   sim time  — the swing, knockback, the squash spring and the sparks. This is
//               the clock that stops for the hit stop.

import type { SandboxParams } from "./sandbox-params";

export const FRAME = 1 / 60;

/** Logical pixel canvas — small, so every pixel reads as a pixel after scaling. */
export const VIEW_W = 160;
export const VIEW_H = 90;
export const GROUND_Y = 74;

export const ATTACKER_X = 62;
export const VICTIM_HOME_X = 100;
export const WALL_X = 146;
export const IMPACT_X = VICTIM_HOME_X - 9;
export const IMPACT_Y = GROUND_Y - 13;

/** Attacker swing frames before contact. */
export const WINDUP_FRAMES = 7;

/** Below this speed the victim counts as at rest (px/s). */
export const STOP_SPEED = 12;
/** Walk-back speed once the victim has stopped (px/s). */
export const RETURN_SPEED = 36;

/** Damped spring behind the squash: a little overshoot, so stretch follows squash. */
export const SQUASH_STIFFNESS = 230;
export const SQUASH_DAMPING = 12.5;

export const SPARK_GRAVITY = 420;

// ---- screen shake -----------------------------------------------------------------

export interface ShakePose {
  x: number;
  y: number;
}

/** Amplitude envelope below this counts as settled. */
export const SHAKE_FLOOR = 0.01;

/**
 * Smooth layered sines under an exponential envelope — never fresh random
 * per frame, which reads as a glitch rather than as weight.
 */
export function shakePose(t: number, amp: number, decay: number, freq: number): ShakePose {
  if (!(t > 0) || !(amp > 0)) return { x: 0, y: 0 };
  const env = Math.exp(-decay * t);
  if (env < SHAKE_FLOOR) return { x: 0, y: 0 };
  const w = 2 * Math.PI * freq * t;
  return { x: amp * env * Math.sin(w), y: amp * 0.6 * env * Math.sin(w * 1.27 + 1.9) };
}

/** Real milliseconds until a shake with this decay has faded to SHAKE_FLOOR. */
export function shakeSettleMs(decay: number): number {
  return (Math.log(1 / SHAKE_FLOOR) / Math.max(decay, 1e-6)) * 1000;
}

// ---- squash & stretch ----------------------------------------------------------------

/** Width / height multipliers for a spring displacement (1 = full squash, negative = stretch). */
export function squashScale(squash: number, amount: number): { x: number; y: number } {
  const s = Math.max(-0.5, squash);
  return { x: 1 + 0.4 * amount * s, y: 1 - 0.5 * amount * s };
}

// ---- sparks ----------------------------------------------------------------------------

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  big: boolean;
  tone: 0 | 1;
}

/**
 * Small deterministic PRNG for visual particles only (never for security): a
 * hit replays identically for tests and screenshots.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- world ------------------------------------------------------------------------------

export type HitPhase = "idle" | "windup" | "freeze" | "react";

/** What the last hit was played with — the on-page readout under the canvas. */
export interface HitSnapshot {
  hitstopMs: number;
  shakeAmp: number;
  shakeDecay: number;
  flashFrames: number;
  knockForce: number;
  knockDamp: number;
  squashAmount: number;
  sparkCount: number;
}

export interface StepResult {
  /** Sim seconds the world advanced — 0 while frozen for hit stop. */
  simDt: number;
  /** True on the single step where the hit landed. */
  impacted: boolean;
}

export class SandboxWorld {
  phase: HitPhase = "idle";
  /** Frames since trigger() — drives the attacker's swing. */
  swingFrame = 0;
  /** Real seconds since the last impact; negative when no hit is in flight. */
  sinceImpact = -1;
  /** Real frames of solid-silhouette flash left. */
  flashLeft = 0;
  /** Victim offset from its resting spot, and its velocity (px, px/s). */
  victimX = 0;
  victimVX = 0;
  /** Squash spring: 1 at impact, oscillates back to 0. */
  squash = 0;
  squashV = 0;
  sparks: Spark[] = [];
  lastHit: HitSnapshot | null = null;
  hits = 0;

  private windupLeft = 0;
  private freezeLeft = 0;
  /** Knockback damping captured at impact, so a slider move mid-flight never rewrites a hit in progress. */
  private knockDamp = 0;
  private rand: () => number;

  constructor(seed = 7) {
    this.rand = mulberry32(seed);
  }

  /** True while a new trigger would be dropped (mid-swing or frozen). */
  get busy(): boolean {
    return this.phase === "windup" || this.phase === "freeze";
  }

  get flashOn(): boolean {
    return this.flashLeft > 0;
  }

  /** Start a swing. Returns false when the previous hit is still landing. */
  trigger(): boolean {
    if (this.busy) return false;
    this.phase = "windup";
    this.windupLeft = WINDUP_FRAMES * FRAME;
    this.swingFrame = 0;
    return true;
  }

  /**
   * Advance by real seconds. The caller feeds fixed FRAME steps and draws after
   * each one, so flash frames are exact.
   */
  step(realDt: number, p: SandboxParams): StepResult {
    // real-clock layers tick first, so a flash set by this step's impact is
    // visible for exactly flashFrames rendered frames
    if (this.sinceImpact >= 0) this.sinceImpact += realDt;
    if (this.flashLeft > 0) this.flashLeft--;

    this.swingFrame++;
    let impacted = false;
    // the swing runs on the real clock: nothing is frozen while the arm moves
    if (this.phase === "windup") {
      this.windupLeft -= realDt;
      if (this.windupLeft <= 0) {
        impacted = true;
        this.impact(p);
      }
    }

    let simDt = FRAME;
    if (this.phase === "freeze") {
      this.freezeLeft -= realDt;
      // a 1 µs tolerance: an exact number of frames (250 ms = 15) must not
      // freeze for a 16th because of floating-point dust
      if (this.freezeLeft <= 1e-6) {
        this.freezeLeft = 0;
        this.phase = "react";
      }
      simDt = 0;
    }
    if (simDt > 0) this.advanceWorld(simDt);
    if (this.phase === "react" && this.settled()) this.phase = "idle";
    return { simDt, impacted };
  }

  private impact(p: SandboxParams): void {
    this.hits++;
    this.sinceImpact = 0;
    if (p.flash.on) this.flashLeft = p.flash.flashFrames;
    if (p.knockback.on) {
      this.victimVX = p.knockback.knockForce;
      this.knockDamp = p.knockback.knockDamp;
    }
    if (p.squash.on) {
      this.squash = 1;
      this.squashV = 0;
    }
    if (p.sparks.on && p.sparks.sparkCount > 0) this.spawnSparks(p.sparks.sparkCount);
    this.lastHit = {
      hitstopMs: p.hitStop.hitstopMs,
      shakeAmp: p.shake.shakeAmp,
      shakeDecay: p.shake.shakeDecay,
      flashFrames: p.flash.flashFrames,
      knockForce: p.knockback.knockForce,
      knockDamp: p.knockback.knockDamp,
      squashAmount: p.squash.squashAmount,
      sparkCount: p.sparks.sparkCount,
    };
    if (p.hitStop.on && p.hitStop.hitstopMs > 0) {
      this.freezeLeft = p.hitStop.hitstopMs / 1000;
      this.phase = "freeze";
    } else {
      this.phase = "react";
    }
  }

  private spawnSparks(count: number): void {
    // a cone along the hit direction (+x) — an isotropic burst reads as confetti
    for (let i = 0; i < count; i++) {
      const angle = (-25 + this.rand() * 70) * (Math.PI / 180);
      const speed = 50 + this.rand() * 110;
      const life = 0.22 + this.rand() * 0.24;
      this.sparks.push({
        x: IMPACT_X,
        y: IMPACT_Y + (this.rand() - 0.5) * 8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        life,
        max: life,
        big: this.rand() < 0.3,
        tone: this.rand() < 0.6 ? 0 : 1,
      });
    }
  }

  private advanceWorld(dt: number): void {
    // knockback: exponential damping, a wall at the arena's edge, then walk back.
    // Integrated exactly per step, so the travel is force ÷ damping.
    if (this.victimVX !== 0) {
      const kept = Math.exp(-this.knockDamp * dt);
      this.victimX += this.knockDamp > 0 ? (this.victimVX * (1 - kept)) / this.knockDamp : this.victimVX * dt;
      this.victimVX *= kept;
      if (VICTIM_HOME_X + this.victimX >= WALL_X) {
        this.victimX = WALL_X - VICTIM_HOME_X;
        this.victimVX *= -0.3;
      }
      if (Math.abs(this.victimVX) < STOP_SPEED) this.victimVX = 0;
    } else if (this.victimX !== 0) {
      const step = Math.sign(this.victimX) * Math.min(Math.abs(this.victimX), RETURN_SPEED * dt);
      this.victimX = Math.abs(this.victimX - step) < 1e-9 ? 0 : this.victimX - step;
    }

    // squash spring: damped oscillator from 1 back to 0
    if (this.squash !== 0 || this.squashV !== 0) {
      const accel = -SQUASH_STIFFNESS * this.squash - SQUASH_DAMPING * this.squashV;
      this.squashV += accel * dt;
      this.squash += this.squashV * dt;
      if (Math.abs(this.squash) < 0.004 && Math.abs(this.squashV) < 0.05) {
        this.squash = 0;
        this.squashV = 0;
      }
    }

    // sparks on sim time, bouncing once on the floor
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy += SPARK_GRAVITY * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y >= GROUND_Y - 1) {
        s.y = GROUND_Y - 1;
        s.vy *= -0.4;
        s.vx *= 0.6;
      }
    }
  }

  private settled(): boolean {
    return this.victimX === 0 && this.victimVX === 0 && this.squash === 0 && this.squashV === 0 && this.sparks.length === 0;
  }
}
