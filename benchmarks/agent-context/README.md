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

## Check which project supplied a skill

Use this when a handoff names a skill that the current agent cannot find. Run from the trusted repository root with the client you already use. Each command reads the local client inventory. It makes no model request and installs nothing.

```sh
node benchmarks/agent-context/discovery.mjs codex
node benchmarks/agent-context/discovery.mjs opencode
node benchmarks/agent-context/discovery.mjs opencode /Applications/OpenCode.app/Contents/Resources/opencode-cli
```

A test on 1 January 2027 found that OpenCode returned the home catalogue even when the command supplied a directory parameter. The checker selects the checkout with the directory header, checks the returned directory and retries a cold list up to three times. OpenCode 2.3.2 and the bundled 2.6.1 CLI both returned the three tracked skill bodies. Codex 0.174.0 reported the three enabled repository paths. The digest identifies the local source. Codex does not return the body in this check.

If the source differs, check for a second copy and compare the tracked file with the reviewed revision before changing anything. If discovery stays unavailable, open the reviewed file directly and record that fallback. The desktop command menu and a bundled CLI are separate observations. Discovery cannot tell you whether a model followed the instructions. Use the [delivery comparison](results.md) and [campaign replay](december-results.md) for measured behaviour.

Run `node --test benchmarks/agent-context/discovery.test.mjs` for the project, precedence, stale content and retry cases.
