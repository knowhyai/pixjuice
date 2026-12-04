// R4-C: the Game Feel sandbox (/game-feel/) — the parameter model, the simulation
// every slider reaches, the share token, the Godot 4 / Unity / Phaser code that
// carries the live numbers, the five-language copy and (after a build) the static
// pages, their FAQ JSON-LD and their crawlable prose.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import ts from "typescript";
import { runnerImport } from "./r4b-helpers.mjs";

const loadTs = async (file) => {
  const out = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  return import("data:text/javascript;base64," + Buffer.from(out).toString("base64"));
};
const load = (file) => runnerImport(file).then((r) => r.module);

const P = await load("./src/feel/sandbox-params.ts");
const S = await load("./src/feel/sandbox-sim.ts");
const SH = await load("./src/feel/sandbox-share.ts");
const CG = await load("./src/feel/sandbox-codegen.ts");

const { PRESETS, DEFAULT_PARAMS, SANDBOX_SLIDERS, SANDBOX_SLIDER_PATHS, SANDBOX_FLAG_PATHS, cloneParams, getPath, setPath, matchingPreset } = P;
const { FRAME, SandboxWorld, shakePose, shakeSettleMs, squashScale, VICTIM_HOME_X, WALL_X, STOP_SPEED } = S;
const { serializeSandbox, parseSandbox, readRecipeParam, buildRecipeUrl } = SH;
const { godotHitFeel, unityHitFeel, unityHitFlashShader, phaserHitFeel, buildSandboxCodeTabs } = CG;

const lookup = (dict, key) => key.split(".").reduce((node, k) => (node && typeof node === "object" ? node[k] : undefined), dict);
const deepKeys = (obj, prefix = "") =>
  Object.entries(obj).flatMap(([k, v]) => (v && typeof v === "object" ? deepKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`])).sort();

/** A custom tune with values that appear in no preset, so every number in the output is traceable. */
const TUNE = {
  hitStop: { on: true, hitstopMs: 120 },
  shake: { on: true, shakeAmp: 18, shakeDecay: 6.5, shakeFreq: 27 },
  flash: { on: true, flashFrames: 3, flashColor: "red" },
  knockback: { on: true, knockForce: 450, knockDamp: 5.5 },
  squash: { on: true, squashAmount: 0.45 },
  sparks: { on: true, sparkCount: 26 },
};

const onGrid = (v, key) => {
  const m = SANDBOX_SLIDERS[key];
  return v >= m.min && v <= m.max && Math.abs((v - m.min) / m.step - Math.round((v - m.min) / m.step)) < 1e-6;
};

/** Trigger one hit and step it for `seconds`; returns a per-frame log of what the world did. */
function playHit(p, seconds = 3, seed = 7) {
  const world = new SandboxWorld(seed);
  assert.equal(world.trigger(), true);
  const log = [];
  for (let i = 0; i < seconds * 60; i++) {
    const r = world.step(FRAME, p);
    log.push({ simDt: r.simDt, impacted: r.impacted, flash: world.flashLeft, x: world.victimX, v: world.victimVX, squash: world.squash, sparks: world.sparks.length });
  }
  return { world, log };
}
const quiet = (p, over = {}) => ({ ...cloneParams(p), squash: { on: false, squashAmount: 0 }, sparks: { on: false, sparkCount: 0 }, ...over });

// ---- parameter model ---------------------------------------------------------------------

test("game-feel: three presets sit on the slider grid, differ from each other, and Crisp is the default", () => {
  for (const [id, p] of Object.entries(PRESETS)) {
    for (const { path, key } of SANDBOX_SLIDER_PATHS) assert.ok(onGrid(Number(getPath(p, path)), key), `${id} ${path}`);
    assert.equal(matchingPreset(p), id);
  }
  assert.deepEqual(Object.keys(PRESETS), ["subtle", "crisp", "heavy"]);
  assert.deepEqual(DEFAULT_PARAMS, PRESETS.crisp);
  assert.ok(PRESETS.subtle.hitStop.hitstopMs < PRESETS.crisp.hitStop.hitstopMs && PRESETS.crisp.hitStop.hitstopMs < PRESETS.heavy.hitStop.hitstopMs);
  assert.ok(PRESETS.subtle.shake.shakeAmp < PRESETS.heavy.shake.shakeAmp);
  assert.ok(PRESETS.subtle.knockback.knockForce < PRESETS.heavy.knockback.knockForce);
  // the ranges table on the page quotes the presets: keep the three columns in step with the data
  const html = readFileSync("game-feel/index.html", "utf8");
  for (const [id, p] of Object.entries(PRESETS)) {
    const row = (labelKey) => {
      const at = html.indexOf(`data-i18n="${labelKey}"`);
      return html.slice(html.indexOf("</th>", at), html.indexOf("</tr>", at));
    };
    assert.ok(row("gf.pHitstop").includes(`<td>${p.hitStop.hitstopMs}</td>`), `${id} hit stop in the table`);
    assert.ok(row("gf.pShakeAmp").includes(`<td>${p.shake.shakeAmp}</td>`), `${id} shake amp in the table`);
    assert.ok(row("gf.pShakeDecay").includes(`<td>${p.shake.shakeDecay}</td>`), `${id} shake decay in the table`);
    assert.ok(row("gf.pShakeFreq").includes(`<td>${p.shake.shakeFreq}</td>`), `${id} shake freq in the table`);
    assert.ok(row("gf.pKnockForce").includes(`<td>${p.knockback.knockForce}</td>`), `${id} knock force in the table`);
    assert.ok(row("gf.pKnockDamp").includes(`<td>${p.knockback.knockDamp}</td>`), `${id} knock damp in the table`);
    assert.ok(row("gf.pSquash").includes(`<td>${p.squash.squashAmount.toFixed(2)}</td>`), `${id} squash in the table`);
    assert.ok(row("gf.pSparks").includes(`<td>${p.sparks.sparkCount}</td>`), `${id} sparks in the table`);
  }
});

// ---- every slider reaches the simulation ----------------------------------------------------

test("game-feel sim: hitstopMs is exactly the number of frozen simulation frames", () => {
  for (const ms of [40, 70, 120, 160, 250, 300]) {
    const p = quiet(PRESETS.crisp, { hitStop: { on: true, hitstopMs: ms }, flash: { on: false, flashFrames: 0, flashColor: "white" } });
    const { log } = playHit(p, 1);
    const impactAt = log.findIndex((f) => f.impacted);
    assert.ok(impactAt >= 6 && impactAt <= 8, "the swing lands after about seven frames");
    const frozen = log.slice(impactAt).filter((f) => f.simDt === 0).length;
    assert.equal(frozen, Math.ceil(ms / (1000 / 60) - 1e-9), `${ms} ms`);
    assert.ok(frozen > 0, `${ms} ms freezes the world`);
  }
  // the switch and the zero value both skip the freeze
  for (const hitStop of [{ on: false, hitstopMs: 120 }, { on: true, hitstopMs: 0 }]) {
    const { log } = playHit(quiet(PRESETS.crisp, { hitStop }), 1);
    assert.equal(log.filter((f) => f.simDt === 0).length, 0);
  }
  // while frozen, the sim clock is what stops: the victim does not move until the freeze ends
  const heavy = playHit(quiet(PRESETS.heavy), 1).log;
  const at = heavy.findIndex((f) => f.impacted);
  assert.ok(heavy.slice(at, at + 9).every((f) => f.x === 0), "no knockback during the 160 ms freeze");
  assert.ok(heavy[at + 12].x > 0, "knockback starts once the freeze is over");
});

test("game-feel sim: flashFrames is exactly the number of rendered frames of flash, counted outside the freeze", () => {
  for (const frames of [0, 1, 2, 5, 12]) {
    const p = quiet(PRESETS.heavy, { flash: { on: true, flashFrames: frames, flashColor: "yellow" } });
    const { log } = playHit(p, 1);
    assert.equal(log.filter((f) => f.flash > 0).length, frames, `${frames} frames`);
    // the flash is visible during the hit stop, not after it
    if (frames > 0) {
      const at = log.findIndex((f) => f.impacted);
      assert.ok(log.slice(at, at + Math.min(frames, 10)).every((f) => f.flash > 0), "flash shows while frozen");
    }
  }
  const off = playHit(quiet(PRESETS.heavy, { flash: { on: false, flashFrames: 5, flashColor: "yellow" } }), 1).log;
  assert.equal(off.filter((f) => f.flash > 0).length, 0);
});

test("game-feel sim: shake amplitude, decay and frequency each change the camera offset", () => {
  const mag = (pose) => Math.hypot(pose.x, pose.y);
  assert.ok(mag(shakePose(0.08, 24, 5, 22)) > mag(shakePose(0.08, 4, 5, 22)) * 3, "amplitude scales the offset");
  assert.ok(mag(shakePose(0.3, 10, 14, 34)) < mag(shakePose(0.3, 10, 5, 34)), "a higher decay fades sooner");
  assert.ok(shakeSettleMs(14) < shakeSettleMs(5), "settle time follows the decay");
  const crossings = (freq) => {
    let n = 0;
    let prev = 0;
    for (let i = 1; i <= 1200; i++) {
      const x = shakePose(i / 1200, 10, 20, freq).x;
      if (x * prev < 0) n++;
      prev = x;
    }
    return n;
  };
  assert.ok(crossings(44) > crossings(22) * 1.6, "frequency sets the rhythm");
  assert.deepEqual(shakePose(-1, 10, 5, 22), { x: 0, y: 0 }, "no hit, no shake");
  assert.deepEqual(shakePose(10, 10, 5, 22), { x: 0, y: 0 }, "settled back to zero");
  // smooth: no fresh random jitter — the same inputs always give the same pose
  assert.deepEqual(shakePose(0.123, 10, 5, 22), shakePose(0.123, 10, 5, 22));
});

test("game-feel sim: knockForce and knockDamp set the travel — force ÷ damping, with a wall at the arena edge", () => {
  const travel = (force, damp) => Math.max(...playHit(quiet(PRESETS.crisp, { hitStop: { on: false, hitstopMs: 0 }, knockback: { on: true, knockForce: force, knockDamp: damp } }), 3).log.map((f) => f.x));
  for (const [force, damp] of [[110, 12], [240, 7], [200, 5.5], [200, 30]]) {
    const expected = (force - STOP_SPEED) / damp; // the launch stops once it is slower than STOP_SPEED
    const got = travel(force, damp);
    assert.ok(Math.abs(got - expected) < 0.5, `${force}/${damp}: traveled ${got.toFixed(2)} px, expected ≈ ${expected.toFixed(2)}`);
  }
  assert.ok(travel(720, 20) > travel(160, 20), "more force, more travel");
  assert.ok(travel(380, 7) > travel(380, 20), "less damping, more travel");
  // the heavy preset overshoots the wall: it clamps there and bounces back
  const heavy = playHit(quiet(PRESETS.heavy, { hitStop: { on: false, hitstopMs: 0 } }), 3);
  assert.equal(Math.max(...heavy.log.map((f) => f.x)), WALL_X - VICTIM_HOME_X);
  assert.ok(Math.min(...heavy.log.map((f) => f.v)) < 0, "bounced off the wall");
  assert.equal(heavy.world.victimX, 0, "walks back home afterwards");
  const off = playHit(quiet(PRESETS.heavy, { hitStop: { on: false, hitstopMs: 0 }, knockback: { on: false, knockForce: 720, knockDamp: 4.5 } }), 2).log;
  assert.ok(off.every((f) => f.x === 0), "switch off: no launch");
});

test("game-feel sim: squashAmount sets the deformation and the spring overshoots into a stretch before it settles", () => {
  assert.deepEqual(squashScale(1, 0.6), { x: 1.24, y: 0.7 });
  assert.deepEqual(squashScale(1, 0), { x: 1, y: 1 });
  const { log, world } = playHit(quiet(PRESETS.heavy, { hitStop: { on: false, hitstopMs: 0 }, squash: { on: true, squashAmount: 0.6 } }), 3);
  const at = log.findIndex((f) => f.impacted);
  // with no hit stop the spring already integrates on the impact frame itself
  assert.ok(log[at].squash > 0.9 && log[at].squash <= 1, `full squash on the impact frame (${log[at].squash})`);
  // with a freeze, the peak is held exactly at 1 for the whole hit stop
  const frozen = playHit(quiet(PRESETS.heavy, { squash: { on: true, squashAmount: 0.6 } }), 1).log;
  const fat = frozen.findIndex((f) => f.impacted);
  assert.ok(frozen.slice(fat, fat + 9).every((f) => f.squash === 1), "the squash peak holds through the freeze");
  assert.ok(Math.min(...log.map((f) => f.squash)) < -0.1, "overshoots into a stretch");
  assert.equal(world.squash, 0, "settles back to the resting shape");
  const small = playHit(quiet(PRESETS.crisp, { hitStop: { on: false, hitstopMs: 0 }, squash: { on: true, squashAmount: 0.15 } }), 3).log;
  assert.equal(small.filter((f) => f.impacted).length, 1);
  const off = playHit(quiet(PRESETS.heavy, { hitStop: { on: false, hitstopMs: 0 }, squash: { on: false, squashAmount: 0.6 } }), 2).log;
  assert.ok(off.every((f) => f.squash === 0), "switch off: no deformation");
});

test("game-feel sim: sparkCount spawns exactly that many sparks, all in the cone along the hit", () => {
  for (const count of [8, 18, 26, 40, 80]) {
    const world = new SandboxWorld(3);
    const p = quiet(PRESETS.crisp, { hitStop: { on: false, hitstopMs: 0 }, sparks: { on: true, sparkCount: count } });
    world.trigger();
    let spawned = 0;
    for (let i = 0; i < 120 && spawned === 0; i++) {
      world.step(FRAME, p);
      spawned = world.sparks.length;
    }
    assert.equal(spawned, count);
    assert.ok(world.sparks.every((s) => s.vx > 0 && s.life > 0), "every spark travels with the hit (+x)");
    for (let i = 0; i < 60; i++) world.step(FRAME, p);
    assert.equal(world.sparks.length, 0, "sparks die out");
  }
  const off = playHit(quiet(PRESETS.crisp, { sparks: { on: false, sparkCount: 40 } }), 1).log;
  assert.ok(off.every((f) => f.sparks === 0));
});

test("game-feel sim: a hit in flight cannot be retriggered mid-swing, and a settled world can", () => {
  const world = new SandboxWorld();
  assert.equal(world.trigger(), true);
  assert.equal(world.trigger(), false, "still winding up");
  for (let i = 0; i < 60; i++) world.step(FRAME, PRESETS.crisp);
  assert.equal(world.trigger(), true, "after the hit has played out");
});

// ---- shareable recipe -------------------------------------------------------------------------

test("game-feel share: every tune round-trips through the ?recipe= token, and presets have a shorthand", () => {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 300; n++) {
    const p = cloneParams(PRESETS.crisp);
    for (const path of SANDBOX_FLAG_PATHS) setPath(p, path, rnd() < 0.7);
    for (const { path, key } of SANDBOX_SLIDER_PATHS) {
      const m = SANDBOX_SLIDERS[key];
      const steps = Math.round((m.max - m.min) / m.step);
      setPath(p, path, Number((m.min + Math.floor(rnd() * (steps + 1)) * m.step).toFixed(2)));
    }
    setPath(p, "flash.flashColor", P.FLASH_COLORS[Math.floor(rnd() * P.FLASH_COLORS.length)].id);
    const token = serializeSandbox(p);
    assert.ok(token.length <= 64, "short token");
    assert.ok(/^[\w.-]+$/.test(token), `url-safe token: ${token}`);
    assert.deepEqual(parseSandbox(token).params, p, token);
  }
  for (const id of Object.keys(PRESETS)) {
    assert.equal(serializeSandbox(PRESETS[id]), id);
    assert.deepEqual(parseSandbox(id), { params: PRESETS[id], preset: id });
  }
  // a custom tune that happens to equal a preset names it
  assert.equal(parseSandbox(serializeSandbox({ ...cloneParams(TUNE), flash: { ...TUNE.flash, flashFrames: 2 } })).preset, null);
  assert.equal(parseSandbox(serializeSandbox(cloneParams(PRESETS.heavy))).preset, "heavy");
  assert.ok(!serializeSandbox(PRESETS.heavy).includes("-"), "preset shorthand has no fields");
});

test("game-feel share: malformed, off-grid and out-of-range tokens are rejected whole", () => {
  const good = serializeSandbox(TUNE).split("-");
  const bad = ["", " ", "subtl", "2-" + good.slice(1).join("-"), "1", "1-zz-" + good.slice(2).join("-"), good.slice(0, -1).join("-"), [...good, "1"].join("-")];
  // one field broken at a time
  for (let i = 2; i < good.length; i++) {
    for (const v of ["9999", "-1", "1e3", "NaN", "x", "", "70.", "3,5", "12 0", "+5", "0.5.5"]) bad.push([...good.slice(0, i), v, ...good.slice(i + 1)].join("-"));
  }
  bad.push([...good.slice(0, 7), "9", ...good.slice(8)].join("-")); // color index out of range
  for (const token of bad) assert.equal(parseSandbox(token), null, `rejected: ${token}`);
  // off-grid numbers snap back onto the slider grid instead of failing
  assert.equal(getPath(parseSandbox([...good.slice(0, 2), "122", ...good.slice(3)].join("-")).params, "hitStop.hitstopMs"), 120);
  assert.equal(parseSandbox(" heavy ").preset, "heavy");
});

test("game-feel share: URL helpers replace ?recipe= and keep everything else", () => {
  assert.equal(buildRecipeUrl("https://pixelartvfx.com", "/game-feel/", "?recipe=old&v=1", "#layers", "heavy"), "https://pixelartvfx.com/game-feel/?v=1&recipe=heavy#layers");
  assert.equal(buildRecipeUrl("https://pixelartvfx.com", "/zh/game-feel/", "", "", ""), "https://pixelartvfx.com/zh/game-feel/");
  assert.equal(readRecipeParam("?recipe=heavy"), "heavy");
  assert.equal(readRecipeParam("?recipe=1-abc-70-10"), "1-abc-70-10");
  for (const q of ["", "?recipe=", "?recipe=a%20b", "?recipe=" + "x".repeat(200), "?recipe=<script>", "?tune=heavy"]) assert.equal(readRecipeParam(q), null, q);
});

// ---- engine code -----------------------------------------------------------------------------

test("game-feel codegen: Godot, Unity and Phaser snippets carry the exact live numbers", () => {
  const gd = godotHitFeel(TUNE);
  const cs = unityHitFeel(TUNE);
  const js = phaserHitFeel(TUNE);
  for (const s of [
    gd.includes("hitstop_ms := 120"), gd.includes("shake_amp := 18.0"), gd.includes("shake_decay := 6.5"), gd.includes("shake_freq := 27.0"),
    gd.includes("flash_frames := 3"), gd.includes("Color(1.0, 0.302, 0.427, 1.0)"), gd.includes("knock_force := 450.0"), gd.includes("knock_damp := 5.5"),
    gd.includes("squash_amount := 0.45"), gd.includes("spark_count := 26"),
    cs.includes("int hitstopMs = 120;"), cs.includes("float shakeAmp = 18f;"), cs.includes("float shakeDecay = 6.5f;"), cs.includes("float shakeFreq = 27f;"),
    cs.includes("int flashFrames = 3;"), cs.includes("new Color(1f, 0.302f, 0.427f, 1f)"), cs.includes("float knockForce = 450f;"), cs.includes("float knockDamp = 5.5f;"),
    cs.includes("float squashAmount = 0.45f;"), cs.includes("int sparkCount = 26;"),
    js.includes("this.hitstopMs = 120;"), js.includes("this.shakeAmp = 18;"), js.includes("this.shakeDecay = 6.5;"), js.includes("this.shakeFreq = 27;"),
    js.includes("this.flashFrames = 3;"), js.includes("this.flashColor = 0xff4d6d;"), js.includes("this.knockForce = 450;"), js.includes("this.knockDamp = 5.5;"),
    js.includes("this.squashAmount = 0.45;"), js.includes("this.sparkCount = 26;"),
  ]) assert.ok(s, "a number is missing from a snippet");
  assert.ok(unityHitFlashShader(TUNE).includes('_FlashColor ("Flash Color", Color) = (1.000, 0.302, 0.427, 1)'), "the shader default matches the flash color");

  // every layer switch is exported too
  const offTune = cloneParams(TUNE);
  for (const path of SANDBOX_FLAG_PATHS) setPath(offTune, path, false);
  const gdOff = godotHitFeel(offTune);
  const csOff = unityHitFeel(offTune);
  const jsOff = phaserHitFeel(offTune);
  for (const name of ["hitstop_on", "shake_on", "flash_on", "knockback_on", "squash_on", "sparks_on"]) assert.ok(gdOff.includes(`${name} := false`), name);
  for (const name of ["hitstopOn", "shakeOn", "flashOn", "knockbackOn", "squashOn", "sparksOn"]) {
    assert.ok(csOff.includes(`bool ${name} = false;`), `cs ${name}`);
    assert.ok(jsOff.includes(`this.${name} = false;`), `js ${name}`);
  }
  assert.ok(gd.includes("hitstop_on := true") && cs.includes("bool hitstopOn = true;") && js.includes("this.hitstopOn = true;"));
});

test("game-feel codegen: no slider is decorative — moving any one of them changes all three engines' output", () => {
  const base = buildSandboxCodeTabs(TUNE).map((t) => t.code);
  for (const { path, key } of SANDBOX_SLIDER_PATHS) {
    const m = SANDBOX_SLIDERS[key];
    const p = cloneParams(TUNE);
    setPath(p, path, Number(getPath(p, path)) === m.max ? m.max - m.step : Number(getPath(p, path)) + m.step);
    const moved = buildSandboxCodeTabs(p).map((t) => t.code);
    assert.notEqual(moved[0], base[0], `Godot reacts to ${path}`);
    assert.notEqual(moved[1], base[1], `Unity reacts to ${path}`);
    assert.notEqual(moved[3], base[3], `Phaser reacts to ${path}`);
  }
  // and so does the flash color
  const yellow = buildSandboxCodeTabs({ ...cloneParams(TUNE), flash: { ...TUNE.flash, flashColor: "yellow" } }).map((t) => t.code);
  assert.notEqual(yellow[0], base[0]);
  assert.notEqual(yellow[2], base[2], "the shader default follows the color");
  assert.notEqual(yellow[3], base[3]);
});

/** Bracket balance outside strings and comments — catches a template that broke its own syntax. */
function balanced(src, { line = "#", block = false } = {}) {
  const stack = [];
  let inStr = false;
  let quote = "";
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (inStr) {
      if (c === "\\") i += 2;
      else {
        if (c === quote) inStr = false;
        i++;
      }
      continue;
    }
    if (!block && src.startsWith(line, i)) {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (block && src.startsWith("/*", i)) {
      i = src.indexOf("*/", i + 2);
      if (i < 0) return "unterminated comment";
      i += 2;
      continue;
    }
    if (block && src.startsWith("//", i)) {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (c === '"' || c === "'") {
      inStr = true;
      quote = c;
      i++;
      continue;
    }
    if ("([{".includes(c)) stack.push(c);
    else if (")]}".includes(c)) {
      const open = stack.pop();
      if ("([{".indexOf(open) !== ")]}".indexOf(c)) return `mismatched ${open} with ${c}`;
    }
    i++;
  }
  return inStr ? "unterminated string" : stack.length ? `unclosed ${stack.join("")}` : null;
}

const PLACEHOLDERS = [/\$\{/, /\{\{/, /\}\}/, /\bundefined\b/, /\bNaN\b/, /\bInfinity\b/, /\bTODO\b/, /<%/, /\[object Object\]/];

test("game-feel codegen: no placeholders survive and every snippet is structurally sound", async () => {
  for (const p of [PRESETS.subtle, PRESETS.crisp, PRESETS.heavy, TUNE, { ...cloneParams(TUNE), flash: { ...TUNE.flash, flashColor: "cyan" } }]) {
    const tabs = buildSandboxCodeTabs(p);
    assert.deepEqual(tabs.map((t) => [t.engine, t.label]), [["godot", "hit_feel.gd"], ["unity", "HitFeel.cs"], ["unity", "HitFlash.shader"], ["phaser", "hit-feel.js"]]);
    for (const tab of tabs) {
      for (const re of PLACEHOLDERS) assert.doesNotMatch(tab.code, re, `${tab.label}: placeholder ${re}`);
      assert.ok(tab.code.endsWith("\n"), `${tab.label} ends cleanly`);
      assert.ok(tab.code.includes("https://pixelartvfx.com/game-feel/"), `${tab.label} credits the sandbox`);
    }
    const [gd, cs, shader, js] = tabs.map((t) => t.code);

    // GDScript: balanced, tabs-only indentation outside the embedded shader string
    assert.equal(balanced(gd), null, "GDScript brackets balance");
    const gdCode = gd.replace(/const FLASH_SHADER := "[\s\S]*?"\n/, "");
    assert.ok(!gdCode.split("\n").some((l) => /^ +\S/.test(l)), "GDScript indents with tabs only");
    assert.ok(gd.includes("class_name HitFeel\nextends Node"));

    // C#: balanced, and no statement line dangles (continuations may end in an operator or an open bracket)
    assert.equal(balanced(cs, { block: true }), null, "C# brackets balance");
    for (const line of cs.split("\n")) {
      const t = line.replace(/\/\/.*$/, "").trim(); // a statement may carry a trailing comment
      if (!t || t.startsWith("[") || /[{};]$/.test(t) || /^public sealed class/.test(t)) continue;
      if (/[(),]$|(&&|\|\||=|\+|:|=>)$/.test(t)) continue; // a continuation of the line below it
      assert.fail(`C# line does not close: ${t}`);
    }
    assert.equal(balanced(shader, { block: true }), null, "shader brackets balance");
    assert.ok(shader.includes('Shader "PixelArtVFX/HitFlash"'));

    // JavaScript: really parse it — a data: URL import compiles and evaluates the module
    const mod = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
    assert.match(String(mod.HitFeel), /^class HitFeel /, "the Phaser snippet is a valid ES module exporting a class");
    assert.equal(balanced(js, { block: true }), null);
  }
});

// The generated GDScript was also parsed by a real Godot 4 binary during R4-C
// (`godot --headless --path <tmp project> --check-only --script hit_feel.gd`:
// no Parse Error for every preset). That check takes 4–30 s per headless launch,
// so it stays a release-time step rather than part of this suite.

// ---- five-language copy and the static page ---------------------------------------------------

const { r2Text } = await loadTs("src/data/r2-copy.ts");
const EN = (await loadTs("src/lib/locales/en.ts")).default;
const HTML = readFileSync("game-feel/index.html", "utf8");

test("game-feel i18n: zh, ja, ko and es carry every gf.* key English has", async () => {
  const enKeys = deepKeys(EN.gf);
  for (const lang of ["zh", "ja", "ko", "es"]) {
    const dict = (await loadTs(`src/lib/locales/${lang}.ts`)).default;
    assert.deepEqual(deepKeys(dict.gf), enKeys, `${lang} gf keys`);
    for (const key of enKeys) assert.equal(typeof lookup(dict.gf, key), "string", `${lang} ${key}`);
    for (const n of [1, 2, 3, 4, 5, 6, 7]) assert.ok(lookup(dict.gf, `faq${n}q`) && lookup(dict.gf, `faq${n}a`), `${lang} faq ${n}`);
    assert.ok(lookup(dict.gf, "fx.crit.href").startsWith(lang === "zh" ? "/zh/effects/" : `/${lang}/editor/?fx=impacts`), `${lang} effect links resolve to a page that exists`);
    assert.ok(lookup(dict.gf, "guide.p1").length > 0, `${lang} has the guide`);
  }
  // every key the page markup asks for exists (a typo in data-i18n would leak a raw key)
  const used = new Set([...HTML.matchAll(/data-i18n(?:-html|-aria|-alt|-href)?="([^"]+)"/g)].map((m) => m[1]));
  for (const key of used) {
    if (key.startsWith("r2.")) {
      for (const locale of ["en", "zh", "ja", "ko", "es"]) assert.equal(typeof r2Text(locale, key.slice(3)), "string");
    } else assert.equal(typeof lookup(EN, key), "string", `en is missing ${key}`);
  }
  for (const key of ["gf.l1t", "gf.l2t", "gf.l3t", "gf.l4t", "gf.l5t", "gf.l6t", "gf.hHitstop", "gf.hShakeAmp", "gf.hShakeDecay", "gf.hShakeFreq", "gf.hFlashFrames", "gf.hKnockForce", "gf.hKnockDamp", "gf.hSquash", "gf.hSparks", "gf.pFlashColor", "gf.trigger", "gf.reset", "gf.share", "gf.copy", "gf.statusReady", "gf.statusHit"]) {
    assert.equal(typeof lookup(EN, key), "string", `en is missing ${key}`);
  }
  assert.ok(used.has("gf.sources") && used.has("gf.fx.crit.href") && used.has("gf.fx.blunt.href"));
});

test("game-feel page: one H1, six layer mounts, the ranges table and both effect landing links", () => {
  assert.equal((HTML.match(/<h1\b/gi) || []).length, 1);
  assert.ok(!HTML.includes("pages.dev"));
  assert.equal((HTML.match(/data-gf-controls="/g) || []).length, 6);
  for (const layer of ["hitStop", "shake", "flash", "knockback", "squash", "sparks"]) assert.ok(HTML.includes(`data-gf-controls="${layer}"`));
  for (const id of ["gf-canvas", "gf-status", "gf-codebox", "gf-share-url", "gf-share-status", "gf-reduce-motion", "gf-ranges", "gf-guide", "gf-related"]) assert.equal((HTML.match(new RegExp(`id="${id}"`, "g")) || []).length, 1, `one #${id}`);
  assert.equal((HTML.match(/\[data-gf-preset=|data-gf-preset="/g) || []).length, 3, "three preset buttons");
  for (const id of ["subtle", "crisp", "heavy"]) assert.ok(HTML.includes(`data-gf-preset="${id}"`));
  assert.match(HTML, /<table class="gf-table">[\s\S]*<th scope="col" data-i18n="gf\.preset\.heavy">Heavy<\/th>/);
  assert.match(HTML, /<table class="gf-table gf-table-frames">/);
  assert.ok(HTML.includes('href="/effects/crit-hit/"') && HTML.includes('href="/effects/blunt-hit/"'), "links the impact landing pages");
  assert.ok(HTML.includes('src="/previews/fx/crit-hit.png"') && HTML.includes('src="/previews/fx/blunt-hit.png"'));
  for (const slug of ["crit-hit", "blunt-hit", "hit-spark", "impact-frame"]) assert.ok(existsSync(`public/previews/fx/${slug}.png`), slug);
  assert.ok(HTML.includes('src="/src/pages/game-feel.ts"'));
  assert.ok(!/<noscript/i.test(HTML), "the static copy is real markup, not a noscript afterthought");
  // the catalog links the sandbox
  assert.match(readFileSync("feel/index.html", "utf8"), /<a class="recipe-card" href="\/game-feel\/">/);
  assert.match(readFileSync("vite.config.ts", "utf8"), /gamefeel: "game-feel\/index\.html"/);
});

// ---- built output (dist/ only exists after a build) -------------------------------------------

const DIST = "dist";
const hasDist = existsSync(join(DIST, "game-feel/index.html"));
const LANGS = ["en", "zh", "ja", "ko", "es"];
const prefixOf = (lang) => (lang === "en" ? "" : `${lang}/`);
const SITE = "https://pixelartvfx.com";

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");
const mainText = (html) => {
  const main = html.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? "";
  return decode(main.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " "));
};
/** Latin/number words plus every CJK syllable and hangul character as one word. */
const wordCount = (text) => (text.match(/[A-Za-z0-9][A-Za-z0-9'’\-.%]*|\d-\d/g) ?? []).length + (text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) ?? []).length;

test("game-feel dist: five static pages with unique H1, canonical, hreflang, FAQ JSON-LD and 300+ words without JS", { skip: hasDist ? false : "dist/ not built" }, async () => {
  for (const lang of LANGS) {
    const path = join(DIST, prefixOf(lang), "game-feel/index.html");
    assert.ok(existsSync(path), `${path} exists`);
    const html = readFileSync(path, "utf8");
    const url = `${SITE}/${prefixOf(lang)}game-feel/`;
    const dict = lang === "en" ? EN : (await loadTs(`src/lib/locales/${lang}.ts`)).default;
    const t = (key) => lookup(dict, key) ?? lookup(EN, key);

    assert.ok(html.startsWith(`<html lang="${lang}">`) || html.includes(`<html lang="${lang}">`), `${lang} lang attribute`);
    assert.equal((html.match(/<h1\b/gi) || []).length, 1, `${url}: exactly one h1`);
    assert.ok(!html.includes("pages.dev"), `${url}: no pages.dev`);
    assert.ok(html.includes(`<title>${r2Text(lang, "feelH").replaceAll("&", "&amp;")} – PixelArtVFX</title>`), `${lang} title`);
    assert.ok(html.includes(`<h1 data-i18n="r2.feelH">${r2Text(lang, "feelH").replaceAll("&", "&amp;")}</h1>`), `${lang} h1 is translated in the static HTML`);
    assert.ok(html.includes('rel="canonical"'), `${url} canonical`);
    assert.ok(html.includes(`rel="canonical" href="${url}">`), `${url} canonical URL`);
    const alternates = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => m[1]);
    assert.deepEqual(alternates.sort(), [...LANGS, "x-default"].sort(), `${url} hreflang set`);

    // FAQPage JSON-LD mirrors the visible FAQ, in this language
    const [, json] = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    const schema = JSON.parse(json);
    const faq = schema.find((node) => node["@type"] === "FAQPage");
    assert.equal(faq.inLanguage, lang);
    assert.deepEqual(faq.mainEntity.map((q) => q.name), [1, 2, 3, 4, 5, 6, 7].map((n) => t(`gf.faq${n}q`)), `${lang} FAQ questions`);
    assert.deepEqual(faq.mainEntity.map((q) => q.acceptedAnswer.text), [1, 2, 3, 4, 5, 6, 7].map((n) => t(`gf.faq${n}a`)));
    assert.ok(schema.some((node) => node["@type"] === "SoftwareApplication" && node.url === url), `${url} SoftwareApplication`);
    assert.ok(schema.some((node) => node["@type"] === "CreativeWork" && node.url === url), `${url} CreativeWork`);
    const visible = [...html.matchAll(/<summary>([^<]+)<\/summary>/g)].map((m) => decode(m[1]));
    for (const n of [1, 2, 3, 4, 5, 6, 7]) assert.ok(visible.includes(t(`gf.faq${n}q`)), `${lang}: FAQ ${n} is on the page, not only in JSON-LD`);

    // crawlable prose: the guide, the ranges table and the layer notes are real text before any JS runs
    const text = mainText(html);
    const words = wordCount(text);
    assert.ok(words >= 300, `${url}: ${words} words of static main text`);
    for (const key of ["gf.guide.p1", "gf.guide.p8", "gf.table.h", "gf.rHitstop", "gf.related.h", "gf.l1d", "gf.l6d"]) {
      const needle = decode(t(key)).replace(/<[^>]+>/g, "");
      assert.ok(text.replace(/\s/g, "").includes(needle.replace(/\s/g, "")), `${lang}: static text carries ${key}`);
    }
    assert.ok(!/\{parts\}|\{v\}|\{layer\}/.test(text), `${lang}: no template placeholders in the static text`);
    assert.match(html, /<table class="gf-table">[\s\S]*?<\/table>\s*<\/div>/, `${lang}: the ranges table is static markup`);

    // related links: landing pages where they exist (en, zh), the localized editor elsewhere
    const crit = lang === "en" ? "/effects/crit-hit/" : lang === "zh" ? "/zh/effects/crit-hit/" : `/${lang}/editor/?fx=impacts%2Fcrit-hit`;
    const blunt = lang === "en" ? "/effects/blunt-hit/" : lang === "zh" ? "/zh/effects/blunt-hit/" : `/${lang}/editor/?fx=impacts%2Fblunt-hit`;
    assert.ok(html.includes(`href="${crit}"`), `${lang}: crit-hit link`);
    assert.ok(html.includes(`href="${blunt}"`), `${lang}: blunt-hit link`);
    assert.ok(html.includes(`href="/${prefixOf(lang)}feel/"`), `${lang}: the lab catalog link carries the locale`);
    assert.ok(!/href="\/en\//.test(html), `${lang}: no /en/ links`);
  }
});

test("game-feel dist: redirects and sitemap know the sandbox in every locale", { skip: hasDist ? false : "dist/ not built" }, () => {
  const redirects = readFileSync(join(DIST, "_redirects"), "utf8").split("\n");
  for (const prefix of ["", "/zh", "/ja", "/ko", "/es"]) assert.ok(redirects.includes(`${prefix}/game-feel ${prefix}/game-feel/ 301`), `${prefix} trailing slash`);
  assert.ok(redirects.includes("/en/game-feel /game-feel/ 301") && redirects.includes("/en/game-feel/ /game-feel/ 301"));
  const sitemap = readFileSync(join(DIST, "sitemap.xml"), "utf8");
  for (const prefix of ["", "/zh", "/ja", "/ko", "/es"]) assert.ok(sitemap.includes(`<loc>${SITE}${prefix}/game-feel/</loc>`), `${prefix} sitemap`);
});


test("sandbox share rejects inherited property names", () => {
  for (const recipe of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
    assert.equal(parseSandbox(recipe), null, recipe);
  }
});

test("Unity hit flash shader outputs premultiplied RGB with premultiplied blending", () => {
  const shader = unityHitFlashShader(PRESETS.subtle);
  assert.match(shader, /Blend One OneMinusSrcAlpha/);
  assert.match(shader, /return fixed4\(lerp\(base.rgb, flash, _FlashAmount\) \* base.a, base.a\)/);
});

test("Unity releases a pending time freeze when the component is disabled or destroyed", () => {
  const code = unityHitFeel(PRESETS.subtle);
  assert.match(code, /void OnDisable\(\)[\s\S]*?if \(_freeze != null\)[\s\S]*?StopCoroutine\(_freeze\);\s*Time.timeScale = 1f/);
  assert.match(code, /void OnDestroy\(\)[\s\S]*?if \(_freeze != null\) Time.timeScale = 1f/);
});

test("Unity squash caches and restores scale without replacing signed axes", () => {
  const code = unityHitFeel(PRESETS.subtle);
  assert.match(code, /else _squashBase = victim.localScale/);
  assert.match(code, /Vector3 rest = _squashBase;\s*Vector3 peak = Vector3.Scale\(rest,/);
  assert.match(code, /node.localScale = rest;/);
  assert.doesNotMatch(code, /Vector3 rest = Vector3.one/);
});

test("Unity renders a one-frame flash before advancing the frame counter", () => {
  const code = unityHitFeel(PRESETS.subtle);
  assert.match(code, /int flashFrames = 1;/);
  assert.match(code, /_flashLeft = flashFrames;\s*_flashFrame = Time.frameCount;\s*SetFlash\(1f\);/);
  assert.match(code, /if \(_flashLeft > 0 && Time.frameCount != _flashFrame\) \{\s*_flashFrame = Time.frameCount;\s*if \(--_flashLeft == 0\) SetFlash\(0f\);/);
});
