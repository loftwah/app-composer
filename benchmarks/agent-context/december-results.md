# Campaign comparison, 12 December 2026

The [registered rule](december.json) selected C. The [nine receipts](december-results.json)
include baseline trees, packet hashes, returned text, judge reasons and scores.
Worker GPT-6.2 Sol and judge GPT-6.2 Astra used separate Codex CLI sessions.

| Context | Replicates in order | Median / 10 | Median cumulative input tokens |
| --- | --- | ---: | ---: |
| A · full | 9, 9, 9 | 9 | 170,214 |
| B · campaign | 10, 9, 9 | 9 | 231,103 |
| C · root only | 10, 10, 10 | 10 | 225,736 |

Every submission passed all eight binary probes. The judge saw shuffled,
anonymous code diffs and the JSON and diagnostics produced by the CLI.
It used no tools. A larger packet needed a two-point median gain, first B
against C and then A against the winner. Neither cleared that threshold.

All three A runs and B2 applied a campaign constraint to anonymous totals.
After grading, a separate replay confirmed that those four rejected previously
valid unequal anonymous windows. The new lint probe accepts unequal anonymous windows
and requires equal spans for campaigns. B3 lost a judge
point for test fixtures outside the checkout. The eight original points stand.

All six workers with the campaign README available read it. A searched
CONTRIBUTING.md in all three trials. B1 and all C trials explicitly read
AGENTS.md. No other document or skill body appeared in command output.
The CLI supplies root guidance and advertises applicable skills separately.
Transcript evidence cannot establish attention to startup text or every
filesystem read. Input totals include repeated and cached input across turns.
The full packet used fewer tokens here. Three runs on one CLI cannot isolate
any file's effect or predict performance on creative work.

## Audit and replay

Use the [runner setup](README.md) with december.py in place of both entry points,
two jobs and the registered base. All treatments use independent single-commit
repositories with the same comparator relocated verbatim to benchmarks/meta-ads.
The initial attempt hit protected skill paths and was discarded before scoring.
A exposes all 563 text files. B exposes the four registered references and the
minimal root. C exposes just that root. The manifest check compares every
remaining Git mode and blob with the base, including the relocated executable.

Run `python3 exposure.py SCRATCH OUTPUT` after probes and before the judge.
The first judge pass was invalidated after inspecting the grades because SHA
redaction collapsed distinct numeric fixture IDs. A fresh blind judge rescored
all nine packets with only those decimal literals restored. The rubric, threshold,
artifacts and workers stayed fixed. The operator had seen the discarded grades.

From the repository root, `python3 benchmarks/agent-context/claims.py output/context12`
regenerates the baseline file and claim tables. Paths, bytes and blob IDs are
exact. The sentence, table and example labels are rule-based review candidates.
The broader inventory has not had a claim-by-claim human review. Public downloads,
product contracts, historical evidence and fixtures retain independent uses.
