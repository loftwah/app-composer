# Can a tool return just the fields an agent needs?

## Protocol fixed before the four runs

OpenCode Go Beam Free on the same account, CLI binary and frozen seven-file catalogue used for [the two-pack pilot](README.md). Each fresh archived session gets 120 seconds and seven same-origin GETs. The fixed order is direct, native, native, direct. Each mode receives the identical [prompt and hand-transcribed expected answers](six-packs.mjs). The model discovers the six document IDs from the manifest and extracts two Output labels per pack. The direct surface exposes the public page reader. The native surface exposes it through Code Mode and allows execute. Both have the same underlying read-only authority. No separate paid provider calls or retries of sessions.

Report whether each final answer parses as bare JSON and matches the twelve labels, six IDs, sort order and exact keys. Check for a manifest read first and all six distinct packs with the frozen SHA-256 values. With seven requests allowed, this requires one successful read per file. Inspect unexpected outer calls and errors. Report every run, including failures. The processing measurements are CLI elapsed time, model steps and summed uncached input tokens. Separately report cached reads, HTTP body bytes and the sum of UTF-8 byte lengths of outer tool results only when the CLI emits their string values. This last measure covers emitted result text. Provider messages, billing and exact context packing are unobserved.

Compare the two native observations with the two direct observations on this workload, using the original pilot's descriptive thresholds of 20% lower median uncached input or 25% lower median elapsed time. Compare correctness alongside performance. The earlier task selected two documents and its prompt did not ask for intermediate filtering. Cross-pilot differences cannot isolate the effect of filtering alone.

Run with the exact reviewed OpenCode 2.3.2 binary on the previously qualified account:

```sh
node benchmarks/code-mode/run.mjs output/six-pack-replay.json six-packs
```
