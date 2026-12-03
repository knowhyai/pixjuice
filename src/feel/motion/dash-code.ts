import type { DashParams, Engine } from "./model";

export function dashCode(p: DashParams, engine: Engine): string {
  if (engine === "godot") return `# DashGhost.gd · attach to a Node2D. Assign a player Sprite2D in the inspector.
# Call dash(Vector2(facing, 0)). Check invincible before resolving contact damage.
# This controls sprite position. For physics, apply motion through your body controller.
extends Node2D

@export var player: Sprite2D
const DISTANCE := ${p.distance} * 1.0
const DURATION := ${p.duration / 1000} * 1.0
const CURVE := ${p.curve} * 1.0
const INTERVAL := ${p.interval / 1000} * 1.0
const GHOSTS := ${p.ghosts}
const FADE := ${p.ghostFade / 1000} * 1.0
const TINT := Color("${p.ghostColor}")
const I_FRAMES := ${p.invincible / 1000} * 1.0
const BLINK := ${p.blink} * 1.0
var invincible := false
var running := false
var origin := Vector2.ZERO
var direction := Vector2.ZERO
var elapsed := 0.0
var next_ghost := 0.0
var base_alpha := 1.0
var ghosts: Array[Sprite2D] = []

func dash(dir: Vector2) -> void:
    if running or dir.is_zero_approx() or not is_instance_valid(player):
        return
    running = true
    invincible = I_FRAMES > 0.0
    origin = player.global_position
    direction = dir.normalized()
    elapsed = 0.0
    next_ghost = 0.0
    base_alpha = player.modulate.a
    dust(origin, -direction, ${p.dustStart})

func pos(age: float) -> Vector2:
    return origin + direction * DISTANCE * (1.0 - pow(1.0 - clampf(age / DURATION, 0.0, 1.0), CURVE))

func _process(delta: float) -> void:
    if not running:
        return
    if not is_instance_valid(player):
        invincible = false
        running = false
        return
    var before := elapsed
    elapsed += delta
    if before < DURATION:
        player.global_position = pos(elapsed)
        while next_ghost < minf(elapsed, DURATION):
            if GHOSTS > 0:
                ghost(pos(next_ghost))
            next_ghost += INTERVAL
        if elapsed >= DURATION:
            dust(player.global_position, direction, ${p.dustEnd})
    invincible = elapsed < I_FRAMES
    var dim := invincible and int(elapsed * BLINK * 2.0) % 2 == 1
    player.modulate.a = base_alpha * (0.35 if dim else 1.0)
    running = elapsed < maxf(DURATION, I_FRAMES)

func ghost(at: Vector2) -> void:
    while ghosts.size() >= GHOSTS:
        ghosts.pop_front().queue_free()
    var image := Sprite2D.new()
    image.texture = player.texture
    image.hframes = player.hframes
    image.vframes = player.vframes
    image.frame = player.frame
    image.flip_h = player.flip_h
    image.flip_v = player.flip_v
    image.offset = player.offset
    image.centered = player.centered
    image.z_index = player.z_index - 1
    image.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
    image.modulate = Color(TINT, 0.48)
    add_child(image)
    image.global_transform = player.global_transform
    image.global_position = at
    ghosts.append(image)
    var tween := image.create_tween()
    tween.tween_property(image, "modulate:a", 0.0, FADE)
    tween.tween_callback(func():
        ghosts.erase(image)
        image.queue_free())

func dust(at: Vector2, dir: Vector2, count: int) -> void:
    for i in count:
        var particle := ColorRect.new()
        particle.size = Vector2.ONE * (2 + i % 4)
        particle.color = Color("#d5b5a0")
        particle.mouse_filter = Control.MOUSE_FILTER_IGNORE
        add_child(particle)
        particle.global_position = at
        var target := at + dir * randf_range(6, 30) + Vector2.UP * randf_range(4, 15)
        var tween := particle.create_tween().set_parallel()
        tween.tween_property(particle, "global_position", target, 0.29)
        tween.tween_property(particle, "modulate:a", 0.0, 0.29)
        tween.chain().tween_callback(particle.queue_free)

func _exit_tree() -> void:
    if running and is_instance_valid(player):
        player.modulate.a = base_alpha
`;

  if (engine === "unity") return `// DashGhost.cs · assign the player's SpriteRenderer and a small dust Sprite.
 // Call Dash(Vector2.right * facing). Check Invincible before applying damage.
 // For Rigidbody2D collision, feed the position delta through your physics controller.
using UnityEngine;
using System.Collections;
using System.Collections.Generic;

public class DashGhost : MonoBehaviour
{
    [SerializeField] SpriteRenderer player;
    [SerializeField] Sprite dustSprite;
    [SerializeField] float pixelsPerUnit = 100f;
    const float Distance = ${p.distance}f, Duration = ${p.duration / 1000}f, Curve = ${p.curve}f;
    const float Interval = ${p.interval / 1000}f, Fade = ${p.ghostFade / 1000}f, IFrames = ${p.invincible / 1000}f, Blink = ${p.blink}f;
    const int MaxGhosts = ${p.ghosts};
    readonly List<SpriteRenderer> ghosts = new List<SpriteRenderer>();
    readonly HashSet<SpriteRenderer> effects = new HashSet<SpriteRenderer>();
    Coroutine dash;
    Color baseColor;
    public bool Invincible { get; private set; }

    public void Dash(Vector2 direction)
    {
        if (dash != null || !player || direction.sqrMagnitude == 0f) return;
        baseColor = player.color;
        dash = StartCoroutine(Run(direction.normalized));
    }

    IEnumerator Run(Vector2 dir)
    {
        Vector3 origin = transform.position;
        Vector3 At(float age) => origin + (Vector3)dir *
            ((Distance / Mathf.Max(1f, pixelsPerUnit)) * (1f - Mathf.Pow(1f - Mathf.Clamp01(age / Duration), Curve)));
        float start = Time.unscaledTime, nextGhost = 0f;
        bool landed = false;
        Invincible = IFrames > 0f;
        Dust(origin, -dir, ${p.dustStart});
        while (true)
        {
            float age = Time.unscaledTime - start;
            if (!landed)
            {
                transform.position = At(age);
                while (nextGhost < Mathf.Min(age, Duration))
                {
                    if (MaxGhosts > 0) Ghost(At(nextGhost) + player.transform.position - transform.position);
                    nextGhost += Interval;
                }
                landed = age >= Duration;
                if (landed) Dust(transform.position, dir, ${p.dustEnd});
            }
            Invincible = age < IFrames;
            Color tint = baseColor;
            if (Invincible && Mathf.FloorToInt(age * Blink * 2f) % 2 == 1) tint.a *= 0.35f;
            player.color = tint;
            if (landed && !Invincible) break;
            yield return null;
        }
        player.color = baseColor;
        dash = null;
    }

    void Ghost(Vector3 position)
    {
        while (ghosts.Count >= MaxGhosts)
        {
            var oldest = ghosts[0];
            ghosts.RemoveAt(0);
            effects.Remove(oldest);
            if (oldest) Destroy(oldest.gameObject);
        }
        var ghost = NewSprite("Dash ghost", player.sprite, position);
        ghost.transform.rotation = player.transform.rotation;
        ghost.transform.localScale = player.transform.lossyScale;
        ghost.flipX = player.flipX;
        ghost.flipY = player.flipY;
        ColorUtility.TryParseHtmlString("${p.ghostColor}", out Color tint);
        tint.a = 0.48f;
        ghosts.Add(ghost);
        StartCoroutine(Expire(ghost, tint, Vector3.zero, Fade));
    }

    void Dust(Vector3 position, Vector2 direction, int count)
    {
        if (!dustSprite) return;
        for (int i = 0; i < count; i++)
        {
            var dust = NewSprite("Dash dust", dustSprite, position);
            Vector3 drift = (Vector3)direction * Random.Range(0.08f, 0.32f) + Vector3.up * Random.Range(0.04f, 0.18f);
            StartCoroutine(Expire(dust, new Color32(213, 181, 160, 255), drift, 0.29f));
        }
    }

    SpriteRenderer NewSprite(string label, Sprite art, Vector3 position)
    {
        var image = new GameObject(label, typeof(SpriteRenderer)).GetComponent<SpriteRenderer>();
        // World-space sprites stay where they were emitted, even if the player moves.
        effects.Add(image);
        image.transform.position = position;
        image.sprite = art;
        image.sortingLayerID = player.sortingLayerID;
        image.sortingOrder = player.sortingOrder - 1;
        return image;
    }

    IEnumerator Expire(SpriteRenderer image, Color tint, Vector3 drift, float duration)
    {
        var origin = image.transform.position;
        float start = Time.unscaledTime, alpha = tint.a;
        for (float age = 0f; image && age < duration; age = Time.unscaledTime - start)
        {
            image.transform.position = origin + drift * (age / duration);
            tint.a = alpha * (1f - age / duration);
            image.color = tint;
            yield return null;
        }
        ghosts.Remove(image);
        effects.Remove(image);
        if (image) Destroy(image.gameObject);
    }

    void OnDisable()
    {
        StopAllCoroutines();
        if (dash != null && player) player.color = baseColor;
        dash = null;
        Invincible = false;
        foreach (var effect in effects)
            if (effect) Destroy(effect.gameObject);
        effects.Clear();
        ghosts.Clear();
    }
}
`;

  return `// Phaser 3 · once in create(): this.dashGhost = makeDash(this, playerSprite);
 // On input: this.dashGhost.start(facing, 0). In damage logic: if (this.dashGhost.invincible) return;
 // This is a visual controller. For Arcade or Matter, route each position delta through your physics.
function makeDash(scene, player) {
  const distance = ${p.distance}, duration = ${p.duration}, curve = ${p.curve};
  const interval = ${p.interval}, maxGhosts = ${p.ghosts}, fade = ${p.ghostFade};
  const iframeMs = ${p.invincible}, blink = ${p.blink}, tint = 0x${p.ghostColor.slice(1)};
  const ghosts = [];
  let running = false, invincible = false;
  function expire(image, life, dx = 0, dy = 0) {
    return scene.tweens.add({
      targets: image, alpha: 0, x: image.x + dx, y: image.y + dy, duration: life,
      onComplete: () => {
        const index = ghosts.findIndex(entry => entry.image === image);
        if (index >= 0) ghosts.splice(index, 1);
        image.destroy();
      }
    });
  }
  function dust(x, y, dx, dy, count) {
    for (let i = 0; i < count; i++) {
      const drift = Phaser.Math.Between(8, 34);
      const dot = scene.add.rectangle(x, y, 2 + i % 4, 2 + i % 4, 0xd5b5a0).setDepth(player.depth - 1);
      expire(dot, 290, dx * drift, dy * drift - Phaser.Math.Between(4, 15));
    }
  }
  return {
    get invincible() { return invincible; },
    start(dx, dy = 0) {
      const length = Math.hypot(dx, dy);
      if (running || !length) return;
      running = true;
      invincible = iframeMs > 0;
      dx /= length;
      dy /= length;
      const x = player.x, y = player.y, alpha = player.alpha;
      let nextGhost = 0, landed = false;
      const at = age => distance * (1 - Math.pow(1 - Math.min(1, age / duration), curve));
      dust(x, y, -dx, -dy, ${p.dustStart});
      scene.tweens.addCounter({
        from: 0, to: Math.max(duration, iframeMs), duration: Math.max(duration, iframeMs),
        onUpdate(tween) {
          const age = tween.getValue();
          if (!landed) {
            player.setPosition(x + dx * at(age), y + dy * at(age));
            while (nextGhost < Math.min(age, duration)) {
              if (maxGhosts > 0) {
                if (ghosts.length >= maxGhosts) {
                  const old = ghosts.shift();
                  old.tween.stop();
                  old.image.destroy();
                }
                const image = scene.add.image(x + dx * at(nextGhost), y + dy * at(nextGhost),
                  player.texture.key, player.frame.name).setOrigin(player.originX, player.originY)
                  .setScale(player.scaleX, player.scaleY).setRotation(player.rotation)
                  .setFlip(player.flipX, player.flipY).setTint(tint).setAlpha(0.48).setDepth(player.depth - 1);
                ghosts.push({ image, tween: expire(image, fade) });
              }
              nextGhost += interval;
            }
            landed = age >= duration;
            if (landed) dust(player.x, player.y, dx, dy, ${p.dustEnd});
          }
          invincible = age < iframeMs;
          player.setAlpha(alpha * (invincible && Math.floor(age * blink / 500) % 2 ? 0.35 : 1));
        },
        onComplete() { player.setAlpha(alpha); running = false; invincible = false; }
      });
    }
  };
}
`;
}
