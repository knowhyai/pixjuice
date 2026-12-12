#!/usr/bin/env python3
"""Render and QC the CC0 library. Requires NumPy, SciPy, FFmpeg and ffprobe."""

import argparse
import hashlib
import json
from pathlib import Path
import shutil
import struct
import subprocess
import tempfile
import wave

import numpy as np
from scipy import ndimage, signal

ROOT = Path(__file__).resolve().parents[1]
RECIPES = ROOT / "scripts/sfx/recipes.json"
DEST = ROOT / "public/sfx-library"
RATE = 44100
OVERSAMPLE = 4
SR = RATE * OVERSAMPLE
FADE = round(RATE * .003)
TARGETS = {
    "ui": -24, "pickup": -20, "movement": -20, "melee": -16,
    "impact": -16, "magic": -16, "dungeon": -16, "game-state": -16,
    "retro-8bit": -20,
    "boss-monsters": -19,
    "scifi-laser": -19,
    "loot-progression": -20,
    "dialogue-voices": -23,
    "ambience-weather": -23,
}
LIMITS = {"ui": .25, "pickup": .60}
EXPLOSIONS = {"small-explosion", "big-explosion"}
FORMATS = {"wav": "pcm_s16le", "ogg": "vorbis", "m4a": "aac"}


def seconds(length, rate=SR):
    return np.arange(round(length * rate)) / rate


def smooth(t):
    return np.sin(np.pi * np.clip(t, 0, 1) / 2) ** 2


def envelope(t, duration, decay=2.3):
    return np.minimum(1, t / .0015) * np.exp(-t * decay / duration) * smooth((duration - t) / .012)


def band(x, low, high):
    sos = signal.butter(2, (low, high), "bandpass", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def unit(x):
    return x / max(1e-12, np.max(np.abs(x)))


def blep(phase, step):
    rising = np.clip(1 - phase / step, 0, 1)
    falling = np.clip(1 - (1 - phase) / step, 0, 1)
    return falling ** 2 - rising ** 2


def oscillator(freq, shape):
    step = freq / SR
    phase = np.cumsum(step) % 1
    if shape == "square":
        return np.where(phase < .5, 1., -1.) + blep(phase, step) - blep((phase + .5) % 1, step)
    if shape == "saw":
        return 2 * phase - 1 - blep(phase, step)
    return np.sin(2 * np.pi * phase)


def modal(t, base, duration, rng, material="metal"):
    ratios, gains, decays = {
        "metal": ([1, 1.43, 1.97, 2.69, 3.71], [1, .62, .36, .25, .13], [3, 5, 8, 11, 15]),
        "wood": ([1, 1.61, 2.47, 3.14], [1, .39, .21, .09], [4, 7, 8, 12]),
    }[material]
    return unit(sum(
        gain * np.sin(2 * np.pi * base * ratio * t + rng.uniform(-.18, .18))
        * np.exp(-decay * t / duration)
        for ratio, gain, decay in zip(ratios, gains, decays)
    )) * np.minimum(1, t / .001) * smooth((duration - t) / .014)


def noise_burst(t, low, high, rng):
    return unit(band(rng.standard_normal(len(t)), low, high))


def impulses(t, density, low, high, rng, sustained):
    result = np.zeros(len(t))
    onset = 0.
    while onset < t[-1]:
        length = rng.uniform(.008, .040)
        pulse = seconds(length)
        brightness = rng.uniform(.65, 1.35)
        grain = noise_burst(pulse, low * brightness, high * brightness, rng)
        start = round(onset * SR)
        end = min(start + len(pulse), len(t))
        gain = rng.uniform(.28, 1)
        if not sustained:
            gain *= np.exp(-2.5 * onset / t[-1])
        result[start:end] += (gain * grain * envelope(pulse, length, 4))[:end-start]
        onset += rng.uniform(.25, 1.75) / density
    return result


def render_layer(layer, t, duration, rng, pitch, texture, loop):
    kind = layer["type"]
    if kind in {"osc", "fm"}:
        curve = np.clip(t / duration, 0, 1) ** (.8 if layer["endHz"] > layer["startHz"] else .42)
        freq = pitch * layer["startHz"] * (layer["endHz"] / layer["startHz"]) ** curve
        if kind == "osc":
            return oscillator(freq, layer["wave"]) * envelope(t, duration)
        phase = 2 * np.pi * np.cumsum(freq) / SR
        index = 1.85 * np.exp(-2.6 * t / duration) + .38
        fm = np.sin(phase + index * np.sin(phase * 1.417)) + .19 * np.sin(phase * .5)
        dark = signal.sosfilt(signal.butter(2, 950, fs=SR, output="sos"), fm)
        brightness = np.exp(-1.8 * t / duration)
        return (dark + brightness * (fm - dark)) * envelope(t, duration, 1.7)
    if kind in {"noise", "bed", "crackle"}:
        low, high = layer["lowHz"] * texture, layer["highHz"] * texture
        if kind == "crackle":
            return impulses(t, layer["density"], low, high, rng, loop)
        color = noise_burst(t, low, high, rng)
        return color if kind == "bed" else color * envelope(t, duration, 2.65)
    if kind == "mode":
        return modal(t, layer["frequency"] * pitch, duration, rng)
    if kind == "wood":
        cavity = modal(t, layer["frequency"] * pitch, duration * .58, rng, "wood")
        for offset, low, high, gain, decay in (
            (0, 395, 2800, 1.0, .38), (.039, 820, 5100, .67, .27),
            (.094, 180, 1800, .78, .32), (.159, 650, 4500, .43, .22),
        ):
            start = round(offset * duration * SR)
            grain_t = t[:round(duration * decay * SR)]
            grain = noise_burst(grain_t, low * texture, high * texture, rng)
            cavity[start:start+len(grain)] += gain * grain * envelope(grain_t, grain_t[-1], 3.2)
        return cavity
    if kind == "note":
        result = np.zeros(len(t))
        spacing = duration * .71 / len(layer["notes"])
        for i, note in enumerate(layer["notes"]):
            start = round(i * spacing * SR)
            length = min(duration - i * spacing, spacing * 2.1)
            time = seconds(length)
            freq = np.full(len(time), note * pitch)
            tone = .65 * oscillator(freq, "square") + .35 * np.sin(4 * np.pi * freq * time)
            step = min(len(tone), len(t) - start)
            result[start:start+step] += (tone * envelope(time, length, 2.8))[:step]
        return result
    if kind == "heartbeat":
        t = np.mod(t + .027, duration)
        result = np.zeros(len(t))
        for offset, gain in [(0, 1), (.185, .70)]:
            dt = np.maximum(0, t - offset)
            freq = layer["frequency"] * pitch
            pulse = np.sin(2 * np.pi * freq * dt) + .28 * np.sin(2 * np.pi * freq * 1.72 * dt)
            result += gain * pulse * smooth(dt / .009) * np.exp(-dt / .069) * smooth((.36 - dt) / .12)
        return result
    raise ValueError(f"Unknown layer {kind}")


def synthesize(recipe):
    rng = np.random.default_rng(recipe["seed"])
    loop = recipe.get("loop", False)
    duration = recipe["seconds"]
    overlap = .048 if loop else 0
    length = round(SR * (duration + overlap))
    channels = 2 if recipe.get("stereo") else 1
    output = np.zeros((length, channels))
    texture = recipe.get("texture", 1)
    pitch = recipe.get("pitch", 1)
    timing = recipe.get("timing", 1)
    for layer in recipe["layers"]:
        start = round(layer.get("offset", 0) * timing * SR)
        layer_length = min((length - start) / SR, layer.get("duration", duration + overlap) * timing)
        t = seconds(layer_length)
        if layer["type"] == "heartbeat":
            layer_length = duration
        primary = render_layer(layer, t, layer_length, rng, pitch, texture, loop)
        if channels == 1:
            mix = primary[:, None]
        else:
            width = .52 if layer["type"] in {"crackle", "noise", "bed"} else .06
            secondary = render_layer(layer, t, layer_length, rng, pitch * 1.009, texture, loop)
            mix = np.column_stack((primary, (1 - width) * primary + width * secondary))
        output[start:start+len(mix)] += layer["gain"] * mix
    if loop:
        frames = round(duration * SR)
        overlap = length - frames
        blend = smooth(np.linspace(0, 1, overlap))[:, None]
        output[:overlap] = output[frames:] * (1 - blend) + output[:overlap] * blend
        output = output[:frames]
    return output


def k_weight(x):
    # BS.1770 prefilter and RLB biquad, mapped to the delivery sample rate.
    k = np.tan(np.pi * 1681.974450955533 / RATE)
    q = .7071752369554196
    v = 10 ** (3.999843853973347 / 20)
    root = v ** .4996667741545416
    a = [1 + k / q + k*k, 2 * (k*k - 1), 1 - k / q + k*k]
    b = [v + root*k/q + k*k, 2 * (k*k - v), v - root*k/q + k*k]
    pre = signal.lfilter(b, a, x, axis=0)
    k = np.tan(np.pi * 38.13547087602444 / RATE)
    q = .5003270373238773
    a = np.array([1+k/q+k*k, 2*(k*k-1), 1-k/q+k*k])
    return signal.lfilter([1, -2, 1], a / a[0], pre, axis=0)


def loudness(x):
    energy = np.sum(k_weight(x) ** 2, axis=1)
    # A sub-400 ms one-shot uses its entire duration as one K-weighted block.
    size, hop = round(.4 * RATE), round(.1 * RATE)
    if len(energy) < size:
        return -.691 + 10 * np.log10(np.mean(energy))
    blocks = np.array([np.mean(energy[i:i+size]) for i in range(0, len(energy)-size+1, hop)])
    absolute = blocks[blocks > 10 ** ((-70 + .691) / 10)]
    relative = absolute[absolute > .1 * np.mean(absolute)]
    return -.691 + 10 * np.log10(np.mean(relative))


def true_peak(x):
    return 20 * np.log10(np.max(np.abs(signal.resample_poly(x, 4, 1, axis=0))))


def highpass_filter(hz):
    return signal.butter(2, hz, "highpass", fs=RATE, output="sos")


def master(recipe):
    raw = synthesize(recipe)
    loop = recipe.get("loop", False)
    highpass = 25 if recipe["id"] in EXPLOSIONS else 30
    filt = highpass_filter(highpass)
    target = TARGETS[recipe["cat"]]
    for drive in (1.2, 2.0, 3.4, 5.2, 8.0, 13.0):
        # Waveshaping occurs at 176.4 kHz. The polyphase decimator removes
        # out-of-band products before the delivery-rate high-pass stage.
        shaped = np.tanh(drive * raw)
        if loop:
            shaped = np.tile(shaped, (3, 1))
        out = signal.resample_poly(shaped, 1, OVERSAMPLE, axis=0)
        out = signal.sosfilt(filt, out, axis=0)
        if loop:
            fixed = round(recipe["seconds"] * RATE)
            out = out[fixed:2*fixed]
            # Choose a quiet crossing on both channels, away from the
            # crossfade of the raw grains.
            candidates = np.arange(round(.075 * RATE), fixed-FADE)
            at = out[candidates]
            before = out[candidates-1]
            cost = np.max(np.abs(at) + np.abs(before) + 4*np.abs(at-before), axis=1)
            # Keep audible content in the first few ms after the zero crossing.
            soon = ndimage.maximum_filter1d(np.max(np.abs(out), axis=1), 90, origin=-45, mode="wrap")
            before_crossing = at[:, 0] * before[:, 0] > 0
            too_quiet = soon[candidates] < .012 * np.max(np.abs(out))
            cost[before_crossing | too_quiet] = np.inf
            seam = candidates[np.argmin(cost)]
            out = np.roll(out, -seam, axis=0)
        if not loop:
            fade = smooth(np.linspace(0, 1, FADE))[:, None]
            window = np.ones((len(out), 1))
            window[:FADE] = fade
            window[-FADE:] = fade[::-1]
            out = (out - np.sum(out * window, axis=0) / np.sum(window)) * window
        else:
            out -= np.mean(out, axis=0)
        out *= 10 ** ((target - loudness(out)) / 20)
        peak = true_peak(out)
        if peak <= -2.3:
            return out
        if peak <= -1.35:
            return out * 10 ** ((-2.3 - peak) / 20)
    raise ValueError(f"{recipe['id']}: crest factor cannot meet headroom and loudness")


def pcm(x):
    return np.rint(x * 32767).astype("<i2")


def chunk(name, data):
    return name + struct.pack("<I", len(data)) + data + b"\0" * (len(data) % 2)


def write_wav(path, x, loop_points=None):
    channels = x.shape[1]
    content = b"WAVE" + chunk(b"fmt ", struct.pack("<HHIIHH", 1, channels, RATE, RATE*channels*2, channels*2, 16))
    if loop_points:
        content += chunk(b"smpl", struct.pack("<15I", 0, 0, round(1e9/RATE), 60, 0, 0, 0, 1, 0,
                                               0, 0, loop_points[0], loop_points[1], 0, 0))
    content += chunk(b"data", pcm(x).tobytes())
    path.write_bytes(b"RIFF" + struct.pack("<I", len(content)) + content)


def command(*args):
    result = subprocess.run([str(arg) for arg in args], capture_output=True)
    if result.returncode:
        raise RuntimeError(f"{args[0]}: {result.stderr.decode().strip()}")
    return result.stdout


def encode(wav, dest):
    codecs = {"ogg": ["-c:a", "libvorbis", "-q:a", "5"],
              "m4a": ["-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart"]}
    if shutil.which("oggenc"):
        serial = int(hashlib.sha256(dest.stem.encode()).hexdigest()[:7], 16)
        command("oggenc", "-Q", "-q", "5", "-s", serial, "-o", dest.with_suffix(".ogg"), wav)
        del codecs["ogg"]
    for ext, options in codecs.items():
        command("ffmpeg", "-v", "error", "-y", "-i", wav, "-fflags", "+bitexact",
                "-map_metadata", "-1", "-flags:a", "+bitexact", *options, dest.with_suffix("." + ext))


def file_metrics(x, target, cap, label, codec, loop=False):
    loud = loudness(x)
    peak = true_peak(x)
    amplitude = np.max(np.abs(x), axis=1)
    onset = np.flatnonzero(amplitude >= .001)[0] * 1000 / RATE
    dc = np.max(np.abs(np.mean(x, axis=0)))
    duration = len(x) / RATE
    # Encoders can append padding of up to one AAC frame. ffprobe's
    # playable duration is checked separately, and padding is excluded here.
    if not (abs(loud - target) <= 1.5 and peak <= -1.0 and onset <= 5
            and (cap is None or duration <= cap + 1/RATE)
            and dc < (.0002 if codec == "wav" else .004)
            and np.max(amplitude) < 1):
        raise ValueError(f"{label}.{codec}: {loud:.3f} LUFS, {peak:.3f} dBTP, "
                         f"{onset:.3f} ms onset, {duration:.6f} s, DC={dc:.6f}")
    result = {"lufs": round(float(loud), 3), "peak": round(float(peak), 3), "onsetMs": round(float(onset), 3),
              "seconds": round(duration, 6), "dc": round(float(dc), 7)}
    if loop:
        seam = np.max(np.abs(x[-1] - x[0]))
        zero = max(amplitude[0], amplitude[-1])
        if seam > .017 or zero > .023:
            raise ValueError(f"{label}.{codec}: loop discontinuity {seam:.5f}, endpoint {zero:.5f}")
        result.update(seam=round(float(seam), 6), seamZero=round(float(zero), 6))
    return result


def validate(recipe, directory):
    name = recipe["id"]
    stem = directory / name
    channels = 2 if recipe.get("stereo") else 1
    loop = recipe.get("loop", False)
    target = TARGETS[recipe["cat"]]
    cap = 2.5 if name in EXPLOSIONS else LIMITS.get(recipe["cat"])
    metrics, files = {}, {}
    for ext, codec in FORMATS.items():
        path = stem.with_suffix("." + ext)
        probe = json.loads(command("ffprobe", "-v", "error", "-select_streams", "a:0",
                                   "-show_streams", "-of", "json", path))["streams"][0]
        if (probe["codec_name"] != codec or int(probe["sample_rate"]) != RATE
                or probe["channels"] != channels or (ext == "wav" and probe["bits_per_sample"] != 16)):
            raise ValueError(f"{path}: unexpected format {probe}")
        data = path.read_bytes()
        files[ext] = {"url": f"/sfx-library/{path.name}", "bytes": len(data),
                      "sha256": hashlib.sha256(data).hexdigest()}
        if ext == "wav":
            loop_points = None
            with wave.open(str(path)) as wav:
                x = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2").reshape(-1, channels) / 32768.
            if max(np.max(np.abs(x[0])), np.max(np.abs(x[-1]))) > 1/32768:
                raise ValueError(f"{path}: PCM edges lack fades")
            core = x
            if loop:
                smpl = data.index(b"smpl")
                count, _, _, _, start, end, _, _ = struct.unpack_from("<8I", data, smpl + 36)
                if count != 1 or start != FADE or end + FADE != len(x)-1:
                    raise ValueError(f"{path}: invalid smpl loop")
                loop_points = [start, end]
                core = x[start:end+1]
                if core[0, 0] * core[-1, 0] > 0:
                    raise ValueError(f"{path}: the loop boundary must cross zero")
                file_metrics(x, target, cap, name, ext)
            playable = core
        else:
            decoded = command("ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-c:a", "pcm_f32le", "-")
            decoded = np.frombuffer(decoded, dtype="<f4").reshape(-1, channels)
            if true_peak(decoded) > -1.0:
                raise ValueError(f"{path}: decoded true peak exceeds -1 dBTP")
            playable = decoded[:len(core)]
            codec_duration = float(probe["duration"])
            if abs(codec_duration - len(core)/RATE) > .025 or len(playable) < len(core) - 1024:
                raise ValueError(f"{path}: encoded duration or decode is incomplete")
        metrics[ext] = file_metrics(playable, target, cap, name, ext, loop)
    peaks = [np.max(np.abs(frame)) for frame in np.array_split(core, 40)]
    return {
        "id": name, "theme": recipe["theme"], "cat": recipe["cat"], "style": recipe["style"],
        "dur": metrics["wav"]["seconds"], "lufs": metrics["wav"]["lufs"], "peak": metrics["wav"]["peak"],
        "loop": loop, "loopPoints": loop_points, "channels": channels, "seed": recipe["seed"], "targetLufs": target,
        "highpassHz": 25 if name in EXPLOSIONS else 30, "fadeMs": 3,
        "tags": [recipe["cat"], recipe["style"], *recipe["theme"].split("-")],
        "pairs_with": recipe.get("pairs_with", []), "license": "CC0-1.0",
        "peaks": [round(float(v / max(peaks)), 3) for v in peaks], "files": files, "metrics": metrics,
    }


def entries():
    for recipe in json.loads(RECIPES.read_text())["clips"]:
        theme = recipe["id"]
        yield {**recipe, "theme": theme}
        for index, variant in enumerate(recipe.get("variants", []), start=1):
            yield {**recipe, **variant, "theme": theme, "id": f"{theme}_{index:02}"}


def verify_dsp():
    # An aliased 3rd harmonic of a 37 kHz square wave appears below 80 kHz.
    # Compare the foldback bin against the discontinuous reference oscillator.
    n = 1764
    freq = np.full(n, 37000.)
    phase = np.cumsum(freq / SR) % 1
    naive = 2 * (phase < .5).astype(float) - 1
    folded = round((SR - 3 * freq[0]) * n / SR)
    reference = abs(np.fft.rfft(naive)[folded])
    bandlimited = abs(np.fft.rfft(oscillator(freq, "square"))[folded])
    if bandlimited > reference * .25:
        raise ValueError("PolyBLEP square failed the alias rejection check")
    naive_saw = 2 * phase - 1
    reference = abs(np.fft.rfft(naive_saw)[folded])
    bandlimited = abs(np.fft.rfft(oscillator(freq, "saw"))[folded])
    if bandlimited > reference * .25:
        raise ValueError("PolyBLEP saw failed the alias rejection check")
    for cutoff in (25, 30):
        _, response = signal.sosfreqz(highpass_filter(cutoff), worN=[2, cutoff, 180], fs=RATE)
        low, knee, body = 20 * np.log10(np.abs(response))
        if not low < -40 or not -3.02 < knee < -3.00 or not body > -.01:
            raise ValueError(f"{cutoff} Hz high-pass failed its frequency response check")
    for recipe in entries():
        kinds = {layer["type"] for layer in recipe["layers"]}
        if len(recipe["layers"]) < 2:
            raise ValueError(f"{recipe['id']} needs a layered recipe")
        if recipe["theme"] in {"coin", "coin-pile", "key", "sword-hit", "potion-shatter", "shield-block-clang", "shield-equip"} and "mode" not in kinds:
            raise ValueError(f"{recipe['id']} needs an inharmonic resonator bank")
        if recipe["cat"] == "magic" and "fm" not in kinds:
            raise ValueError(f"{recipe['id']} needs a filtered FM layer")
        if recipe["theme"] == "barrel-break" and "wood" not in kinds:
            raise ValueError("The barrel needs wood cavity resonance and multiple noise bursts")
        if recipe["theme"].startswith("torch-") and "crackle" not in kinds:
            raise ValueError(f"{recipe['id']} needs a filtered micro-pulse layer")


def run(verify):
    verify_dsp()
    if verify:
        manifest = json.loads((DEST / "manifest.json").read_text())
        for recipe, expected in zip(entries(), manifest["items"], strict=True):
            actual = validate(recipe, DEST)
            if actual != expected:
                raise ValueError(f"{recipe['id']}: manifest differs from measured media")
        print(f"Verified {len(manifest['items'])} events across WAV, Vorbis and AAC")
        return
    DEST.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="pixjuice-sfx-", dir=DEST) as temp:
        directory = Path(temp)
        items = []
        for recipe in entries():
            name = recipe["id"]
            x = master(recipe)
            wav = directory / (name + ".wav")
            if recipe.get("loop"):
                preview = directory / "preview.wav"
                fade = smooth(np.linspace(0, 1, FADE))[:, None]
                with_handles = np.concatenate((x[-FADE:] * fade, x, x[:FADE] * fade[::-1]))
                write_wav(wav, with_handles, (FADE, FADE+len(x)-1))
                # Suppress codec ringing across the file boundary; the WAV's
                # internal smpl seam retains the unwindowed periodic signal.
                x[:FADE] *= fade
                x[-FADE:] *= fade[::-1]
                write_wav(preview, x)
            else:
                preview = wav
                write_wav(wav, x)
            encode(preview, wav)
            items.append(validate(recipe, directory))
            print(name, items[-1]["metrics"], flush=True)
        (directory / "preview.wav").unlink(missing_ok=True)
        manifest = {"version": 1, "sampleRate": RATE, "bitDepth": 16, "themes": sum(i["theme"] == i["id"] for i in items),
                    "loudness": "BS.1770 K-weighting; duration-weighted single block for clips under 400 ms",
                    "categories": TARGETS, "items": items}
        (directory / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
        for file in sorted(directory.iterdir(), key=lambda item: item.suffix == ".json"):
            file.replace(DEST / file.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true", help="measure released audio against manifest")
    run(parser.parse_args().verify)
