extends Node2D

var feel := HitFeel.new()
var victim := CharacterBody2D.new()
var sound := AudioStreamPlayer.new()

func _ready() -> void:
	var camera := Camera2D.new()
	camera.position = Vector2(240, 135)
	add_child(camera)
	victim.position = Vector2(240, 150)
	add_child(victim)
	var visual := Sprite2D.new()
	visual.name = "Visual"
	visual.texture = preload("res://prop.png")
	visual.scale = Vector2(2, 2)
	victim.add_child(visual)
	var particles := GPUParticles2D.new()
	particles.one_shot = true
	particles.emitting = false
	particles.lifetime = 0.35
	var particle_material := ParticleProcessMaterial.new()
	particle_material.initial_velocity_min = 25
	particle_material.initial_velocity_max = 170
	particle_material.gravity = Vector3(0, 180, 0)
	particle_material.color = Color("#ffd456")
	particles.process_material = particle_material
	add_child(particles)
	add_child(sound)
	sound.stream = preload("res://hit.wav")
	var text := Label.new()
	text.text = "Space  /  Replay hit"
	text.position = Vector2(24, 24)
	add_child(text)
	feel.camera = camera
	feel.victim = victim
	feel.sparks = particles
	add_child(feel)

func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_accept") and not event.is_echo():
		victim.position = Vector2(240, 150)
		feel.impact(Vector2.RIGHT, victim.position)
		sound.play()
