# Spin replay in Blood and TypeScript

[The native retest](#native-replay-on-apple-silicon) fixes the duplicate café bug in Blood and compares eight configurations of three local programs. The [Lumen follow-up](#lumen-and-the-invisible-character) runs the same JavaScript bundle in three engines. The WebAssembly notes describe an earlier experiment.

## Earlier Wasm availability check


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

**The corrected Blood CLI now rejects the duplicate Café and accepts Cafe alongside Café.** The [original result](native-results.json) captured a missing normalisation step in our code. That result applies to [the original implementation](https://github.com/loftwah/app-composer/tree/e999289d5c09733d154f06a71dc6919fded48a35/benchmarks/blood). No production code or selection rule changed.

To repeat the comparison on macOS arm64, unpack the [MIT-licensed Blood 0.0.19 release](https://github.com/anomalyco/blood/releases/tag/v0.0.19) in a spare directory. Verify the macOS archive against SHA256SUMS.txt before running it. The tested archive has SHA-256 `7cbb55dae59d7224e2d1fb1c6a204a4d360105c258f7a8a0e463637ced922128`. Keep the compiler and its standard library together.

```sh
export BLOOD=/absolute/path/to/blood
node benchmarks/blood/compare.mjs
(cd benchmarks/blood/native && "$BLOOD" build --release -o /tmp/spin-tally)
echo '{"version":"spin-tally/1","choices":["A","B","C","D"],"bestOf":3,"draws":[1,2,3,3]}' | /tmp/spin-tally
```

### What runs where

The standalone [Blood CLI](native/main.blood) handles input, JSON, [Unicode comparison keys](native/unicode.blood), scoring and output. Building it requires the Blood toolchain alone. The [data tables](native/table.blood) ship with the source under the [Unicode licence](native/UNICODE-LICENSE.txt). Node runs the comparison harness and the two other programs. The [reference](replay.ts) calls Spin's own functions. The [running tally](running.ts) mirrors the native algorithm, with a fast path for ASCII lists and the product validator for international lists.

All three matched on 9,445 validation rows and 13,113 workload rows in each run. That includes repeated rows. [The generator](workloads.mjs) enumerates every sequence through six draws for two and three choices at four series settings. It also creates truncated and overlong games. The harness adds 14 raw lines including a UTF-8 byte order mark and repeated JSON keys. The first reader rejected the marker and took the first occurrence of a repeated key. The current reader strips one leading marker and takes the last value like the reference. The harness checks exact bytes and process exit status before timing. It checks every timed response too.

### Run the checks

From the repository root, with BLOOD set to an absolute path and Node 26.14.0 on PATH, run the following. The download is only needed for the additional conformance test.

```sh
(cd benchmarks/blood/native && "$BLOOD" test --release)
node --test benchmarks/blood/cli.test.mjs
node benchmarks/blood/summarize.mjs benchmarks/blood/retest-{1,2}.json
ucd=$(mktemp -d)
curl -fsSL https://www.unicode.org/Public/17.0.0/ucd/NormalizationTest.txt -o "$ucd/NormalizationTest.txt"
node benchmarks/blood/verify-unicode.mjs "$ucd/NormalizationTest.txt"
```

The verifier checks the file digest and tests all five NFC expectations for 20,034 rows against the actual Blood normaliser. It also compares every single Unicode scalar with Node's Unicode 17 NFC result. All 100,170 column checks and 1,112,064 single scalars passed. This checks NFC. Case conversion, whitespace, control characters and the UTF-16 length limit have separate example coverage.

To regenerate the tables, download UnicodeData.txt, DerivedCoreProperties.txt, DerivedNormalizationProps.txt and SpecialCasing.txt from [Unicode 17](https://www.unicode.org/Public/17.0.0/ucd/) into the same directory. Run `(cd benchmarks/blood/native && node ../generate-unicode.mjs "$ucd")`. The generator checks the four hashes. A rebuild reproduced the committed table byte for byte.

### Results

[Run one](retest-1.json) and [run two](retest-2.json) each contain 432 end-to-end measurements on an Apple M4 Pro with macOS 26.6.2. Each cell below gives the two medians in milliseconds, 12 samples per median. Fresh runs include process start, the macOS time utility and exit. Each warm process received three untimed passes over all six workloads. We rotated job and program order. Pipe transfer, parsing, validation, scoring and output are included.

| Workload | Spin reference | Running TypeScript | Blood |
| --- | ---: | ---: | ---: |
| Fresh, one game | 58.89 / 54.40 | 57.56 / 54.49 | 4.69 / 4.43 |
| Warm, 10,000 identical tie-breaks | 26.51 / 25.28 | 19.81 / 20.01 | 7.83 / 9.62 |
| Warm, 2,000 varied games | 10.73 / 9.83 | 7.03 / 7.08 | 4.12 / 4.25 |
| Warm, 1,000 international lists | 12.67 / 12.34 | 12.00 / 11.98 | 6.87 / 6.89 |
| Warm, 100 games with 160 choices | 6.60 / 6.38 | 3.67 / 3.27 | 2.26 / 2.29 |
| Warm, 12 games with 10,000 draws each | 2.10 / 2.02 | 1.52 / 1.45 | 2.36 / 2.27 |

The native executable was 515,809 bytes. Blood had the shortest fresh-process times in every workload. With processes running, the long open tallies favoured TypeScript. These local results do not measure network or container latency. The [service experiment](https://github.com/loftwah/app-composer/issues/2393) is separate.

### Extended comparison with Bun and optimised Blood builds

With the same Node and Blood versions, Bun 1.4.3 and Apple LLVM 21.0.0 installed, run these from the repository root. Set BUN to the executable to avoid timing a version manager. The harness launches Node directly too. On the test machine pnpm 12.25.1 resolved the same Node binary.

```sh
export BUN=$(bun -p 'process.execPath')
node benchmarks/blood/compare.mjs --extended > my-run.json
node benchmarks/blood/summarize.mjs benchmarks/blood/matrix-{1,2}.json my-run.json
```

[First run](matrix-1.json) and [repeat](matrix-2.json) each have 16 samples per cell and 1,536 measurements. Each program ran twice in each position for each workload and mode. The first three columns are the programs above. The other five are as follows.

| Column | Build |
| --- | --- |
| bundled | Bun bundles the running TypeScript checker as JavaScript for Node |
| bun | Bun runs the same TypeScript directly |
| compiled | Bun packages it as a standalone executable |
| full | Blood release with optimisation level 3 and full link-time optimisation |
| trained | Same options with a profile from the varied, international, wide and long sets generated with seed 20904. The timed seed is 20903. |

The harness builds an instrumented binary, checks its training output and merges its profile with `xcrun llvm-profdata`. Blood reported 335 live functions without profiles and zero stale functions. The JSON records that warning and individual build times. Training and profile merging are outside the timed samples.

Blood started fastest on every batch in both runs. With processes running, the trained build checked 2,000 varied games in 2.89 and 2.99 ms. Bun led on the international lists. Node with the running score led on long tallies. Compare the same workload and mode across columns. These observations include JSON and pipes and cannot isolate scoring speed.

### Lumen and the invisible character

The [Lumen nightly](https://github.com/lucid-softworks/lumen/tree/e4fa24acc5284c610658a2dbc3b92dd321766e24) matched all 13,113 workload rows. On validation row 9,433 it treated `a\u0085` and `a` as duplicates. The [trim probe](lumen-trim.mjs) checks trim, trimStart and trimEnd across all 65,536 BMP code units. The stock macOS arm64 lumen-cli disagreed only on U+0085. The [local patch](lumen-trim.patch) excludes it from the Rust helper for JavaScript whitespace. It applies to a separate checkout of Lumen.

Use the original macOS arm64 setup above, Rust 1.99.1 and an empty temporary directory. Run from the App Composer root. The checkout is pinned because nightly downloads change.

```sh
lab=$(mktemp -d)
git -C "$lab" init -q
git -C "$lab" fetch --depth=1 https://github.com/lucid-softworks/lumen.git e4fa24acc5284c610658a2dbc3b92dd321766e24
git -C "$lab" checkout -q --detach FETCH_HEAD
git -C "$lab" apply "$PWD/benchmarks/blood/lumen-trim.patch"
(cd "$lab" && cargo build --locked --release -p lumen-cli)
export LUMEN="$lab/target/release/lumen-cli"
export BUN=$(bun -p 'process.execPath')
for tier in interp bytecode jit; do
  "$LUMEN" --tier="$tier" benchmarks/blood/lumen-trim.mjs
done
node benchmarks/blood/compare.mjs --lumen > my-lumen.json
node benchmarks/blood/summarize.mjs benchmarks/blood/lumen-{1,2}.json my-lumen.json
```

Set `LUMEN_STOCK` to the original unpatched executable to repeat the optional diagnostic before timing. The recorded binary was `lumen-cli-aarch64-apple-darwin` with SHA-256 `f0bbb08c3084d9e2089d1fc3e84dae3c78ae2c1c6770cf6a7273fb3f8ba68a3e`. The JSON records the stock differences separately. A disagreement from any timed program stops the run.

Bun bundles the running checker once. Lumen, Node and Bun all read that file. The reader uses typed array operations because the chunks from Lumen lacked Buffer.copy. Blood runs its own native release build. The [first run](lumen-1.json) and [repeat](lumen-2.json) each contain 12 samples per cell across six programs, six batches and two startup modes. These runs have their own baselines. The [previous comparison](https://github.com/loftwah/app-composer/tree/f826fe9c05d22d093ae2791404ab25e42bedf9c9/benchmarks/blood) used the earlier reader.

## Media inventory and failed jobs

[Run the five local CLI comparisons](media/README.md) on a generated media tree and job log. The report separates process measurements from the pending Oyster trial.
