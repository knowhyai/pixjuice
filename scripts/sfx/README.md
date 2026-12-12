# PixelArtVFX DSP sound library

`recipes.json` contains 108 theme recipes, their seeds, and three alternate takes for each of four frequently repeated cues. The layers are oscillators, FM, filtered noise, modal resonators and pulse trains. All sources are generated locally. Each delivered sound is CC0 1.0.

## Rebuild and verify

With Python 3.13, FFmpeg/ffprobe and a Vorbis encoder installed:

```sh
python3 -m venv /tmp/pixelartvfx-sfx-env
. /tmp/pixelartvfx-sfx-env/bin/activate
python -m pip install numpy==2.5.5 scipy==1.18.1
python scripts/generate-sfx-library.py
npm run check:sfx-library
npm run build
```

The generator uses FFmpeg for AAC and decoded validation. For Vorbis q5 it uses Xiph `oggenc` when installed, or FFmpeg built with `libvorbis`. The released files were generated with FFmpeg 9.1 and vorbis-tools 1.4.3. Matching the dependency and codec versions keeps byte comparisons reproducible. The library is staged in a temporary directory until every clip passes, then the generator replaces the released files and writes the manifest last.

Vite serves a single copy of the WAV, OGG and M4A files in `public/sfx-library/`. The build makes fifteen ZIPs from those files. Each ZIP includes the original CC0 legal text and import instructions with loop sample positions.

## Measurements

- Each released format is decoded and checked for channel count, rate, duration, true peak, DC, onset and loudness. The onset threshold is −60 dBFS. True peak uses 4× interpolation.
- Loudness uses the BS.1770 K filter and 400 ms gating for clips at least that long. Short clips use their full duration as a single K-weighted measurement block. The page shows the category target. Per-format measurements are in `manifest.json`.
- All twelve loop WAVs carry an inclusive RIFF `smpl` range at a quiet zero crossing, with 3 ms fades outside the loop range. The OGG and M4A carry the loop body and a short boundary taper for codec ringing. Decoded start-to-end discontinuity is measured independently in each format.
- The manifest stores 40 normalized peak bins per clip and checksums of the measured files. The web catalog renders those bins before loading audio.
