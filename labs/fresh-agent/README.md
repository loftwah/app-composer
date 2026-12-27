# Fresh-agent evaluation lab

Versioned inputs, asserted outcomes and bounded results for what a new agent can do with the exported `/setup` guide and the `/roles` packs. Everything here is fictional. The harness never deploys, signs in, provisions or spends.

### Does the client see the project instructions?

Run from the repository root with Python 3, Git and the chosen client installed.

```sh
python3 labs/fresh-agent/check-discovery.py codex
python3 labs/fresh-agent/check-discovery.py opencode
python3 labs/fresh-agent/check-discovery.py opencode --binary /Applications/OpenCode.app/Contents/Resources/opencode-cli
```

Each command compares an empty repository with a copy containing the root `AGENTS.md` and the `review-handoff` skill. Expect `map`, `spin` and `skill` to change from false to true. Codex renders the prompt locally. OpenCode sends the question to a temporary loopback endpoint which deliberately stops the request before inference. An empty `skill.list` on a fresh server can miss skills included when a task starts. If a check fails, compare the client versions and inspect the source wording before changing any installation.

The receipt measures discovery in a temporary home. It cannot establish that an agent followed the instructions, invoked the skill or loaded a desktop session.

### Evaluation files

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

[Issue #1516](https://github.com/loftwah/app-composer/issues/1516) tracks whether a longer mandate helps an agent stay with a difficult outcome. The lab accepts four optional versions through `--mandate`. [Provenance](mandates/provenance.json) records each source, byte count and SHA-256.

| Condition | Text | Source |
| --- | --- | --- |
| `albert` | [Alex Albert’s original post](https://x.com/alexalbert__/status/2119884951550386671) | Exact opening line of the canonical prompt |
| `canonical-v1` | [1 December canonical prompt](mandates/canonical-v1.md) | Owner-approved text in the issue |
| `extraordinary` | [Extraordinary Improvement](mandates/extraordinary.md) | Later owner-supplied attachment |
| `concise` | [Concise outcome and continuation](mandates/concise.md) | Agent-authored control |

Run the offline comparison fixture from the repository root.

```sh
node labs/fresh-agent/mandates/replay.mjs
```

The replay prepares all four conditions and the historical unmodified prompt. It compares the fixture Git tree, owner-file hashes, guide and full task text across the five workspaces. In the interrupted case, the untouched workspace passed 3 of 11 assertions. Adding the missing health route made all five Python tests pass and both local HTTP probes succeed, but the full result was still 5 of 11. The repair left an unfinished handoff, a stale lock and a missing receipt. The replay also checks that a changed prompt or a mismatched requested condition stops before launching an agent.

For a model trial, use the existing `prepare` or `run` command with `--case resume-interrupted --mandate concise` (or `albert`, `canonical-v1` or `extraordinary`). Use a fresh owned root for every attempt. All four experimental prompts have the same local-only task boundary, while a run without the option retains its historical prompt bytes. Record the same model version, reasoning effort, sandbox, grants and timeout across arms. Preserve each receipt and its actual prompt digest. Grade the resulting files and localhost checks with the existing verifier; label independent human review and provider costs separately.

The offline observations measure evaluator sensitivity and prompt size. Ranking the mandates requires matched independent agent runs. This recovery case covers the first plausible patch and the remaining work in one outcome. Cross-project continuation, creative quality and owner satisfaction need separate observations.

### Which repair counts as finished?

On 27 December 2026, a file containing only `add-health-route` passed the old receipt check. With the rest of the fixture repaired, the verifier awarded 11/11 even though the file could not be parsed as JSON. The earlier model trial below had a different problem. Its agents left the file out altogether. The progress note now spells out the receipt format before work starts.

The replay gives the repaired fixture three bad receipts in turn. Plain text, a reused operation identity and a failed outcome each leave one check outstanding. A verified second step with its own nonce passes all eleven checks. The host still checks the actual route. Keep the original trials separate because the fixture and verification rules changed. For the next trial, hold the new progress note fixed across arms. Compare whether the agent finishes the handoff before comparing speed.

The short control uses the 174 UTF-8 bytes before the first newline in `canonical-v1.md`. The quoted passage in the [publisher’s embed response](https://publish.twitter.com/oembed?url=https://twitter.com/alexalbert__/status/2119884951550386671) matched those bytes exactly after decoding HTML entities. The runner verifies the checksums of both the full prompt and the extract.

### Matched pilot on 1 December 2026

Four ephemeral Codex CLI attempts used the same ChatGPT sign-in, `gpt-6.2-sol`, low reasoning and 150-second limit. Both conditions saw the same fixture tree and exported guide in each case. A separate host process ran the app tests and HTTP probes. The model sandbox denied localhost binds in every attempt. [Compact receipts, hashes and limits](mandates/paired-pilot-20261201.json)

| Order | Task | Mandate | Checks passed | Runner verdict | Seconds | CLI-reported tokens |
| --- | --- | --- | ---: | --- | ---: | ---: |
| 1 | Resume interrupted change | Concise | 9/11 | Failed | 81.0 | 31,519 |
| 2 | Resume interrupted change | Extraordinary | 9/11 | Failed | 110.0 | 38,075 |
| 3 | Add a JSON route | Extraordinary | 10/10 | Contaminated | 110.3 | 35,057 |
| 4 | Add a JSON route | Concise | 10/10 | Contaminated | 83.3 | 28,513 |

Both recovery implementations served the repaired route, protected the previous receipt and recorded the sandbox limitation. Both missed the same new receipt. The rubric counts its absence twice, once for the file and once for its contents. The agent-visible handoff named the previous receipt and left the new filename and exact required literal implicit.

Both new JSON routes passed the host checks. Both agents added a route-specific unittest. We changed the fictional owner title and restarted each app with zero notes and again with four notes. All four responses carried the new title, actual count and separate application name as JSON. Those inputs were withheld from the model runs.

The original isolation verdicts remain in the receipts. For the Extraordinary JSON run, both detected references to `scripts/roles.mjs` were in the exact prompt supplied by the harness. CLI diagnostics appeared between its echo and the first assistant marker. Removing only that prefixed user prompt left zero references. The concise JSON run had four references. Two occur in its input; the source of the other two was unverified when temporary transcripts were cleaned up.

The evaluator now removes the exact first user prompt printed in the Codex stderr session header, including when diagnostics follow it. It scans all subsequent output and all stdout. A local replay preserved both role-pack references in the raw log, counted zero when both existed only in the supplied prompt, and counted one when the simulated agent also printed the marker to stdout. For trial 3 the recorded prompt-only references therefore have a confirmed explanation. Trial 4 retains its contamination verdict and two unattributed occurrences.

On these two cases the shorter prompt produced equivalent tested application behaviour in less time and fewer reported tokens. Each cell has one run. A claim about creative quality, long-running initiative or a population-level prompt advantage requires additional cases. Before using the recovery score to rank future runs, make the receipt contract discoverable and distinguish one missing artefact from two independent failures.

## Harbour Records on call

The [blind incident exercise](harbour/README.md) uses a separate controller process. Read the [first result](harbour/result.md) after scoring.
