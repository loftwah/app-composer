# Broadcast Kit audition

The brief is the [Build Desk delivery prompt](https://github.com/loftwah/app-composer/issues/2271#issuecomment-7504373100). This seed contains file-level acquisition receipts and editable render recipes. The new assets are candidates for the independent Academy and livestream auditions. Dean's selections and Clef's judgements belong to their own review records.

With Python 3, NumPy, SciPy, Pillow and FFmpeg (libvpx-vp9 and libopus) installed, run these commands in this directory.

```bash
python fetch-sources.py ./sources
python render-carts.py ./sources ./out/carts
python render-stinger.py ./sources ./out/stinger
```

Play `out/carts/Hear-The-Cuts.wav`. Each source is followed by its new edit. Womp womp starts at 1.280 s, Back cue at 3.960 s, Talkback out at 5.871 s and Lock to frame at 7.139 s. The two extra Kenney tones are audition controls. The four edits are mono 48 kHz, 24-bit PCM. The candidate OBS stinger is 1920×1080 at 30 fps. Set its cut point to 400 ms. Pick the sound or silent WebM. Consult the inspection receipt in the downloadable kit for actual alpha and audio measurements.

For the offline desk, install the source kit once and use the four audition edits as replacements for Womp, Scratch stop, Radio squelch and Relay click. The downloadable edition has those already loaded. For production, give the bank proper independent asset IDs and labels in the existing catalogue. The original, current default, new edit and dry control must remain selectable for someone doing a blind comparison.

All six acquired recordings carry pinned source, file hash and per-asset CC0 evidence in `sources.json`. The preset contains no ElevenLabs SFX. Use appropriately licensed combined programme excerpts for provider auditions. No external API key is needed to rebuild these local candidates. The recipe and files do not contain a remote Clef result.
