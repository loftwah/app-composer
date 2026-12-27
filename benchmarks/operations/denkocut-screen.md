# Keep the silent screen recording

[DenkoCut trial #2399](https://github.com/loftwah/app-composer/issues/2399) · 20 December 2026 · **Defer integration**

DenkoCut proposed dropping the only clip because nobody spoke. That is a reasonable suggestion for a spare take. For a screen recording, it can remove the entire demonstration. The proposal waited for a decision. Applying it took the edit from three seconds to zero, export returned a conflict, and undo restored all 72 frames. The second landscape MP4 matched the first byte for byte. Keep automatic acceptance off for screen evidence.

## Reproduce the stop and recovery

The [Apple Silicon 0.1.5 release](https://github.com/denkocut/denkocut/releases/tag/v0.1.5) archive was 97,421,084 bytes, SHA-256 `1e6cdb38f2c4afe6582bc6df84353cf18856545e16ae72f7c1a42dc542f10773`. The extracted app passed strict deep signature verification and Gatekeeper reported a notarised Developer ID. The bundle includes an arm64 command in Contents/MacOS. The trial ran that command in a temporary macOS 26.6.2 sandbox with an empty environment apart from its scratch home, temporary path, binary search path and the two local overrides below. Network access was denied. No installed app, user configuration or Codex registration was needed.

1. Run `denkocut --json doctor` in the clean environment. FFmpeg and ffprobe 9.1 were present. Editing was ready. Transcription was unavailable. The bundle had Whisper and speech detection but no recognition weights. Both CLI and stdio MCP returned `tool_missing` on the same generated video.
2. Point `DENKOCUT_WHISPER_MODEL` at an existing local whisper.cpp Tiny English file. This test used SHA-256 `921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f`. Doctor now reported ready. Both interfaces aborted transcription at `ggml-backend.cpp:345 GGML_ASSERT(buffer)` under isolation. This does not establish failure on an unrestricted desktop.
3. Set `DENKOCUT_WHISPER` to a local executable wrapper that invokes the same bundled whisper-cli with `--no-gpu` followed by the original arguments. Keep the same model and sandbox. CPU transcription completed. Use an absolute command path and a fresh writable directory. The wrapper must preserve the working directory. The script needs ffmpeg and jq.

```sh
sh benchmarks/operations/denkocut-screen.sh "$ISOLATED_DENKOCUT" "$SCRATCH/new-trial"
```

The [replay](denkocut-screen.sh) generates a 640 × 360 test pattern and a 680 Hz tone. It accepts no input footage. It opens a second project on the same bytes via the bundled MCP server. Both folders stay local.

| Observed operation | Wall time, one trial | Result |
| --- | ---: | --- |
| CLI analysis after CPU override | 0.817 s | No speech, one proposed omission |
| CLI landscape export | 0.688 s | 1920 × 1080, 72 frames, 10/10 technical checks |
| CLI vertical export | 0.508 s | 1080 × 1920, 72 frames, 10/10 technical checks |
| MCP initialise, list, import, analyse and vertical export | 1.020 s | 78 tools, three successful calls |
| Direct FFmpeg landscape scale and audio normalisation | 0.303 s | 1920 × 1080, 72 frames, no edit decisions or quality pass |

These are different operations. There is no speed ranking. Decoded vertical audio and video matched between CLI and MCP, SHA-256 `237ba04962d70f05122a70bdaef802262d22e9f6ce4d97f2e0623335334040ed`. Both exports decoded. No paid calls, new models or cloud transcription. One manual apply and one undo tested the change history. No creative quality score.

## Boundary for a later trial

The pinned [agent guide](https://github.com/denkocut/denkocut/blob/ac9262b47450b0af22708006632866cbc62f9b99/AGENTS.md) and [project format](https://github.com/denkocut/denkocut/blob/ac9262b47450b0af22708006632866cbc62f9b99/spec/README.md) explain why recovery worked. The trial wrote format 1 with an append-only proposal, apply and undo record. Pass an explicitly selected export across the app boundary. The working folder can contain source paths, notes and conversations. The [upstream licence split](https://github.com/denkocut/denkocut/tree/ac9262b47450b0af22708006632866cbc62f9b99#license) places the app and engine under AGPL-3.0 and the spec and plugins under Apache-2.0. Review terms before adapting or distributing any of them. No upstream code is included here.

The [transcription engine](https://github.com/denkocut/denkocut/blob/ac9262b47450b0af22708006632866cbc62f9b99/crates/denkocut-engine/src/transcribe.rs) also offers hosted routes. The isolated CLI test establishes nothing about desktop updater or hosted traffic. No desktop, signed-in client, human-approved reference edit or cleared raw presenter pair was tested. Keep the existing edit workflow. Reconsider after an approved matched comparison checks every spoken join, caption, screen cue, vertical crop and ending against the reference. Word error rate, preview parity, operator savings, resource peaks and human preference remain unknown. No article, example footage or external feedback was published.
