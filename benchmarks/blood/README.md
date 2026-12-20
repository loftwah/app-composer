# Can Spin run a Blood WebAssembly module?

**Defer Blood for this workload.** On 20 December 2026 the [upstream repository](https://github.com/anomalyco/blood/tree/5a34411bb54248d821159028fedd37de91f726ec) offered five native utilities. Its complete tree contained four files and no compiler source. There were no GitHub releases or tags. The [language site](https://blood-lang.org/) described Wasm support but still listed the compiler and reference as forthcoming. The MIT repository licence doesn't establish the packaging terms of a future compiler.

This is the blocked result requested by [BLOOD-04](https://github.com/loftwah/app-composer/issues/2396) for [#2391](https://github.com/loftwah/app-composer/issues/2391). The missing dependency is a released compiler that can emit a standalone Wasm module with a documented export ABI. There is no Blood module to inspect for imports, memory or startup. No custom binary, native container or production Worker was deployed.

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

Retest once a compiler is published. Check the tiny export and inventory all imports, ABI and memory before trying the same 18 cases. Keep platform bindings in TypeScript. Consider adoption only after deployed parity and a repeatable reduction in total CPU including serialisation at useful batch sizes. No crossover or cost saving has been established.

## Score recordings from a shell

Run this from the repository root with Node 26.14.0. The reference runs directly with no build step.

```sh
echo '{"version":"spin-tally/1","choices":["A","B","C","D"],"bestOf":3,"draws":[1,2,3,3]}' | node benchmarks/blood/cli.mjs
node --test benchmarks/blood/cli.test.mjs
```

Send one JSON record per line. The tool returns one result per line, in order. A malformed or blank line returns `{"error":"json"}`. A line over 1 MiB returns `{"error":"size"}`. Either error or an invalid recording sets exit status 1 after processing the rest of the batch. Preserve row order when joining the output back to the original choices.

For [#2392](https://github.com/loftwah/app-composer/issues/2392), keep this headless reference and defer the native build. The upstream compiler check above failed. Try the native target when a compiler ships and require identical output for every row before trusting its times. The service and queue trial remains separate under [#2393](https://github.com/loftwah/app-composer/issues/2393).
