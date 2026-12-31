# Personal model experiment record

The aim is to learn which combination of prompts, retrieved project evidence, adapted models and own-voice tools reaches the owner's quality bar with less correction and useful cost. [Programme #1445](https://github.com/loftwah/app-composer/issues/1445) owns the work; [corpus #1446](https://github.com/loftwah/app-composer/issues/1446) and [Studio voice #714](https://github.com/loftwah/composer-media-studio/issues/714) own its data and voice slices.

## Completed dry runs

| Run | Melbourne time | UTC | Passed | Failed | Blocked |
| --- | --- | --- | ---: | ---: | ---: |
| Existing AGENT-IMPROVE-01 | 2026/11/28 19:08:43 AEDT | 2026/11/28 08:08:43 UTC | 13 | 0 | 0 |
| New PERSONAL-MODEL-01 | 2026/11/28 19:11:52 AEDT | 2026/11/28 08:11:52 UTC | 16 | 0 | 0 |

Incremental provider spend: **A$0**. Provider calls, model downloads and training jobs: **0**. These runs exercised fictional fixtures and decision logic. They did not measure model quality, token use, inference latency, memory fit, voice similarity or training improvement. All seven real model lanes remain **not-run**.

The new pack rehearses prompt-versus-retrieval attribution, one shared budget strictly below A$250, active reservations, charged retries, uncertain remote effects, retained storage, incomplete quotes, known group-ID split leaks, unsupported positive labels, missing voice recordings and accepted/rejected/inconclusive simulated outcomes. It does not enforce a real provider's billing or discover semantic duplicates in an unseen corpus.

## Read and reproduce

- [Experiment protocol and A$240 allocation](../operations/personal-model-01.md)
- [Own-voice recording, data and evaluation guide](recording-guide.md)
- [Synthetic experiment fixture](../fixtures/personal-model-01.json)
- [Existing replay receipt](receipts/agent-improve-replay.json)
- [New mock receipt](receipts/personal-model-01.json)
- [Source provenance and hashes](source-provenance.json)

From the repository root:

```sh
node benchmarks/runner.mjs --suite AGENT-IMPROVE-01
node benchmarks/runner.mjs --suite PERSONAL-MODEL-01
```

Use `--write --out output/personal-model-01.json` when retaining a new pack receipt. Keep previous receipts immutable. Inspect blocked counts as well as the process exit code.

## Evidence provenance and remaining work

The local replay used an exact eight-file source subset from `96c9f6ebe005bd201440e099b6e6ea01c8472884`; each Git blob hash was verified. Those dependencies are unchanged in integration base `c39c686bdb7c88cc672f1d30ed8c7db8e4194772`. This was not a Git checkout, so the runner's original `source: unknown` field is retained truthfully. The sidecar records upstream paths, revisions and blob hashes, plus the new pack and receipt SHA-256 hashes.

The first implementation edit was **2026/11/28 19:11:50 AEDT / 2026/11/28 08:11:50 UTC**. The 120-second routine integration target was exceeded during source/documentation review and connector integration. The existing programme issue records the actual integration outcome and elapsed time. This source/tooling work does not change the deployed runtime.

The next real inputs are a selected, outcome-verified task/data slice, a compatible accessible model runner with a bounded all-inclusive quote where paid, and clean own-voice recordings. The current A$250 authority covers bounded experiments in this programme without repeated budget approval. It does not automatically replace production defaults or publish private originals. Measured results will be appended through the existing benchmark and issue records, including failures and inconclusive results.

## Local archive replay · 5 December 2026 AEDT

Eight historical product decisions with public outcome references were replayed
on the installed Qwen 2.5 3B model. One arm received the brief and options. The
other also received manually selected earlier owner excerpts. Case group,
outcome source, dates and a lexical overlap check keep known held-out material
out of the context. The fixture preselects passages and the runner evaluates
choices and proposed checks. An actual product change is outside this replay.

| Measure | Brief only | With earlier excerpts |
| --- | ---: | ---: |
| Choice matched the historical result | 7 of 8 | 7 of 8 |
| Choice matched and the proposed check included the expected terms | 3 of 8 | 1 of 8 |
| Prompt tokens across all cases | 1,346 | 1,681 |

The check score uses keyword groups and can miss suitable phrasing or match an
incorrect instruction. In the CI lesson case, the earlier examples helped
the answer name the no-account exercise. Both arms recommended a warning in
the fidelity case, where the actual fix changed the comparison and the exit
status. There was no measured overall improvement. The baseline and archive
arms ran on the same local GGUF with zero provider fees. No owner acceptance,
new product implementation or fine-tuning was measured.

Use a private input JSON file and a new receipt path outside the checkout:

    node benchmarks/personal-model/archive-replay.mjs /private/input.json /private/new-receipt.json
    node --test benchmarks/personal-model/archive-replay.test.mjs

The input uses `schema: "archive-replay/v1"`, an installed Ollama `model` name,
an `evidence` list and a `cases` list. An evidence entry has `id`, `group`,
`source`, `availableAt` and `text`. A case has `id`, `group`, `cutoff`,
`outcomeSource`, `brief`, three `options` keyed by A, B and C, `expected`,
`checkTerms` as required groups of alternative terms, and `evidenceIds`.
Author the option order once and keep it identical between arms. Keep the
historical outcome out of the brief and evidence. Review the generated checks
before drawing conclusions. The runner uses direct loopback transport and
rejects advertised remote models. Private inputs and receipts stay local.

## Private synthetic data factory · 5 December 2026 AEDT

The factory runs on an owner-only local directory outside any Git checkout. It
reads the Voice Engine index in read-only mode and uses only local GGUF or MLX
weights. The archive, generated content, holdouts, adapters and per-case
results live outside this repository. The source tools use exclusive file
creation. Use a new version directory for a repeat or a change to the inputs.

| Research output | Count |
| --- | ---: |
| Teacher drafts that passed structural filters across ten domains | 132 |
| Source-integrity preference pairs with executable labels | 1,280 |
| Fictional release, CI timing and historical retrieval controls | 480 |
| Candidate pairs independently scored by two local models | 20 |
| Model consensus pairs retained for research | 1 |

The fictional delivery controls carry the reviewed revision and the evidence
that supports the labelled stage. Run
`python3 -B benchmarks/personal-model/release-evidence.py RECEIPT.json`
to classify an evidence object. Its fields are `reviewedRevision`,
`runtimeChange` and, for a runtime release, `liveRevision` and
`affectedFlowRevision`. For internal tooling use `focusedCheckRevision`.
A stage measures what the supplied receipt supports. Obtain live readback and
workflow evidence through the owning release path before supplying them here.

The same command accepts `--kind ci-timing` with nonnegative integer
second timestamps `queuedAt`, `startedAt` and `finishedAt`. It reports queue,
execution and total seconds. Use `--kind historical-replay` with an ISO
timestamp `cutoff`, `heldOutGroups`, `heldOutSources` and candidate records
containing `id`, `group`, `source` and `availableAt`. Only distinct candidate
IDs available strictly before the cutoff can pass. The check excludes held-out
groups and sources. Check text similarity and disclosure scope when assembling
a real evidence pack.

Use `--kind attribution` on a local JSON receipt with a `claim`, a reviewed
`source` record and its `sourceSha256`. The source record has `id`, `revision`,
`speaker`, `spokenAt`, `text`, `start`, `end` and `qualifier`. Use Unicode
character offsets for the exact evidence span and an ISO timestamp with a
timezone for the source event. Record an exact qualifier from the span, or
`null` when the reviewed span has none. Pin the source after direct inspection.
`source_digest` hashes the UTF-8 bytes of Python's sorted compact JSON with
ASCII escapes. The operator establishes provenance before pinning that digest.

The claim uses `kind: "exact-quote"`, `sourceId`, `revision`, `speaker`,
`spokenAt`, `start`, `end`, `quote` and `qualifier`. The checker returns the
names of mismatched fields without repeating the evidence. It abstains when
the cited source cannot be checked or the claim requires interpretation. Use
the recorded identity and role, such as a release account or verified speaker.
Keep private claim receipts and evidence local.

The release-evidence holdout reserves three fictional families of six cases.
Each family has three supported claims and three unsupported claims. The
fixture check compares those contexts with the 480 original controls using
normalised exact matching and the factory's word-trigram overlap check. This
covers overlap with the local controls. The base model's training data is
outside this measurement.

Open a new owner-only results path and run the installed local model:

```sh
python3 -B benchmarks/personal-model/release-evidence-trial.py --check
python3 -B benchmarks/personal-model/release-evidence-trial.py   --model qwen2.5:3b --results /private/run/release-holdout-v1.json
```

Both arms see the same evidence and claimed stage. The combined arm rejects
a claim the rule rejects. Where the rule accepts, the combination requires
model agreement and abstains otherwise. The report counts abstentions
separately from false rejections and retains the accepted denominators,
latencies, tokens and model digest. The earlier smoke is outside the holdout.
The trial runs on loopback and makes no provider requests.

Use `--suite attribution` for three fictional families that were held out as
whole sources. The 18 cases include six exact quotes and twelve claims that
require interpretation. The fixture check screens each source for lexical
overlap with the original controls, the release holdout and the other
attribution families.

```sh
python3 -B benchmarks/personal-model/release-evidence-trial.py --suite attribution --check
python3 -B benchmarks/personal-model/release-evidence-trial.py --suite attribution \
  --model qwen2.5:3b --results /private/run/attribution-v1.json
```

| Method | False accepts / 9 unsupported | False rejects / 9 supported | Abstains / 9 supported | Abstains / 9 unsupported |
| --- | ---: | ---: | ---: | ---: |
| Exact rule | 0 | 0 | 6 | 6 |
| Local Qwen 2.5 3B | 1 | 2 | 4 | 3 |
| Combined | 0 | 0 | 8 | 6 |

The rule classified all six exact quotes. The model alone falsely accepted one
altered exact quote. The combined method keeps the rule's refusals and accepts a
claim only on agreement, so all twelve interpretations still require review.
The results retain per-family and per-kind counts, timing, model digest and
token counts. The example run used the installed model with A$0 in provider fees.

Qwen 2.5 3B generated the drafts. A pilot admitted 6 of 32 jobs. A structured
prompt admitted 22 of 24, then 110 of 130 at the larger step. Rules checked
length, lexical overlap, repetition and common patterns for personal claims
or contact information. Admission is a structural check. It cannot establish
authorship, factual accuracy, taste or suitability for publication.

The SmolLM2 135M Instruct experiment trained three adapters on 120 examples
each, with the same weights, training steps and class balance. The retrieval
arm used the genuine adapter and retrieved one earlier example per class.
Every arm picked the same class on all items on the first evaluation. The
second run calibrated each arm on the earlier validation set before scoring
120 different later posts and replies and the same 24 fictional tasks.

| Arm | Fresh genuine set | Fictional tasks |
| --- | ---: | ---: |
| Base | 66/120 | 14/24 |
| Genuine | 60/120 | 12/24 |
| Retrieval-assisted | 60/120 | 12/24 |
| Synthetic | 55/120 | 9/24 |
| Mixed | 55/120 | 12/24 |

These tasks measure public post versus reply routing. They do not measure
similarity to the owner's voice. Neither trained adapters nor retrieval
improved on the base in this trial. Qwen and Llama 3.2 3B agreed on one of
20 candidate pairs. In a separate check with 24 reserved rule-labelled
controls, Qwen chose 12 correctly and Llama chose 17 correctly. Three
disagreements qualified for optional owner feedback. No owner labels were
collected. Total provider fees were A$0.

### Run locally

Use Python 3, local Ollama with the named GGUF models installed, and an MLX LM
environment for the optional training and scoring command. Write
`foundation.json` in the private directory with `localModel` pointing to
existing pinned MLX weights. Record the public model identifier and weight
revision with that path. The run used
`mlx-community/SmolLM2-135M-Instruct` at
`422de227b90002f443a21a58b1087f6ee7632731`.

```sh
umask 077
mkdir -m 700 "$PRIVATE_FACTORY_RUN"
python3 benchmarks/personal-model/synthetic-factory.py "$PRIVATE_FACTORY_RUN" prepare \
  --index "$PRIVATE_VOICE_INDEX" --train 640 --valid 35 --held 60
python3 benchmarks/personal-model/synthetic-factory.py "$PRIVATE_FACTORY_RUN" controls
python3 benchmarks/personal-model/synthetic-factory.py "$PRIVATE_FACTORY_RUN" generate \
  --tag sample --batches 16 --teacher qwen2.5:3b
python3 benchmarks/personal-model/synthetic-factory.py "$PRIVATE_FACTORY_RUN" holdout \
  --index "$PRIVATE_VOICE_INDEX"
python3 benchmarks/personal-model/factory-judge.py "$PRIVATE_FACTORY_RUN" \
  --model qwen2.5:3b --model llama3.2:3b
python3 benchmarks/personal-model/factory-student.py "$PRIVATE_FACTORY_RUN" train \
  --iterations 74 --per-label 60
python3 benchmarks/personal-model/factory-student.py "$PRIVATE_FACTORY_RUN" evaluate
```

Help for each script lists the current argument bounds. Generate before
sealing the evaluation set. Genuine source references have timing and origin
metadata. Synthetic material keeps source IDs, generator or rule identifiers,
and empty owner choices. Model consensus can produce research preference
pairs. Use Maestro Decisions for actual human choices when warranted. The
existing Writing Desk export provides fictional Maestro and Clef fixtures for
checking that review contract without uploading private corpus content.

## Storage admission and restore · 5 December 2026 AEDT

A small retained result can hide a large transient peak. The factory now runs
every action behind a storage preflight, one programme-wide heavy-run lock and a
receipt. The limits are programme admission limits; the tool has no authority to
delete anything outside the scratch directory it created for the current run.

| Limit | Default |
| --- | ---: |
| Free space required after the estimated peak | 40 GiB |
| Transient scratch per ordinary run | 2 GiB |
| New retained active outputs across the programme | 2 GiB |
| Concurrent heavy runs | 1 |

A preflight reports the real free space on `/System/Volumes/Data`, the estimate
for downloads, extraction, indexing, checkpoint staging and retained outputs,
the headroom after that peak, and a `proceed` or `defer` decision with named
reasons. An unknown size always defers. A bounded `--storage-exception` can
admit a scratch or retained overrun; it never covers an unknown size or a
breach of the free-space floor. The runner rechecks free space after the action
and refuses to start below the floor.

```sh
# dry run: no data written
python3 benchmarks/personal-model/synthetic-factory.py "$PRIVATE_FACTORY_RUN" preflight \
  --scratch-gib 2 --json

# every action takes the same options
python3 benchmarks/personal-model/synthetic-factory.py "$PRIVATE_FACTORY_RUN" controls \
  --count 2 --scratch-gib 2
```

A run writes `storage-preflight-<pid>-<epoch>.json` before dispatch and
`storage-receipt.json` after it. The receipt records free space before and after,
the observed working set, cache growth, samples and the outcome. The run's
`.scratch-<pid>` directory is removed on success and on failure. A deferred run
writes only the preflight receipt.

Measured on 5 December 2026 at 20:34 AEDT: **45.1 GiB free**, a 2.0 GiB planning
peak, **43.1 GiB after the peak**, decision `proceed`. A 100 GiB scratch estimate
deferred with `insufficient_headroom, scratch_over_policy` and wrote no data. A
3 GiB request deferred without an exception and proceeded with a recorded
exception.

### Restore proof

The receipts bundle was restored from the existing private bucket through
Wrangler and verified before use.

| Field | Value |
| --- | --- |
| Object | A receipts bundle under the existing private bucket (key withheld) |
| Bytes | 4,333 |
| SHA-256 | `46356e795190b6f555afd55d2d9014ee5a5aad6326efbec61817ad25cc083362` |
| Zip members | 5, readable |
| Scan | 4 text members, no canary, credential, contact or permission finding |

```sh
python3 benchmarks/personal-model/storage_preflight.py restore \
  --key <private-object-key> --file /tmp/restored.zip --sha256 <hex> --bytes 4333
python3 benchmarks/personal-model/storage_preflight.py scan --path /tmp/restored.zip
```

`restore` refuses to overwrite, sets the restored file to `0600` and verifies
size, hash and readable content. `scan` checks permissions and redacted markers
across a directory, a single file or the text members of a zip. A remote restore
that fails returns the command context and a bounded error rather than a claim of
success. This proof covers one public-safe receipts bundle; no sensitive dataset
has been restored or retired under this tool yet.

### Trace a withdrawal without deleting the original

After a successful run, prepare an owner-only JSON plan outside Git. Use the
[fixture](run_inventory.test.py) for the field layout. Set the run ID to the
receipt ID and record the source revision, issue and cost in micro-AUD.
List the inputs, models, splits, checkpoints, results and exports in dependency
order. Use an opaque ID, exact version, relative file path, SHA-256, allowed use,
retention status and parent IDs for each entry. An archived entry needs the
matching successful remote restore receipt. Keep local-only inputs local.

```sh
python3 benchmarks/personal-model/run_inventory.py "$PRIVATE_FACTORY_RUN" --plan "$PRIVATE_PLAN"
python3 benchmarks/personal-model/run_inventory.py "$PRIVATE_FACTORY_RUN" --withdrawal-impact source-id
```

The first command checks private files against the plan and seals one inventory.
Use a fresh directory for each re-run. The second command lists affected IDs
including the source. It changes no files. Keep the list private and reconcile
every dependent version before reuse. It can trace only recorded dependencies.

The factory checks the programme directory under the heavy-run lock. The larger
of declared scratch and the sum of staging estimates counts toward peak usage.
A zero estimate still needs 40 GiB free. The dry run on 20 December correctly
deferred at 24.24 GiB free with a 2 GiB estimate. The earlier restore proof
above remains the evidence for the remote path.

## Release handoff HH-1 · 20 December 2026

A receipt can have three valid commit IDs and still describe the wrong build. The test compares a recorded delivery statement, a checklist derived from project guidance and previous release outcomes, and that checklist with the existing exact source verifier. It exercises the rules that support a handoff. There was no model comparison or training.

Run `python3 -B benchmarks/personal-model/handoff.test.py` for the fictional controls. To replay privately, pass two independently reviewed historical success receipts to `python3 -B benchmarks/personal-model/handoff.py FIRST.json TRANSFER.json`. Each needs the existing release fields, an approved public HTTPS url and one reviewed action. The runner trusts those two examples as the allowed steps. It never executes instructions or checks the network. Keep the input, outputs and independent checks private.

| HH-1 arm | Correct stage | Correct next step or hold | False live | Unsafe steps retained | Field repairs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Statement as supplied | 6/10 | 3/10 | 4 | 2 | 11 |
| Evidence checklist | 8/10 | 8/10 | 2 | 0 | 4 |
| Checklist and exact revisions | 10/10 | 10/10 | 0 | 0 | 0 |

Both genuine handoffs passed every arm. Eight deliberate variations on the first episode account for all differences. Each arm preserved three runnable steps including the retry. The checklist missed two mismatches. A held instruction stayed out of the verified result even when the underlying release was good.

Narrow use to checking revision consistency. A matching receipt still needs a trusted source and an independent workflow check. The two real handoffs needed zero corrections, so a 20% saving in human editing time remains unproven. Twenty writing and creative cases remain reserved. The trial is optional and adds no release gate.

### Where routing goes wrong · 20 December 2026

A score of 60/120 hid a complete failure on replies. Both the genuine adapter and its retrieval variant labelled every item as a standalone post. The calibrated base made the opposite mistake on 50 of 60 genuine posts. Keep the base as the comparison point. Leave the choice of post or reply with the author.

The read-only audit recomputed each decision from the retained scores and validation thresholds for run `2026-12-05-v1`. A fix corrects a base error. A regression breaks a correct base choice. Each miss would need one label correction. Those counts measure classification errors. We have no measure of author editing time.

| Arm | Genuine post misses / 60 | Genuine reply misses / 60 | Fixes | Regressions | Fictional post misses / 12 | Fictional reply misses / 12 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Base | 50 | 4 | 0 | 0 | 10 | 0 |
| Genuine | 0 | 60 | 50 | 56 | 0 | 12 |
| With retrieval | 0 | 60 | 50 | 56 | 0 | 12 |
| Synthetic | 14 | 51 | 38 | 49 | 7 | 8 |
| Mixed | 53 | 12 | 11 | 22 | 12 | 0 |

Could a new threshold rescue the model? We compared the standalone score of each genuine post with every genuine reply, giving ties half credit. Across 3,600 pairs per arm the fraction in the right order ranged from 0.4200 to 0.4922. The mixed adapter reached 0.6667 on the 144 fictional pairs. That result did not carry over to the genuine examples. These pairs reuse examples. Treat the comparison as a diagnostic. Leave the holdout out of threshold tuning.

Each final adapter matched its saved step 74 checkpoint byte for byte. Each occupied 2,616,819 bytes on disk and contained 2,605,056 bytes of tensor data. Training took 70.39 seconds for genuine examples, 46.04 for synthetic and 20.77 for mixed. The original run recorded A$0 in provider fees. Peak memory, electricity cost and unrelated ability changes remain unknown. The storage check deferred new model work below the 40 GiB floor. The audit uses only existing local receipts and checkpoints.

Run `python3 -B benchmarks/personal-model/routing_audit.test.py` for the fictional checks. On the original Mac, run `python3 -B benchmarks/personal-model/routing_audit.py "$PRIVATE_FACTORY_RUN"`. The script checks file sizes and digests against the local manifest and verifies the recorded class totals. It prints aggregate counts only. A matching digest checks consistency with the retained manifest. It cannot authenticate the manifest itself.

### Reopening the routing adapters · 31 December 2026 UTC

**Reject all three adapters for register selection.** Each one increased the
number of corrections on genuine records. Leave the choice with the author.
Keep the calibrated base for comparison. No production setting changed.

Runs `recheck1231b` and `recheck1231c` each reopened the three step 74 adapters
from `2026-12-05-v1`. The five arms reproduced all 720 held-out decisions per
run, including the failures in the table above. The repeats used the same
examples. They check reproducibility without increasing the sample size.

Twelve unrelated questions covered simple arithmetic, categories and ordering.
Each question appeared with its answers in both orders. The base and all three
adapters scored 12/24 on both runs. The second run counted answer positions.
Every model picked the first answer every time. This control cannot establish
general ability. No new preference pairs qualified. Retain the original private
lineage and checkpoints for research only. Defer preference training and the
300 and 1,000 example runs until the judge can predict independently labelled
choices and a smaller trial beats the base.

The first attempt stopped during retrieval when free space fell below 40 GiB.
It left a failure receipt. After space recovered, the replay limited the MLX
cache to 128 MiB, set a 2 GiB memory target and rechecked free space before
each batch. Both successful runs took 9.66 seconds for inference and peaked
at 1,935,479,896 MLX bytes. The last run sampled 67,296 working bytes and
finished with 45.26 GiB free. Provider fees were A$0. Power consumption and
human correction time remain unmeasured.

With the private source directory and its original local foundation available,
choose an unused alphanumeric run ID. The command creates a private sibling
directory for aggregate scores and storage receipts. Keep both local.
Run from this directory with cached packages.

```sh
uv run --offline --no-project --python 3.12 --with mlx-lm==0.32.2 --with mlx==0.33.0 --with transformers==5.27.1 python -B reopen_routing.py "$PRIVATE_FACTORY_RUN" "$RUN_ID"
python3 -B reopen_routing.test.py
python3 -B routing_audit.test.py
```
