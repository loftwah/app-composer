# Are AI Detectors and Humanisers Unethical?

AUTHORSHIP-01 and AUTHORSHIP-ROBUSTNESS-01 are one App Composer study. The evidence covers classifiers, ordinary language editing and the decisions people make using them. Our AI use is disclosed. [Detector study](https://github.com/loftwah/app-composer/issues/1749) · [Editorial robustness study](https://github.com/loftwah/app-composer/issues/1750)

## Fresh authorship audit

The registered audit expands the four-family pilot to 42 historical works, 17 eligible drafts from two local checkpoints, 16 edits, 17 constructed mixtures with exact span provenance, and eight exact repeat scans. Pangram 4.1 and the pinned open Tamarillo checkpoint both scored all 100 submissions. The native labels disagreed on 22 of 75 comparable passages of pure origin. See the complete cohorts, missing-generation ledger, intervals, blinded AI editorial assessment and replay commands. [Public audit](https://composer.loftwah.com/share/authorship-research#audit) · [Registered method](audit-1-method.md) · [Decision policy](ethics-and-decision-policy.md)

## Fixed-length and editorial stress tests

A follow-up scored 119 controlled mixtures and 21 source-matched editorial outputs on Pangram 4.1. It includes a separate byte-identical demonstration of AI critique with no accepted edits. [Report, methods and evidence](stress-test-2.md) The paired short-context check scored 64 exact excerpts and rejoined passages. [Short-excerpt results](short-bursts.md)

The position and context follow-up scored 136 inputs across 17 matched source families. At 140 words and 10% AI input, Pangram returned Human for 13/17 with the AI block first and 10/17 with it last. The direction flipped at 180 words. At 25% AI input, 66/68 returned Mixed. All 34 exact replays retained their labels and reported fractions on version 4.1. Observed credit debit was US$13.60. [Public findings](https://composer.loftwah.com/share/authorship-research#position-context) · [Preregistration](position-context-protocol.md) · [Frozen inputs](position-context-corpus.json) · [Per-input labels, paired exact tests and repeat evidence](position-context-evidence.json)

The [editorial follow-up](editorial-follow-up.md) replays two definitions of a Human result and specifies the next reader evaluation.

## Voice Engine editorial pilot

[Voice Engine replay and portfolio writing pilot](voice-engine-pilot.md) measures how well archived drafts match their sources and which current product facts the archive can supply. It includes the local excerpt assembler and the next reader test.

## First local pilot

The plan uses four historical public-domain openings, four independent prompts loosely matched to their topic and genre, and one ordinary AI copyedit of each generated draft. The edited passages remain AI-authored. This is a development sample. Date and style differ between classes, the four classics may appear in detector training data and one local writing model supplied all eight AI texts. One original and its revision share one parent. The pilot checks the evidence workflow and can reveal specific failures. A rare false-positive rate, present-day market ranking, fairness claim or ethical verdict would require different evidence.

Use the exact historical opening anchors and the first whole sentence that takes each normalised excerpt to at least 150 words; reject excerpts beyond 240 words. The committed corpus records both the input's SHA-256 and the pinned edition's SHA-256. The fixture uses Project Gutenberg originals via pinned GITenberg mirrors during the source service outage. The works' first publication years are separate from these digital editions. The four generated prompts and their copyedit instructions freeze before scoring. Retain every completed draft regardless of prose quality, length or label, and preserve requests and failed attempts in the collection ledger. Text over a detector's 512-token input limit stays unsupported. Model prompts do not receive detector feedback or historical excerpts. [Exact pilot specification](pilot.json)

For each detector use the native binary argmax. Preserve native labels, softmax score, token count, elapsed time, failed/unsupported status and exact asset and corpus hashes. The original GPT-2 tool is a historical baseline. Fakespot is the supervised RoBERTa checkpoint, via Lynote's ONNX conversion. It does not represent Apollo's combined system. Neither is a measure of Pangram, GPTZero or other hosted products. We only compare the scores as outputs of these local checkpoints. They are not calibrated provenance probabilities. Retain all draft-to-edit transitions and label direction explicitly. No inference test or reviewer rating is reported for the development run.

## Reproduce the recorded run

Python 3.12, ONNX Runtime 1.23.2, tokenizers 0.22.1 and NumPy 2.5.5. Download each detector's declared ONNX asset, `tokenizer.json` and `config.json` from the exact Hugging Face revision in [pilot.json](pilot.json) into its specified subfolder. The scorer makes no network requests. The two model cards provide provenance and known limits. [GPT-2 release](https://github.com/openai/gpt-2-output-dataset) · [Fakespot model](https://huggingface.co/fakespot-ai/roberta-base-ai-text-detection-v1)

```sh
python benchmarks/authorship/score.py benchmarks/authorship/corpus.json WEIGHTS_DIR NEW_REPORT.json --source PROTOCOL_COMMIT
```

The command reads the exact released corpus, validates parent and text hashes, and exclusively creates its receipt. New latency and timestamp fields vary by run. Model files are never evaluated as Python code. To collect fresh outputs, use `node benchmarks/authorship/collect.mjs SOURCE_DIR NEW_CORPUS.json` with the specified local Ollama checkpoint installed. Put each pinned raw source in `SOURCE_DIR/BOOK_ID.txt` and its immutable URL in `SOURCE_DIR/BOOK_ID.url`. This collector runs only the frozen study. Its append-only JSONL ledger keeps the start, terminal failure or collected output for each generation attempt. Generation can vary with runtime or hardware, so use the archived exact bytes for score replay. No external classifier received these texts during this run. Local compute time was incurred and no provider fees were billed.

## Pangram operational pilot

The first hosted comparison uses the same 12 rights-cleared inputs and exact UTF-8 corpus hash. It remains a development replay. Pangram's documented realtime pricing and started word units give a conservative US$1.20 estimate for this corpus. The estimate is a local limit on planned requests. An account balance can change independently, and the provider determines actual billing. The 3 December pilot returned Pangram 4.1 results for all 12 inputs. It labelled all four human originals Human and all eight AI drafts and edits AI. All four paired labels stayed the same. The account balance fell by US$1.20. [Replay receipt](pangram-1.json) · [Public comparison](https://composer.loftwah.com/share/authorship-research#pangram) [Pangram pricing](https://www.pangram.com/solutions/api) · [REST detection](https://docs.pangram.com/api-reference/ai-detection) · [Balance](https://docs.pangram.com/api-reference/balance) · [Model entitlement](https://docs.pangram.com/api-reference/models)

```sh
node benchmarks/authorship/pangram.mjs --cap-cents 120
node --test benchmarks/authorship/pangram.test.mjs
```

The default plan reads the exact corpus from Git and reports counts, per-document estimates and hashes. It sends no requests, loads no credential and writes no files. The tests use simulated transport and check denial, sufficient credit, model selection, the absence of public links, uncertain submissions and the no-resubmission recovery path.

Once the owner confirms funded access, `--preflight --cap-cents 120` can read the account's available balance and model families without running inference. Use inherited `PANGRAM_KEY` or pass `--key-file /absolute/path/to/the/existing/.env`. The program reads only that key into its request code. Keep the file in its existing ignored location. Do not put the key itself on a command line.

Once the owner authorises this capped pilot and verifies auto-refill is off, use `--apply --cap-cents 120 --auto-refill-off` and the same key source. The runner checks balance and model access first, requests the `pangram-4` series and expects the exact terminal version `4.1`. It submits each input once with public links disabled. It stops further submissions if authorisation, credit, transport, identity or version cannot be reconciled. It records provider-native AI, Human and Mixed labels alongside fraction fields. A fraction estimates the type of writing in the text under the provider's model. It does not give the probability that a writer broke a rule.

Receipts go to `output/authorship-pangram/` with private permissions. The text-free journal records attempts and statuses separately from full terminal responses. An interruption with a recorded task ID can be checked using `--resume`, which only polls that ID. A submission with an unknown outcome must be reconciled in the provider account before any follow-up. Keep the original receipt. Publish only rights-cleared comparison data and an explicitly scoped analysis. Quote and authorise larger runs separately.
