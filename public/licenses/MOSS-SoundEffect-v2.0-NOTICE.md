# Realistic Dark-Fantasy SFX (Batch 01) — Apache-2.0 Attribution & Provenance Notice

This notice accompanies the 30 Realistic Dark-Fantasy Foley sound effects published by PixelArtVFX under the Apache License, Version 2.0 (`Apache-2.0`).

## Scope & Strict Partitioning

- **Covered by this notice (30 clips, Apache-2.0):** Realistic Dark-Fantasy Foley Batch 01 (`public/sfx-library/realistic/`, `/free-assets/sounds/realistic/`, and `pixelartvfx-realistic-sfx-batch1-apache2.zip`).
- **Not covered by this notice (120 clips, CC0 1.0):** PixelArtVFX's 120 pure-code deterministic DSP sound effects (`public/sfx-library/manifest.json` and the 14 CC0 category packs + `all-sfx.zip`) contain zero AI-generated audio and remain strictly dedicated to the public domain under CC0 1.0 Universal.

## Upstream Model, Inference Code & Ecosystem Attribution (Apache-2.0 §4)

1. **OpenMOSS-Team / MOSS-SoundEffect-v2.0** (Apache-2.0)
   - Model repository: https://huggingface.co/OpenMOSS-Team/MOSS-SoundEffect-v2.0
   - Weight revision: `517659da401f2702565ddafda9379efc7ccfc6ab`
   - License: Apache License, Version 2.0 (model card declaration)

2. **OpenMOSS / MOSS-TTS** (Apache-2.0)
   - Inference repository: https://github.com/OpenMOSS/MOSS-TTS
   - Commit: `6d24d68d3cb785c9ce8b627e18e1ae83c162c7f0`
   - License text: https://github.com/OpenMOSS/MOSS-TTS/blob/6d24d68d3cb785c9ce8b627e18e1ae83c162c7f0/LICENSE

3. **Qwen3 Upstream Architecture Ecosystem** (Apache-2.0)
   - Upstream project: https://huggingface.co/Qwen
   - License: Apache License, Version 2.0

## Summary of Mastering & Format Modifications

The 30 raw model outputs were generated offline and modified by PixelArtVFX as follows:
- Frame-energy silence trimming with onset/decay padding and 7 ms onset / 70 ms tail fades on isolated Foley hits.
- 75 ms circular overlap crossfades and seam-stability checks on the 5 seamless ambient loops (`dungeon-torch-fire`, `rain-stone-courtyard`, `cave-wind-howl`, `tavern-hearth-ambience`, `swamp-bubbles-night`).
- 4x oversampled true-peak and RMS limiting to 48 kHz / 16-bit mono PCM WAV (true peak <= -1.0 dBTP, zero clipped samples).
- Additional browser preview transcoding to OGG Vorbis and M4A AAC.

## Commercial Use & Redistribution

You may use, modify, and ship these 30 sound effects in commercial and non-commercial games free of charge with no revenue cap or registration. When redistributing the audio files or derivative packs, retain `LICENSE_APACHE_2.0.txt` and `NOTICE_APACHE_2.0.txt` in accordance with Section 4 of the Apache License, Version 2.0.
