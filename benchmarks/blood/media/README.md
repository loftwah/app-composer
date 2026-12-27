# Find a failed render

A media agent needs a list of source files and an exact list of failed jobs. The [Apple silicon replay](macos-arm64.json) found 144 files and 886 failures in 32,768 generated records. Only bfd met our local trial criteria of at least 20% less elapsed time without doubling peak memory on matching answers. Keep the current defaults until a deployed Oyster Computer can repeat the comparison.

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

[Experiment #2394](https://github.com/loftwah/app-composer/issues/2394) still needs the deployed architecture, installation, restart and end-to-end Fungi timings.
