# Find a failed render

A media agent needs a list of source files and an exact list of failed jobs. The [Apple silicon replay](macos-arm64.json) found 144 files and 886 failures in 32,768 generated records. Only bfd met our local trial criteria of at least 20% less elapsed time without doubling peak memory on matching answers. The hosted replay below confirms the result for bfd.

## Reproduce on Apple silicon

Use Python 3.11 or later, macOS time, awk and du, plus fd 10.5.2, jq and ripgrep. The report records the exact tool versions and executable hashes. Start with an empty output directory and a checkout of [Blood v0.0.22](https://github.com/anomalyco/blood/tree/0d07ddcf89721ce27cff19f8a346029fc0f28937). The release provides the compiler. The five programs build from the full workspace, including the standard library. The compiler and workspace must match.

Run the following from that Blood checkout, using the 0.0.22 compiler on PATH.

```sh
tools=$(mktemp -d)
for entry in bfd bgrep bjq bawk2 bdu
do
  blood build "$entry.main" --release -o "$tools/${entry%2}" || exit 1
done
```

From the Composer checkout in the same shell, run the comparison with an unused output path.

```sh
PATH="$tools:$PATH" python3 benchmarks/blood/media/compare.py > "$tools/result.json"
```

The script checks the arguments, exit codes and answers on generated data before timing. A failed check stops the run. Each timed call starts a new process and includes the local capture wrapper. The first sample follows validation, then seven samples alternate tool order. The OS cache stays warm. No model, hosted agent or network runs in the timed path.

| Task | Blood median | Existing tool median | What changed |
| --- | ---: | ---: | --- |
| Find audio files | bfd 6.222 ms | fd 12.273 ms | Same paths including spaces and Unicode. Peak memory fell. |
| Find a literal string | bgrep 8.374 ms | rg 9.887 ms | Smaller gain. Both exit 1 on no matches. |
| Parse job IDs | bjq 10.832 ms | jq 38.370 ms | More than twice the peak memory. Both exit 5 after a malformed line. |
| Select fixed fields | bawk 7.068 ms | awk 38.961 ms | More than twice the peak memory. Field order matters. |
| Count allocated KiB | bdu 5.859 ms | du 5.913 ms | Near tie. The tools disagree on apparent size. |

Both JSON parsers emitted the first valid ID before signalling a parse error. Discard partial output when the process fails. A literal search or fixed-field filter can skip a damaged line and still succeed.

Put three bytes in a file one folder below an empty root. For that tree, bdu -ask reported 1 KiB and macOS du -Ask reported 2 KiB. The first counted file bytes. The second included directory entries and rounded each inode separately. The lowercase -a option also means different things in these tools. Use the same allocation question when comparing results.

## What survived a hosted restart?

Use **bfd** for an opt-in inventory on either host. **bjq** also qualifies on this Linux image for well-formed jobs. Leave the other tools in place. A faster filter does little for a job that opens a new remote connection each time. [The orchestration trial](../orchestration/README.md) measures that cost for a single request.

| Candidate / current | macOS 26.6.2 arm64 | Oyster Linux x86_64 | After restart and mode repair |
| --- | ---: | ---: | ---: |
| bfd / fd | 5.973 / 12.315 | 1.695 / 3.878 | 1.533 / 3.481 |
| bgrep / rg | 7.774 / 8.951 | 3.160 / 2.991 | 2.956 / 2.498 |
| bjq / jq | 8.736 / 35.483 | 4.776 / 30.432 | 4.484 / 29.084 |
| bawk / awk | 7.652 / 37.183 | 3.327 / 7.559 | 2.993 / 7.022 |
| bdu / du | 6.418 / 5.325 | 2.094 / 1.340 | 1.795 / 1.301 |

Values are warm median wall milliseconds. On Linux bfd peaked at 4,472,832 bytes against 5,918,720 for fd. bjq peaked at 6,647,808 against 3,592,192 for jq. On the Mac bjq crossed the memory limit by 229,376 bytes. See [Mac](darwin.json), [Computer](oyster.json) and [restored Computer](restored.json) for executable identities, first samples, ranges, exits and RSS. Check the five pairs and the controls from this folder.

```sh
python3 decision.py darwin.json oyster.json restored.json
python3 controls.py darwin.json oyster.json restored.json
```

```text
Mac agent → Spore 0.38.7 → authorised Team Computer on Cloudflare
                                 └─ Python → GNU time → one CLI per process
```

The two complete SSH tool calls took 10.637 and 10.585 seconds, including validation, repeated processes and result transfer. Neither used a model. Stopping took 4.804 seconds and starting took 62.98 seconds separately. A previous connection failed at WebSocket upgrade. Some connections reported starting multiple times. The Computer is asleep again.

### Repeat on Debian 13

Use an authorised Computer and a private working directory. Check the release archive for the Linux x86_64 compiler against SHA-256 `f2189452575967f00d754e8a9c67dc6a915f9d8e8110b65514dcf52547e20b7b`. The MIT source at the revision above came from GitHub codeload via the Mac after the hosted request returned 403. Its tar.gz digest was `ae8ab875f2de500625e6b6044fa964595e9bb3ab5b0b86fa485bccc4cb3d4e81`. Keep the compiler beside its standard library. Use clang and lld 19 for the build above. The five builds and local Debian toolchain preparation took 230 seconds. Keep the resulting tools under bin in the working directory for a restart.

Use Python 3, GNU time, fd-find 10.2.0 (link fdfind as fd), ripgrep 14.1.1, jq 1.7, mawk 1.3.4 20250131 and GNU du 9.7. We extracted signed-repository Debian packages locally using dpkg-deb. With those tools on PATH, run the same comparison. For a remote call with the tools already installed, use the signed-in CLI.

```sh
time fungi computer ssh "$COMPUTER" -- 'python3 -' <compare.py >run.json
python3 decision.py run.json
```

The first GNU apparent-size check expected 583 KiB after including directories. GNU du 9.7 returned 580 KiB, consistent with the 593,375 regular-file bytes. Both Linux tools returned 1 KiB on the tiny tree. Only compare allocated blocks for timing.

On restart the first run stopped at “Install GNU time for Linux.” The restored binaries were present with mode 0644. For this exact build, check **linux.sha256** from the working directory before restoring user execute permission to the listed files. Extract GNU time again from the original trusted package. For another build, retain your own pre-stop checksums outside the Computer. A mismatch requires a clean rebuild. All 28 answers passed again after repair. Retain the existing commands as a fallback whenever that check fails.
