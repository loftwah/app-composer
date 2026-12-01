# Tinnitus Lab audio bench

An offline-capable local engineering bench for comparing short neutral sound textures. The app produces a real finite Web Audio signal. The browser uses a silent output by default. No listening study, clinical outcome, threshold test or acoustic level is established by this bench.

## Run

From the App Composer checkout, using the repository's Node version:

```sh
node labs/tinnitus-audio/serve.mjs
```

Open [127.0.0.1:4378](http://127.0.0.1:4378/) in a browser that supports verifying Web Audio output routes, such as Chrome. The server binds to IPv4 loopback and serves five fixed files. The bench makes no remote requests and has no accounts, storage, microphone or analytics. Downloading the note is a separate action. Quit the server with Ctrl+C when finished.

## Exercise the bench

1. Leave **Silent verification output** selected. Select two textures and use **Play A**, **Play B**, and **Stop** to replay the real audio graph without sound coming from speakers.
2. For an acoustic bench measurement, use a separate measured hardware setup. Select a named output that the browser exposes, then confirm the bench. The app checks that the AudioContext actually uses that route before connecting a source. Physical playback stays disabled if only a system default is available or matching the chosen route fails. The app does not ask for microphone access to obtain more device labels.
3. Each manually triggered sample consists of four seconds of seeded noise, with gently tapered ends, a fixed digital peak ceiling and no loop. Stop, Escape, hidden tab, window blur, page exit and reported output changes disconnect playback. Some operating-system changes are invisible to the browser. Treat the peak ceiling as a software measurement.
4. Choose A, B, Neither, Unsure or Skip, then download a local comparison note if useful. Its label makes the outcome a subjective sound preference.

## Evidence and remaining scope

- Run `node --test tests/tinnitus-audio.test.mjs` for digital gain, duration, route verification, stopping during setup, host restrictions and preference exports.
- [Web Audio routing](https://developer.chrome.com/blog/audiocontext-setsinkid) describes supported output selection and the silent sink. [Web Audio gain](https://www.w3.org/TR/webaudio/#GainNode) operates on digital samples. Digital level does not determine acoustic sound pressure at the ear.
- A participant-facing pilot needs measured acoustic output on the exact support matrix, documented safety and interruption checks, and intended-purpose review tracked in [#1528](https://github.com/loftwah/app-composer/issues/1528) and [#1530](https://github.com/loftwah/app-composer/issues/1530). Do not use the bench to generate clinical thresholds or prescribe sound.
- [WHO hearWHO](https://www.who.int/news-room/questions-and-answers/item/deafness-and-hearing-loss-hearing-checks-and-the-hearwho-app) offers a speech-in-noise screen. [Apple’s supported Hearing Test](https://support.apple.com/en-au/120991) uses a specific device, earbud fit and room noise checks. The public project points people to these validated pathways. This checkout does not import personal test records.
- [NICE tinnitus assessment guidance](https://www.nice.org.uk/guidance/ng155/chapter/Recommendations) advises against routine pitch/loudness matching. A future sound-character study can ask whether a match helps someone explain what they experience. It needs a reviewed protocol and a measured listening setup before audible trials.

## Render fixtures and inspect them with a local agent

The renderer creates a new output folder with three WAVs, six FFmpeg graphs and a JSON receipt. It never plays audio or reads a microphone. The waveform is sample amplitude over time. The spectrogram is frequency content over time. An audiogram instead plots measured hearing thresholds from a validated test.

```sh
node labs/tinnitus-audio/render.mjs output/tinnitus-audio-fixtures
```

[Give this prompt to a local agent](agent-handoff.md) to reproduce the checks and review the files.
