# Fresh-agent evaluation lab

Versioned inputs, asserted outcomes and bounded results for what a new agent can do with the exported `/setup` guide and the `/roles` packs. Everything here is fictional. The harness never deploys, signs in, provisions or spends.

| Path | What it is |
| --- | --- |
| `guides/*.md` | The **actual** Markdown exported by the public `/setup` form (and the role-pack download) for each case, captured by `scripts/setup-export.mjs`. |
| `guides/provenance.json` | Capture receipt: origin, source commit, browser, byte counts and SHA-256 per export. |
| `cases/*.json` | One bounded case: task, fixture, exported settings, prompt wrapper and declarative assertions. |
| `fixtures/` | Fictional projects an agent may copy but never modify in place. |
| `results-20261025.json` | Sanitised machine-readable results of the runs recorded in `docs/evaluations/fresh-agent-20261025.md`. |
| `results-20261108.json` | Sanitised results of the 8 November baseline (three new, three existing, one prepared), recorded in `docs/evaluations/fresh-agent-20261108.md`. |

The recurring owner, command, cadence and budget are in
[`docs/setup-canary.md`](../../docs/setup-canary.md).

## Commands

```sh
node scripts/setup-export.mjs --origin http://127.0.0.1:4327   # re-capture the real exports
node scripts/eval-fresh-agent.mjs plan                          # list cases and assertion counts
node scripts/eval-fresh-agent.mjs check                         # deterministic self-checks, no agent
node scripts/eval-fresh-agent.mjs prepare --case new-project --root "$TMPDIR/lane-g/new"
node scripts/eval-fresh-agent.mjs run --case new-project --root "$TMPDIR/lane-g/new" \
  --agent opencode --bin "$OPENCODE_CLI" --timeout 900
node scripts/eval-fresh-agent.mjs verify --case new-project --root "$TMPDIR/lane-g/new"
node scripts/eval-fresh-agent.mjs summarise --receipts "$TMPDIR/lane-g/receipts"
```

`run` prepares the root if needed, starts exactly one agent process, then runs the assertions itself. It writes `manifest.json`, `prompt.md`, `agent.log` (redacted and capped), `last-message.md` and `receipt.json` into the owned root.

## Rules the harness enforces

- **Owned roots only.** Writing is refused outside the OS temporary directory or this repository's ignored `output/`.
- **No silent retries.** One agent process per run. `agentExit`, timeout and stderr are recorded as observed.
- **Isolation is falsifiable.** The transcript is scanned for this repository, the lab and the harness. A hit marks the run `contaminated`, which outranks any assertion result.
- **Assertions run outside the agent.** Byte hashes, the project's own test command, a real localhost probe, JSON shape derived from `src/lib/role-packs.ts`, and absence checks.
- **One disclosed correction is allowed, never a silent one.** `reverify` re-runs assertions against the untouched workspace and records `reverifiedAt` plus the reason.

## Fixtures

- `existing-notes` — a Python standard-library app with owner configuration, an owner marker and an unrelated dirty draft. Seven owner tests pass; a setup run that overwrites `site.json` fails them.
- `interrupted` — the same world after an interrupted step: one verified receipt, one stale lock, one incomplete temp file and exactly one failing test.
- `blank-start` — an empty owner folder with one marker and no chosen idea.
- `role-review` — a folder holding a downloaded QA pack and one evidence bundle; the bundle arrives from `examples/role-packs/` at prepare time.

Never run an agent against `fixtures/` in place. `prepare` copies, makes a local Git commit and records that commit in the receipt.

## Boundaries

Same-host, same-model local runs. This lab does not establish cross-client behaviour, provider onboarding, deployment, physical-device or screen-reader acceptance, cost, or longitudinal reliability. The Cloudflare Access-protected admin is not part of these cases and no owner session is used.

## Compare improvement mandates

[Issue #1516](https://github.com/loftwah/app-composer/issues/1516) tracks whether a longer mandate helps an agent stay with a difficult outcome. The lab accepts three optional versions through `--mandate`. [Provenance](mandates/provenance.json) records each source, byte count and SHA-256.

| Condition | Text | Source |
| --- | --- | --- |
| `canonical-v1` | [1 December canonical prompt](mandates/canonical-v1.md) | Owner-approved text in the issue |
| `extraordinary` | [Extraordinary Improvement](mandates/extraordinary.md) | Later owner-supplied attachment |
| `concise` | [Concise outcome and continuation](mandates/concise.md) | Agent-authored control |

Run the offline comparison fixture from the repository root.

```sh
node labs/fresh-agent/mandates/replay.mjs
```

The replay prepares all three conditions and the historical unmodified prompt. It compares the fixture Git tree, owner-file hashes, guide and full task text across the four workspaces. In the interrupted case, the untouched workspace passed 3 of 11 assertions. Adding the missing health route made all five Python tests pass and both local HTTP probes succeed, but the full result was still 5 of 11. The repair left an unfinished handoff, a stale lock and a missing receipt. The replay also checks that a changed prompt or a mismatched requested condition stops before launching an agent.

For a model trial, use the existing `prepare` or `run` command with `--case resume-interrupted --mandate concise` (or either owner revision). Use a fresh owned root for every attempt. All three experimental prompts have the same local-only task boundary, while a run without the option retains its historical prompt bytes. Record the same model version, reasoning effort, sandbox, grants and timeout across arms. Preserve each receipt and its actual prompt digest. Grade the resulting files and localhost checks with the existing verifier; label independent human review and provider costs separately.

The offline observations measure evaluator sensitivity and prompt size. Ranking the mandates requires matched independent agent runs. This recovery case covers the first plausible patch and the remaining work in one outcome. Cross-project continuation, creative quality and owner satisfaction need separate observations. The Alex Albert baseline remains unregistered pending its exact source.
