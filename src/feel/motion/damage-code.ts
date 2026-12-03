import type { DamageParams, Engine } from "./model";

export function damageCode(p: DamageParams, engine: Engine): string {
  if (engine === "godot") return `# DamageNumbers.gd · attach to a world-space Node2D with an identity transform.
# From your hit callback: $DamageNumbers.hit(target.global_position, damage, critical)
extends Node2D

const FADE := ${p.fade / 1000} * 1.0
const GRAVITY := ${p.gravity} * 1.0
const PUNCH := ${p.punch / 100} * 1.0
const JITTER := ${p.jitter} * 1.0
const SPREAD := ${p.spread} * 1.0
const CRITICAL := Color("${p.critColor}")
var combo := 0
var last_hit_ms := -1000

func hit(at: Vector2, amount: int, critical: bool) -> void:
    var now := Time.get_ticks_msec()
    combo = combo + 1 if now - last_hit_ms < 420 else 0
    last_hit_ms = now
    var offset := sin(combo * 2.4) * SPREAD / 2.0
    var label := Label.new()
    label.text = str(amount)
    label.mouse_filter = Control.MOUSE_FILTER_IGNORE
    label.add_theme_font_size_override("font_size", 29 if critical else 20)
    label.add_theme_color_override("font_color", CRITICAL if critical else Color.WHITE)
    label.add_theme_color_override("font_outline_color", Color("#111329"))
    label.add_theme_constant_override("outline_size", 5)
    add_child(label)
    var middle := label.get_minimum_size() / 2.0
    label.pivot_offset = middle
    var place := func(progress: float) -> void:
        var age := progress * FADE
        var jitter := sin(age * 95.0) * JITTER * (1.0 - progress) if critical else 0.0
        label.global_position = at - middle + Vector2(
            offset * (0.45 + progress * 0.55) + jitter,
            -135.0 * age + GRAVITY * age * age * 0.5)
        label.scale = Vector2.ONE * (1.0 + PUNCH * exp(-age * 12.0))
        label.modulate.a = minf(1.0, (1.0 - progress) * 2.5)
    place.call(0.0)
    var tween := label.create_tween()
    tween.tween_method(place, 0.0, 1.0, FADE)
    tween.tween_callback(label.queue_free)
`;

  if (engine === "unity") return `// DamageNumbers.cs · call Hit(target.position, damage, critical).
// Set pixelsPerUnit to match your sprite import scale. Y points up in Unity.
using UnityEngine;
using System.Collections;

public class DamageNumbers : MonoBehaviour
{
    [SerializeField] float pixelsPerUnit = 100f;
    const float Fade = ${p.fade / 1000}f, Gravity = ${p.gravity}f, Punch = ${p.punch / 100}f;
    const float Jitter = ${p.jitter}f, Spread = ${p.spread}f;
    float lastHit = -10f;
    int combo;

    public void Hit(Vector3 at, int amount, bool critical)
    {
        float now = Time.unscaledTime;
        combo = now - lastHit < 0.42f ? combo + 1 : 0;
        lastHit = now;
        var label = new GameObject("Damage number", typeof(TextMesh)).GetComponent<TextMesh>();
        label.transform.SetParent(transform, true);
        label.text = amount.ToString();
        label.anchor = TextAnchor.MiddleCenter;
        label.fontSize = critical ? 58 : 40;
        label.characterSize = 0.1f;
        label.GetComponent<MeshRenderer>().sortingOrder = 100;
        Color tint = Color.white;
        if (critical) ColorUtility.TryParseHtmlString("${p.critColor}", out tint);
        StartCoroutine(Pop(label, at, tint, critical, Mathf.Sin(combo * 2.4f) * Spread / 2f));
    }

    IEnumerator Pop(TextMesh label, Vector3 at, Color tint, bool critical, float offset)
    {
        float started = Time.unscaledTime;
        for (float age = 0; age < Fade; age = Time.unscaledTime - started)
        {
            float t = age / Fade;
            float jitter = critical ? Mathf.Sin(age * 95f) * Jitter * (1f - t) : 0f;
            label.transform.position = at + new Vector3(
                offset * (0.45f + t * 0.55f) + jitter, 135f * age - Gravity * age * age / 2f, 0f
            ) / Mathf.Max(1f, pixelsPerUnit);
            label.transform.localScale = Vector3.one * (1f + Punch * Mathf.Exp(-age * 12f));
            tint.a = Mathf.Min(1f, (1f - t) * 2.5f);
            label.color = tint;
            yield return null;
        }
        Destroy(label.gameObject);
    }
}
`;

  return `// Phaser 3 · once in create(): this.showDamage = makeDamageNumbers(this);
// On hit: this.showDamage(target.x, target.y, damage, critical);
function makeDamageNumbers(scene) {
  const fade = ${p.fade}, gravity = ${p.gravity}, punch = ${p.punch / 100};
  const jitter = ${p.jitter}, spread = ${p.spread};
  let lastHit = -1000, combo = 0;
  return (x, y, amount, critical = false) => {
    const now = scene.time.now;
    combo = now - lastHit < 420 ? combo + 1 : 0;
    lastHit = now;
    const offset = Math.sin(combo * 2.4) * spread / 2;
    const label = scene.add.text(x, y, String(amount), {
      fontFamily: "monospace", fontSize: critical ? "29px" : "20px", fontStyle: "bold",
      color: critical ? "${p.critColor}" : "#ffffff", stroke: "#111329", strokeThickness: 4
    }).setOrigin(0.5).setDepth(100);
    const place = t => {
      const age = t * fade / 1000;
      const shake = critical ? Math.sin(age * 95) * jitter * (1 - t) : 0;
      label.setPosition(x + offset * (0.45 + t * 0.55) + shake, y - 135 * age + gravity * age * age / 2);
      label.setScale(1 + punch * Math.exp(-age * 12));
      label.setAlpha(Math.min(1, (1 - t) * 2.5));
    };
    place(0);
    scene.tweens.addCounter({
      from: 0, to: 1, duration: fade,
      onUpdate: tween => place(tween.getValue()),
      onComplete: () => label.destroy()
    });
    return label;
  };
}
`;
}
