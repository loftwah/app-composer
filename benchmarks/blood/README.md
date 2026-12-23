# Can Spin run a Blood WebAssembly module?

**Historical Wasm check.** On 20 December 2026 the [upstream repository](https://github.com/anomalyco/blood/tree/5a34411bb54248d821159028fedd37de91f726ec) offered five native utilities. Its complete tree contained four files and no compiler source. There were no GitHub releases or tags. The [language site](https://blood-lang.org/) described Wasm support but still listed the compiler and reference as forthcoming. The MIT repository licence doesn't establish the packaging terms of a future compiler.

This is the blocked result requested by [BLOOD-04](https://github.com/loftwah/app-composer/issues/2396) for [#2391](https://github.com/loftwah/app-composer/issues/2391). The missing dependency is a released compiler that can emit a standalone Wasm module with a documented export ABI. There was no Blood module to inspect for imports, memory or startup. No custom binary, native container or production Worker was deployed.

## Reproduce the boundary

Run from the repository root with Node 26.14.0 and the locked dependencies. Set `WORKERD` to the executable if your package store uses another layout. These two commands work offline.

```sh
node benchmarks/blood/run.mjs
node benchmarks/blood/bench.mjs
```

To recheck the public repository, run `node benchmarks/blood/availability.mjs` with GitHub CLI. It reads only upstream metadata. Exit 2 means the upstream head, tags or releases need another look. A failed request is an error. [Recorded inventory](upstream.json) · [Terminal replay](replay.cast) · [Raw timings](baseline.json)

```text
generated choice indexes → TypeScript tally → Node and local workerd
                            ↑
                  production Spin rules

handwritten Wasm add → precompiled module → local workerd → 42
Blood source → missing public compiler → no deployable module
```

[Workers accepts precompiled WebAssembly](https://developers.cloudflare.com/workers/runtime-apis/webassembly/). A separate 41-byte control with two i32 inputs, one i32 result, zero imports and no linear memory loaded in workerd 1.20261208.1. It returned 42 for 12 + 30. This isolates module loading from compiler availability. It measures no Blood code.

## Replay a tie-break

The [TypeScript reference](replay.ts) for [BLOOD-02](https://github.com/loftwah/app-composer/issues/2392) takes an experimental `spin-tally/1` recording. Each draw is the zero-based index of the chosen entry in the original list. The input is a completed series. An open tally ends after its last recorded draw. It reports a tie as -1.

For A, B, C and D, the first three draws 1, 2, 3 leave B, C and D tied. A fourth draw of 3 gives D the win and totals of 0, 1, 1, 2. Changing that draw to 0 fails because A cannot win the tie-break. This uses the existing [Spin protocol](../../src/lib/spin-protocol.mjs) for configuration and scoring. A tally cannot authenticate a receipt. Production randomness, verification and winner selection remain unchanged.

Node and local workerd each passed 18 [cases](golden.mjs), including two-choice early wins, duplicate labels, invalid or missing draws and a 10,000-round open tally. On macOS arm64, five cold Node invocations took 51.3–59.9 ms including startup. Five in-process batches of 10,000 series took 12.1–22.5 ms each including JSON parsing and serialisation. Peak parent RSS was 178,784 KiB across the whole run. CPU and byte counts are in the raw timings. These are local baseline observations only.

The native compiler is now available. Retest Wasm separately. Check the tiny export and inventory all imports, ABI and memory before trying the same 18 cases. Keep platform bindings in TypeScript. Consider adoption only after deployed parity and a repeatable reduction in total CPU including serialisation at useful batch sizes. No crossover or cost saving has been established.

## Score recordings from a shell

Run this from the repository root with Node 26.14.0. The reference runs directly with no build step.

```sh
echo '{"version":"spin-tally/1","choices":["A","B","C","D"],"bestOf":3,"draws":[1,2,3,3]}' | node benchmarks/blood/cli.mjs
node --test benchmarks/blood/cli.test.mjs
```

Send one JSON record per line. The tool returns one result per line, in order. A malformed or blank line returns `{"error":"json"}`. A line over 1 MiB returns `{"error":"size"}`. Either error or an invalid recording sets exit status 1 after processing the rest of the batch. Preserve row order when joining the output back to the original choices.

## Native replay on Apple silicon

**Keep TypeScript for Spin.** Blood won the speed test but accepted a recording that Spin rejects. The two labels in the [counterexample](native-results.json) both read “Café”. One uses a single é and the other uses e followed by a combining accent. Spin normalises them before comparing names. The native CLI treats them as distinct and names a winner. Use the reference for any real recording. This is the decision for [#2392](https://github.com/loftwah/app-composer/issues/2392). The earlier Wasm availability result above predates the compiler release.

To repeat the comparison on macOS arm64, unpack the [MIT-licensed Blood 0.0.19 release](https://github.com/anomalyco/blood/releases/tag/v0.0.19) in a spare directory. Verify the macOS archive against SHA256SUMS.txt before running it. The tested archive has SHA-256 `7cbb55dae59d7224e2d1fb1c6a204a4d360105c258f7a8a0e463637ced922128`. Keep the compiler and its standard library together.

```sh
export BLOOD=/absolute/path/to/blood
node benchmarks/blood/compare.mjs
(cd benchmarks/blood/native && "$BLOOD" build --release -o /tmp/spin-tally)
echo '{"version":"spin-tally/1","choices":["A","B","C","D"],"bestOf":3,"draws":[1,2,3,3]}' | /tmp/spin-tally
```

The [native scorer](native/main.blood) takes only the number of choices, series length and draws. The CLI handles line framing and validation. The comparison checks 525 rows including the golden cases, damaged lines, a 10,000-round tally and the 160-choice boundary. It records the Unicode difference separately. Timings cover only the matching four-choice tie-break.

| Six runs on macOS arm64 | Blood 0.0.19 | Node 26.14.0 |
| --- | ---: | ---: |
| Fresh process, one recording | 3.04–4.53 ms | 46.74–57.94 ms |
| Fresh process, 10,000 recordings | 12.47–16.59 ms | 83.57–94.36 ms |
| Warm process, 10,000 recordings | 8.40–9.38 ms | 19.50–35.11 ms |
| Peak child RSS across fresh runs | 1.59 MiB | 82.88 MiB |

[Raw samples and throughput](native-results.json) include pipe transfer, JSON decoding and output. Fresh runs alternate order and include the macOS time utility. Warm runs reuse a process after one untimed batch per size. The native release build took 337 ms with an installed toolchain and produced a 284,465-byte executable. Node ran the source directly. The next comparison needs Unicode parity before any deployment recommendation. [The service trial](https://github.com/loftwah/app-composer/issues/2393) is independent.
