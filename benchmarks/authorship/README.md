# Are AI Detectors and Humanisers Unethical?

AUTHORSHIP-01 and AUTHORSHIP-ROBUSTNESS-01 are one App Composer study. The evidence covers classifiers, ordinary language editing and the decisions people make using them. Our AI use is disclosed. [Detector study](https://github.com/loftwah/app-composer/issues/1749) · [Editorial robustness study](https://github.com/loftwah/app-composer/issues/1750)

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
