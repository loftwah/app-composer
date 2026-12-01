# Editing the Tool Call Race

The [feature](../../../public/articles/tool-call-race/feature.mp4) opens with a fresh Node 26.13.1 parse of the fastest recorded answer. The [portrait cut](../../../public/articles/tool-call-race/portrait.mp4) has its own performance and phone-sized browser captures. Both use the four public receipts in [the pilot](../pilot.json).

## Picture and sound

The public player was captured in isolated Chromium at 1120 × 860 and 430 × 850 on 1 December 2026. The edit includes actual player states selected with the range control and frames captured during normal 8× replay. OpenCode call and page timings come from the receipts. The two parallel requests reached the serial MCP reader in order. The wrong-tool beat follows its recorded error and the subsequent successful execute calls. Only the displayed filename and JSON source excerpts are reframed on the portrait cut. [Public player](https://composer.loftwah.com/benchmarks/tool-call-race)

The Node replay reads the full saved answer. It shows the first line and the resulting JavaScript exception. Source excerpts elsewhere originate in the inputs and outputs of the measured calls. Three of the four answers passed a direct parse; all four supplied the correct role fields.

Both voiceovers used the owner-authorised Loftwah voice, Eleven v4, normal speech speed 1.06, stability 0.5 and similarity boost 0.8. The timed speech API supplied character alignment for the exact two scripts, 2,096 submitted characters combined. There is one narration track per cut and no music. Word timings and edit decisions are in the two timeline JSON files. The published VTT files retain complete sentence text in shorter phrase groups; each video also burns in highlighted words.

The final feature runs 95.400 seconds at 1280 × 720 and the portrait cut runs 40.800 seconds at 720 × 1280. Both contain H.264 and mono AAC at 48 kHz. The encoded feature measured −17.15 LUFS integrated, −1.26 dBTP. The portrait measured −16.66 LUFS, −1.29 dBTP. Screens from every edit beat were inspected in both formats. An offline Whisper large-v3-turbo pass over both entire exports recovered the numbers, comparison and CTA. In the feature, it transcribed two spoken instances of “parse” as “pass”. The screen and captions retain the precise term. Human listening and owner acceptance are unverified.

## Rebuild without generating speech

Use Node, Playwright Core with installed Chrome, Python with Pillow, and FFmpeg with libx264. The original render used macOS Arial, Arial Black and Menlo. Set `FILM_PLAYWRIGHT` to the installed Playwright Core package directory. From the repository root:

```sh
mkdir -p output/tool-call-film/reedit
node benchmarks/code-mode/film/proof.mjs output/tool-call-film/proof.json
node benchmarks/code-mode/film/capture.mjs output/tool-call-film/viewer https://composer.loftwah.com/benchmarks/tool-call-race
for cut in feature portrait; do
  ffmpeg -n -loglevel error -i "public/articles/tool-call-race/$cut.mp4" -map 0:a:0 -c copy "output/tool-call-film/$cut-published.m4a"
  python3 benchmarks/code-mode/film/render.py "$cut" --media output/tool-call-film/reedit
done
```

The original provider MP3 and character alignment take precedence when present in the local edit folder. A fresh checkout reuses the published dialogue and committed word clock. Capturing a later public UI, or mixing an already encoded soundtrack, can change the output bytes. The original word clock and source scene anchors remain available for future edits.
