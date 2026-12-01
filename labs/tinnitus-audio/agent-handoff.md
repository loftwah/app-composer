# Run the Tinnitus Lab audio bench with a local agent

Use an agent already authorised to work on this checkout. Keep activity on the local machine.

> Reproduce the Tinnitus Lab bench on this App Composer checkout. Run the focused `node --test tests/tinnitus-audio.test.mjs tests/tinnitus-lab.test.mjs` checks. Use existing Node, FFmpeg and ffprobe. Run `node labs/tinnitus-audio/render.mjs output/tinnitus-audio-fixtures` with a fresh destination if that directory already exists. Open the waveform and spectrogram PNGs and read `receipt.json`. Report the actual waveform duration, channel count, sample rate and digital peak, and link to the six PNGs. If a browser is available, start `node labs/tinnitus-audio/serve.mjs` on loopback and verify Play and Stop with **Silent verification output** selected. Stop the server afterwards.
>
> Use synthetic signals only. Keep speakers muted and avoid opening a physical output. Don’t use microphone input, upload or inspect personal health records, inferred diagnoses, or clinical scores. Record supported devices and actual acoustic measurements only if an approved measurement bench and its operator have supplied them. Report a missing safety check as missing.

This handoff can establish digital signal behaviour and button behaviour. An acoustic or clinical study needs its own approved equipment, protocol and interpretation.
