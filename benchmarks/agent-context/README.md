# Agent instruction ablation

[The registered protocol](protocol.json) fixes two tasks, three context conditions,
three replicates per condition and the two-point median rule. Composer exercises
an actual gap in its delivery announcement validator. Paperwork replays
[the original PDF download change](https://github.com/loftwah/app-composer-paperwork/pull/71)
from its parent revision.

## Run locally

Use the pinned Codex CLI and signed-in subscription. Create an owned scratch
directory under the local cache, outside the system temporary directory. Keep
the isolated Codex home under a separate owned temporary root and link its
auth file through the existing sign-in. The workers' shell profile denies that
root. Keep the output directory outside all trial checkouts. Supply the absolute
Node executable to the trial runner. Paperwork needs its installed dependencies
and the local Playwright Chromium binary.

Run `run.py prepare` and then `run.py launch` with identical arguments.
`score.py watch-probes` can run while trials finish. Then run
`score.py judge` and `score.py summary`. Each script accepts `--help`.
The judge sees anonymised code changes and excerpts from built artifacts.
Read the transcript audit and compare the non-treatment tree digests before
applying the scorecard. Keep private repository inventories and raw transcripts
in ignored output. Remove the owned scratch directories after preserving the
report and bounded evidence.

## Inventory

`inventory.py` uses default-branch Git object sizes. It writes a path and size
index and a line-addressable classification queue. The classifications are
conservative triage. Protected files include historical evidence, licensed
content, user documentation and runtime/test inputs. For an active rule, verify
the executable assertion or owning decision before deleting prose. The repository
list follows the mini-app catalogue, composition and portfolio, including named
predecessors.
