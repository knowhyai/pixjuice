// Engine code generators for the /game-feel/ sandbox. Everything below is plain
// string building from the live SandboxParams, so the exported snippets always
// carry exactly the numbers on the sliders. Targets: Godot 4.x GDScript, Unity
// C# and Phaser 3 (3.60+) JavaScript. Comments are written for this page.
//
// All three snippets share one contract so a tune transfers between engines:
//   hit stop  — the world freezes for hitstopMs; the countdown runs on real time
//   shake     — amp px, exponential decay per second, frequency in hertz, real clock
//   flash     — flashFrames real frames of a solid flashColor silhouette
//   knockback — a launch impulse of knockForce, velocity damped by e^(-knockDamp*t)
//   squash    — the visual scales to (1 + 0.4a, 1 - 0.5a) and springs back
//   sparks    — sparkCount particles in a cone along the hit direction

import { flashColorById, type SandboxParams } from "./sandbox-params";

/** GDScript float literal: always a decimal point, so `:=` infers float, never int. */
const gdf = (v: number): string => {
  const s = v.toFixed(3).replace(/0+$/, "");
  return s.endsWith(".") ? `${s}0` : s;
};
/** C# float literal. */
const csf = (v: number): string => `${v.toFixed(3).replace(/\.?0+$/, "")}f`;
/** JS number literal. */
const jsn = (v: number): number => Number(v.toFixed(3));
const gdBool = (b: boolean) => (b ? "true" : "false");
const csBool = (b: boolean) => (b ? "true" : "false");
const jsBool = (b: boolean) => (b ? "true" : "false");

const SITE = "https://pixelartvfx.com/game-feel/";

export function godotHitFeel(p: SandboxParams): string {
  const c = flashColorById(p.flash.flashColor);
  return `class_name HitFeel
extends Node
# Hit feel — exported from the PixelArtVFX Game Feel sandbox (${SITE}).
# Six layers on one impact() call. Every number below is the current sandbox tune.
#
# Hookup (Godot 4.x): attach to a Node in your combat scene, assign the node
# paths in the inspector, and call impact(direction, hit_point) from your hit
# detection. The freeze sets Engine.time_scale to 0, so every scaled system
# (physics, tweens, animations) stops together; the restore countdown and the
# shake and flash counters run on real time, so the freeze can always end.
#   victim  — CharacterBody2D. Its child Node2D named "Visual" is what squashes;
#             the collision body itself is never scaled.
#   camera  — Camera2D the shake offsets (the offset returns to zero afterwards).
#   sparks  — GPUParticles2D with a ParticleProcessMaterial; the burst is
#             re-aimed along the hit direction.

@export_group("1 - Hit stop")
@export var hitstop_on := ${gdBool(p.hitStop.on)}
@export var hitstop_ms := ${p.hitStop.hitstopMs} # length of the freeze, in milliseconds
@export_group("2 - Screen shake")
@export var shake_on := ${gdBool(p.shake.on)}
@export var shake_amp := ${gdf(p.shake.shakeAmp)} # peak camera offset, in pixels
@export var shake_decay := ${gdf(p.shake.shakeDecay)} # how fast the shake fades, per second
@export var shake_freq := ${gdf(p.shake.shakeFreq)} # shake frequency, in hertz
@export_group("3 - Hit flash")
@export var flash_on := ${gdBool(p.flash.on)}
@export var flash_frames := ${p.flash.flashFrames} # solid-silhouette frames after the impact
@export var flash_color := Color(${c.rgb.map((x) => gdf(x)).join(", ")}, 1.0)
@export_group("4 - Knockback")
@export var knockback_on := ${gdBool(p.knockback.on)}
@export var knock_force := ${gdf(p.knockback.knockForce)} # launch speed, in pixels per second
@export var knock_damp := ${gdf(p.knockback.knockDamp)} # velocity kept per second: e^(-knock_damp * t)
@export_group("5 - Squash and stretch")
@export var squash_on := ${gdBool(p.squash.on)}
@export var squash_amount := ${gdf(p.squash.squashAmount)} # 0..1, how far the visual deforms
@export_group("6 - Directional sparks")
@export var sparks_on := ${gdBool(p.sparks.on)}
@export var spark_count := ${p.sparks.sparkCount}

@export_group("Scene")
@export var victim: CharacterBody2D
@export var camera: Camera2D
@export var sparks: GPUParticles2D

const FLASH_SHADER := "
shader_type canvas_item;
uniform vec4 flash_color : source_color = vec4(1.0);
uniform float flash_amount : hint_range(0.0, 1.0) = 0.0;

void fragment() {
	vec4 base = texture(TEXTURE, UV);
	COLOR = vec4(mix(base.rgb, flash_color.rgb, flash_amount), base.a);
}
"

var _freeze_left := 0.0 # real seconds of hit stop remaining
var _shake_t := -1.0 # real seconds since the impact; negative when not shaking
var _flash_left := 0 # real frames of flash remaining
var _knock_velocity := Vector2.ZERO
var _squash_tween: Tween
var _visual: Node2D
var _flash_material: ShaderMaterial
var _last_usec := 0


func _ready() -> void:
	_visual = victim.get_node_or_null("Visual") as Node2D
	if _visual == null:
		_visual = victim
	var shader := Shader.new()
	shader.code = FLASH_SHADER
	_flash_material = ShaderMaterial.new()
	_flash_material.shader = shader
	_flash_material.set_shader_parameter("flash_color", flash_color)
	_visual.material = _flash_material
	sparks.emitting = false


func impact(direction: Vector2, hit_point: Vector2) -> void:
	var dir := direction.normalized()
	# 1 - hit stop
	if hitstop_on and hitstop_ms > 0:
		_freeze_left = hitstop_ms / 1000.0
		Engine.time_scale = 0.0
	# 2 - screen shake: real time, so it keeps breathing through the freeze
	if shake_on:
		_shake_t = 0.0
	# 3 - hit flash: one real frame per tick
	if flash_on and flash_frames > 0:
		_flash_left = flash_frames
		_flash_material.set_shader_parameter("flash_amount", 1.0)
	# 4 - knockback: one impulse, then exponential damping in _physics_process
	if knockback_on and knock_force > 0.0:
		_knock_velocity = dir * knock_force
	# 5 - squash and stretch: scale the visual, never the collision body
	if squash_on and squash_amount > 0.0:
		_squash()
	# 6 - directional sparks
	if sparks_on and spark_count > 0:
		sparks.position = hit_point
		sparks.amount = spark_count
		if sparks.process_material is ParticleProcessMaterial:
			sparks.process_material.direction = Vector3(dir.x, dir.y, 0.0)
		sparks.restart()


func _process(_delta: float) -> void:
	# _delta is 0 during a hit stop, so measure real time here.
	var now := Time.get_ticks_usec()
	var real_dt := 0.0 if _last_usec == 0 else float(now - _last_usec) / 1000000.0
	_last_usec = now

	# 1 - hit stop ends on the real clock
	if _freeze_left > 0.0:
		_freeze_left -= real_dt
		if _freeze_left <= 0.0:
			_freeze_left = 0.0
			Engine.time_scale = 1.0

	# 2 - screen shake: smooth sines under an exponential envelope
	if _shake_t >= 0.0:
		_shake_t += real_dt
		var env := exp(-shake_decay * _shake_t)
		if env < 0.01:
			_shake_t = -1.0
			camera.offset = Vector2.ZERO
		else:
			var w := TAU * shake_freq * _shake_t
			camera.offset = Vector2(shake_amp * env * sin(w), shake_amp * 0.6 * env * sin(w * 1.27 + 1.9))

	# 3 - hit flash: one real frame per tick, so it is visible during the freeze
	if _flash_left > 0:
		_flash_left -= 1
		if _flash_left == 0:
			_flash_material.set_shader_parameter("flash_amount", 0.0)


func _physics_process(_delta: float) -> void:
	# Scaled time: this stops dead during the hit stop, which is the point.
	# While the victim flies, this script owns its velocity; its own controller
	# gets it back as soon as the launch has damped away.
	if _knock_velocity == Vector2.ZERO:
		return
	_knock_velocity *= exp(-knock_damp * _delta)
	if _knock_velocity.length() < 12.0:
		_knock_velocity = Vector2.ZERO
	victim.velocity = _knock_velocity
	victim.move_and_slide()


func _squash() -> void:
	# Compress along the vertical, then spring back with a little overshoot —
	# the stretch half of squash and stretch.
	if _squash_tween and _squash_tween.is_valid():
		_squash_tween.kill()
	_visual.scale = Vector2(1.0 + 0.4 * squash_amount, 1.0 - 0.5 * squash_amount)
	_squash_tween = create_tween()
	_squash_tween.tween_property(_visual, "scale", Vector2.ONE, 0.36).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
`;
}

export function unityHitFeel(p: SandboxParams): string {
  const c = flashColorById(p.flash.flashColor);
  const color =
    c.id === "white"
      ? "Color.white"
      : `new Color(${c.rgb.map((x) => csf(x)).join(", ")}, 1f)`;
  return `using System.Collections;
using UnityEngine;

// Hit feel — exported from the PixelArtVFX Game Feel sandbox (${SITE}).
// Six layers on one Impact() call. Every number below is the current sandbox tune.
//
// Hookup (Unity 2021.2+): add HitFeel to a scene object, assign the references,
// and call Impact(direction, hitPoint) from your hit detection. The freeze sets
// Time.timeScale to 0, so every scaled system (physics, tweens, animations)
// stops together; the restore coroutine, the shake and the flash counter run on
// real time, so the freeze can always end.
//   victim          — the struck character's visual root (scaled by the squash)
//   victimBody      — its Rigidbody2D (drives the knockback; never scaled)
//   cameraTransform — the camera the shake offsets (returns to its home position)
//   sparks          — a ParticleSystem; the burst is re-aimed along the hit
//   victimSprite    — the sprite that flashes
//   flashShader     — optional HitFlash.shader for a true white silhouette.
//                     Without it the sprite is tinted toward the flash color,
//                     which is the most a stock sprite shader can do.

public sealed class HitFeel : MonoBehaviour {
    [Header("1 - Hit stop")]
    [SerializeField] bool hitstopOn = ${csBool(p.hitStop.on)};
    [SerializeField] int hitstopMs = ${p.hitStop.hitstopMs};
    [Header("2 - Screen shake")]
    [SerializeField] bool shakeOn = ${csBool(p.shake.on)};
    [SerializeField] float shakeAmp = ${csf(p.shake.shakeAmp)};   // peak camera offset, in world units
    [SerializeField] float shakeDecay = ${csf(p.shake.shakeDecay)};  // how fast the shake fades, per second
    [SerializeField] float shakeFreq = ${csf(p.shake.shakeFreq)};  // shake frequency, in hertz
    [Header("3 - Hit flash")]
    [SerializeField] bool flashOn = ${csBool(p.flash.on)};
    [SerializeField] int flashFrames = ${p.flash.flashFrames};      // solid-silhouette frames after the impact
    [SerializeField] Color flashColor = ${color};
    [Header("4 - Knockback")]
    [SerializeField] bool knockbackOn = ${csBool(p.knockback.on)};
    [SerializeField] float knockForce = ${csf(p.knockback.knockForce)}; // launch speed, in units per second
    [SerializeField] float knockDamp = ${csf(p.knockback.knockDamp)};   // velocity kept per second: e^(-knockDamp * t)
    [Header("5 - Squash and stretch")]
    [SerializeField] bool squashOn = ${csBool(p.squash.on)};
    [SerializeField, Range(0f, 1f)] float squashAmount = ${csf(p.squash.squashAmount)};
    [Header("6 - Directional sparks")]
    [SerializeField] bool sparksOn = ${csBool(p.sparks.on)};
    [SerializeField] int sparkCount = ${p.sparks.sparkCount};

    [Header("Scene")]
    [SerializeField] Transform victim;
    [SerializeField] Rigidbody2D victimBody;
    [SerializeField] Transform cameraTransform;
    [SerializeField] ParticleSystem sparks;
    [SerializeField] SpriteRenderer victimSprite;
    [SerializeField] Shader flashShader;

    static readonly int FlashAmountId = Shader.PropertyToID("_FlashAmount");
    static readonly int FlashColorId = Shader.PropertyToID("_FlashColor");
    const float StopSpeed = 12f;

    Material _flashMaterial;
    Material _originalMaterial;
    MaterialPropertyBlock _flashBlock;
    Color _baseSpriteColor = Color.white;
    Vector3 _cameraHome;
    Coroutine _freeze;
    Coroutine _squash;
    float _shakeT = -1f;
    int _flashLeft;
    int _flashFrame;
    Vector3 _squashBase;

    void Awake() {
        if (cameraTransform != null) _cameraHome = cameraTransform.localPosition;
        // A true white flash needs a shader that can ignore the texture; make
        // one material instance up front so nothing is allocated per hit.
        if (victimSprite != null && flashShader != null) {
            _originalMaterial = victimSprite.sharedMaterial;
            _flashMaterial = new Material(flashShader);
            victimSprite.sharedMaterial = _flashMaterial;
            _flashBlock = new MaterialPropertyBlock();
        } else if (victimSprite != null) {
            _baseSpriteColor = victimSprite.color;
        }
    }

    public void Impact(Vector2 direction, Vector2 hitPoint) {
        Vector2 dir = direction.normalized;
        // 1 - hit stop
        if (hitstopOn && hitstopMs > 0) Freeze(hitstopMs / 1000f);
        // 2 - screen shake: real time, so it keeps breathing through the freeze
        if (shakeOn) _shakeT = 0f;
        // 3 - count frames after the impact frame has rendered
        if (flashOn && flashFrames > 0) {
            _flashLeft = flashFrames;
            _flashFrame = Time.frameCount;
            SetFlash(1f);
        }
        // 4 - knockback: one impulse, then exponential damping in FixedUpdate
        if (knockbackOn && knockForce > 0f && victimBody != null)
            victimBody.velocity = dir * knockForce;
        // 5 - squash and stretch: scale the visual, never the physics body
        if (squashOn && squashAmount > 0f) Squash();
        // 6 - directional sparks
        if (sparksOn && sparkCount > 0 && sparks != null) {
            sparks.transform.position = hitPoint;
            var shape = sparks.shape;
            shape.rotation = new Vector3(0f, 0f, Mathf.Atan2(dir.y, dir.x) * Mathf.Rad2Deg);
            var main = sparks.main;
            main.maxParticles = Mathf.Max(main.maxParticles, sparkCount);
            sparks.Emit(sparkCount);
        }
    }

    void Freeze(float seconds) {
        if (_freeze != null) StopCoroutine(_freeze); // the new restore takes over
        _freeze = StartCoroutine(FreezeRoutine(seconds));
    }

    IEnumerator FreezeRoutine(float seconds) {
        Time.timeScale = 0f;
        yield return new WaitForSecondsRealtime(seconds); // unaffected by the freeze
        Time.timeScale = 1f;
        _freeze = null;
    }

    void OnDisable() {
        if (_freeze != null) {
            StopCoroutine(_freeze);
            Time.timeScale = 1f;
            _freeze = null;
        }
        if (_squash != null) {
            StopCoroutine(_squash);
            if (victim != null) victim.localScale = _squashBase;
            _squash = null;
        }
        if (_flashLeft > 0) SetFlash(0f);
        _flashLeft = 0;
        if (_shakeT >= 0f && cameraTransform != null) cameraTransform.localPosition = _cameraHome;
        _shakeT = -1f;
    }

    void OnDestroy() {
        if (_freeze != null) Time.timeScale = 1f;
        if (_flashMaterial != null) {
            if (victimSprite != null && victimSprite.sharedMaterial == _flashMaterial)
                victimSprite.sharedMaterial = _originalMaterial;
            Destroy(_flashMaterial);
        }
    }

    void Update() {
        if (_flashLeft > 0 && Time.frameCount != _flashFrame) {
            _flashFrame = Time.frameCount;
            if (--_flashLeft == 0) SetFlash(0f);
        }

        // 2 - screen shake: unscaled time, smooth sines under an exponential envelope
        if (_shakeT < 0f || cameraTransform == null) return;
        _shakeT += Time.unscaledDeltaTime;
        float env = Mathf.Exp(-shakeDecay * _shakeT);
        if (env < 0.01f) {
            _shakeT = -1f;
            cameraTransform.localPosition = _cameraHome;
            return;
        }
        float w = 2f * Mathf.PI * shakeFreq * _shakeT;
        cameraTransform.localPosition = _cameraHome + new Vector3(
            shakeAmp * env * Mathf.Sin(w),
            shakeAmp * 0.6f * env * Mathf.Sin(w * 1.27f + 1.9f), 0f);
    }

    void FixedUpdate() {
        // Scaled time: this stops dead during the hit stop, which is the point.
        if (victimBody == null || victimBody.velocity.sqrMagnitude < 0.01f) return;
        Vector2 v = victimBody.velocity * Mathf.Exp(-knockDamp * Time.fixedDeltaTime);
        victimBody.velocity = v.sqrMagnitude < StopSpeed * StopSpeed ? Vector2.zero : v;
    }

    void Squash() {
        if (victim == null) return;
        if (_squash != null) StopCoroutine(_squash);
        else _squashBase = victim.localScale;
        _squash = StartCoroutine(SquashRoutine(victim));
    }

    IEnumerator SquashRoutine(Transform node) {
        Vector3 rest = _squashBase;
        Vector3 peak = Vector3.Scale(rest, new Vector3(1f + 0.4f * squashAmount, 1f - 0.5f * squashAmount, 1f));
        float t = 0f;
        const float Duration = 0.36f;
        node.localScale = peak;
        while (t < Duration) {
            t += Time.deltaTime; // scaled: holds the squash through the hit stop
            node.localScale = Vector3.Lerp(peak, rest, Elastic(Mathf.Clamp01(t / Duration)));
            yield return null;
        }
        node.localScale = rest;
        _squash = null;
    }

    // Ease-out elastic: overshoots past 1 once, then settles — the stretch half.
    static float Elastic(float u) {
        if (u is 0f or 1f) return u;
        return Mathf.Pow(2f, -10f * u) * Mathf.Sin((u * 10f - 0.75f) * (2f * Mathf.PI / 3f)) + 1f;
    }

    void SetFlash(float amount) {
        if (victimSprite == null) return;
        if (_flashBlock != null) {
            victimSprite.GetPropertyBlock(_flashBlock);
            _flashBlock.SetColor(FlashColorId, flashColor);
            _flashBlock.SetFloat(FlashAmountId, amount);
            victimSprite.SetPropertyBlock(_flashBlock);
        } else {
            Color tint = Color.Lerp(_baseSpriteColor, flashColor, amount);
            tint.a = _baseSpriteColor.a;
            victimSprite.color = tint;
        }
    }
}
`;
}

/** The flash shader HitFeel.cs can use: a stock sprite shader only tints, it cannot go white. */
export function unityHitFlashShader(p: SandboxParams): string {
  const c = flashColorById(p.flash.flashColor);
  return `// Hit flash shader — exported from the PixelArtVFX Game Feel sandbox (${SITE}).
// Built-in Render Pipeline. Use it on the struck sprite's material; HitFeel.cs
// drives _FlashAmount and _FlashColor. On URP, rebuild it as a Shader Graph with
// the same two properties: lerp(texture rgb, FlashColor, FlashAmount), keep alpha.
Shader "PixelArtVFX/HitFlash"
{
    Properties
    {
        [PerRendererData] _MainTex ("Sprite Texture", 2D) = "white" {}
        _FlashColor ("Flash Color", Color) = (${c.rgb.map((x) => x.toFixed(3)).join(", ")}, 1)
        _FlashAmount ("Flash Amount", Range(0, 1)) = 0
    }

    SubShader
    {
        Tags { "Queue"="Transparent" "IgnoreProjector"="True" "RenderType"="Transparent" "PreviewType"="Plane" "CanUseSpriteAtlas"="True" }
        Cull Off
        Lighting Off
        ZWrite Off
        Blend One OneMinusSrcAlpha

        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"

            sampler2D _MainTex;
            fixed4 _FlashColor;
            float _FlashAmount;

            struct appdata_t
            {
                float4 vertex : POSITION;
                float4 color : COLOR;
                float2 texcoord : TEXCOORD0;
            };

            struct v2f
            {
                float4 vertex : SV_POSITION;
                fixed4 color : COLOR;
                float2 texcoord : TEXCOORD0;
            };

            v2f vert(appdata_t v)
            {
                v2f o;
                o.vertex = UnityObjectToClipPos(v.vertex);
                o.texcoord = v.texcoord;
                o.color = v.color;
                return o;
            }

            fixed4 frag(v2f i) : SV_Target
            {
                fixed4 base = tex2D(_MainTex, i.texcoord) * i.color;
                fixed3 flash = _FlashColor.rgb * _FlashColor.a + base.rgb * (1.0 - _FlashColor.a);
                return fixed4(lerp(base.rgb, flash, _FlashAmount) * base.a, base.a);
            }
            ENDCG
        }
    }
}
`;
}

export function phaserHitFeel(p: SandboxParams): string {
  const c = flashColorById(p.flash.flashColor);
  const hex = `0x${c.hex.slice(1)}`;
  return `// Hit feel — exported from the PixelArtVFX Game Feel sandbox (${SITE}).
// Six layers on one impact() call. Every number below is the current sandbox tune.
//
// Hookup (Phaser 3.60+, with \`Phaser\` as a global): create it from a scene that
// owns an Arcade physics world, then call hitFeel.impact(direction, hitPoint)
// from your hit detection. The freeze pauses physics, tweens, animations and
// the scene clock together; the restore timer, the shake and the flash counter
// run on real time, so the freeze can always end.
//   world        — a Container holding everything that should shake. Shake moves
//                  the container, so cameras and HUDs stay untouched.
//   victim       — a physics Sprite. Give it origin (0.5, 1) so it squashes from
//                  its feet; the squash scales the visual, never the body.
//   sparkTexture — a small texture key for the spark particles.
// Loading this with a <script> tag instead of a bundler? Drop the \`export\`.

export class HitFeel {
  constructor(scene, world, victim, sparkTexture = "spark") {
    this.scene = scene;
    this.world = world;
    this.victim = victim;
    this.sparkTexture = sparkTexture;

    this.hitstopOn = ${jsBool(p.hitStop.on)};
    this.hitstopMs = ${jsn(p.hitStop.hitstopMs)}; // length of the freeze, in milliseconds
    this.shakeOn = ${jsBool(p.shake.on)};
    this.shakeAmp = ${jsn(p.shake.shakeAmp)}; // peak world offset, in pixels
    this.shakeDecay = ${jsn(p.shake.shakeDecay)}; // how fast the shake fades, per second
    this.shakeFreq = ${jsn(p.shake.shakeFreq)}; // shake frequency, in hertz
    this.flashOn = ${jsBool(p.flash.on)};
    this.flashFrames = ${jsn(p.flash.flashFrames)}; // solid-silhouette frames after the impact
    this.flashColor = ${hex};
    this.knockbackOn = ${jsBool(p.knockback.on)};
    this.knockForce = ${jsn(p.knockback.knockForce)}; // launch speed, in pixels per second
    this.knockDamp = ${jsn(p.knockback.knockDamp)}; // velocity kept per second: e^(-knockDamp * t)
    this.squashOn = ${jsBool(p.squash.on)};
    this.squashAmount = ${jsn(p.squash.squashAmount)}; // 0..1, how far the visual deforms
    this.sparksOn = ${jsBool(p.sparks.on)};
    this.sparkCount = ${jsn(p.sparks.sparkCount)};

    this.worldHome = { x: world.x, y: world.y };
    this.shakeT = -1;
    this.flashLeft = 0;
    this.frozen = false;
    this.unfreezeTimer = 0;
    this.liveSparks = [];

    // Scene events keep firing while the physics world is paused.
    this.onPreUpdate = (time, delta) => this.update(delta / 1000);
    scene.events.on("preupdate", this.onPreUpdate);
    scene.events.once("shutdown", () => this.destroy());
  }

  impact(direction, hitPoint) {
    const dir = new Phaser.Math.Vector2(direction.x, direction.y).normalize();
    // 1 - hit stop
    if (this.hitstopOn && this.hitstopMs > 0) this.freeze(this.hitstopMs);
    // 2 - screen shake: real time, so it keeps breathing through the freeze
    if (this.shakeOn) this.shakeT = 0;
    // 3 - hit flash: setTintFill paints the whole sprite one color
    if (this.flashOn && this.flashFrames > 0) {
      this.flashLeft = this.flashFrames;
      this.victim.setTintFill(this.flashColor);
    }
    // 4 - knockback: one impulse, then exponential damping in update()
    if (this.knockbackOn && this.knockForce > 0) this.victim.setVelocity(dir.x * this.knockForce, dir.y * this.knockForce);
    // 5 - squash and stretch: scale the visual, never the physics body
    if (this.squashOn && this.squashAmount > 0) this.squash();
    // 6 - directional sparks: the same cone as the web demo, aimed along the hit
    if (this.sparksOn && this.sparkCount > 0) {
      const angle = Phaser.Math.RadToDeg(Math.atan2(dir.y, dir.x));
      const emitter = this.scene.add.particles(hitPoint.x, hitPoint.y, this.sparkTexture, {
        speed: { min: 50, max: 160 },
        angle: { min: angle - 25, max: angle + 45 },
        gravityY: 420,
        lifespan: { min: 220, max: 460 },
        scale: { start: 1, end: 0 },
        emitting: false,
      });
      emitter.explode(this.sparkCount);
      this.liveSparks.push(emitter);
    }
  }

  freeze(ms) {
    // Physics, tweens, animations and the scene clock all pause together.
    window.clearTimeout(this.unfreezeTimer);
    this.scene.physics.world.pause();
    this.scene.tweens.pauseAll();
    this.scene.anims.pauseAll();
    this.scene.time.paused = true;
    this.frozen = true;
    // Real time: setTimeout sees through the freeze, so it can always end.
    this.unfreezeTimer = window.setTimeout(() => this.unfreeze(), ms);
  }

  unfreeze() {
    if (!this.frozen) return;
    this.frozen = false;
    this.scene.physics.world.resume();
    this.scene.tweens.resumeAll();
    this.scene.anims.resumeAll();
    this.scene.time.paused = false;
  }

  squash() {
    const a = this.squashAmount;
    // Compress along the vertical, then spring back with a little overshoot —
    // the stretch half of squash and stretch.
    this.scene.tweens.killTweensOf(this.victim);
    this.victim.setScale(1 + 0.4 * a, 1 - 0.5 * a);
    this.scene.tweens.add({
      targets: this.victim,
      scaleX: 1,
      scaleY: 1,
      duration: 360,
      ease: "Elastic.easeOut",
    });
  }

  update(dt) {
    // 3 - hit flash: one real frame per tick, so it is visible during the hit stop
    if (this.flashLeft > 0 && --this.flashLeft === 0) this.victim.clearTint();

    // 2 - screen shake: smooth sines under an exponential envelope, on the real clock
    if (this.shakeT >= 0) {
      this.shakeT += dt;
      const env = Math.exp(-this.shakeDecay * this.shakeT);
      if (env < 0.01) {
        this.shakeT = -1;
        this.world.setPosition(this.worldHome.x, this.worldHome.y);
      } else {
        const w = 2 * Math.PI * this.shakeFreq * this.shakeT;
        this.world.setPosition(
          this.worldHome.x + this.shakeAmp * env * Math.sin(w),
          this.worldHome.y + this.shakeAmp * 0.6 * env * Math.sin(w * 1.27 + 1.9),
        );
      }
    }

    // 4 - knockback damping: scaled time, so it stops dead during the hit stop
    if (!this.frozen && this.knockbackOn) {
      const body = this.victim.body;
      if (body && (body.velocity.x !== 0 || body.velocity.y !== 0)) {
        body.velocity.scale(Math.exp(-this.knockDamp * dt));
        if (body.velocity.lengthSq() < 144) this.victim.setVelocity(0, 0);
      }
    }

    // spent spark emitters clean themselves up
    this.liveSparks = this.liveSparks.filter((emitter) => {
      if (emitter.active && emitter.getAliveParticleCount() > 0) return true;
      emitter.destroy();
      return false;
    });
  }

  destroy() {
    this.scene.events.off("preupdate", this.onPreUpdate);
    window.clearTimeout(this.unfreezeTimer);
    this.unfreeze();
    for (const emitter of this.liveSparks) emitter.destroy();
    this.liveSparks = [];
  }
}
`;
}

export type SandboxEngine = "godot" | "unity" | "phaser";

export interface SandboxCodeTab {
  id: string;
  engine: SandboxEngine;
  /** File name shown on the sub-tab, e.g. "hit_feel.gd". */
  label: string;
  code: string;
}

export function buildSandboxCodeTabs(p: SandboxParams): SandboxCodeTab[] {
  return [
    { id: "gd-hit", engine: "godot", label: "hit_feel.gd", code: godotHitFeel(p) },
    { id: "cs-hit", engine: "unity", label: "HitFeel.cs", code: unityHitFeel(p) },
    { id: "cs-flash", engine: "unity", label: "HitFlash.shader", code: unityHitFlashShader(p) },
    { id: "js-hit", engine: "phaser", label: "hit-feel.js", code: phaserHitFeel(p) },
  ];
}
