"""Score a frozen authorship corpus offline with the pinned Tamarillo ONNX checkpoint."""

import argparse
import json
import platform
from datetime import datetime, timezone
from importlib.metadata import version
from pathlib import Path

from score import file_sha, run_detector, sha

CHECKPOINT = {
    "id": "tamarillo-tiny-en",
    "repository": "Tamarillo/ai-text-forensics-guard-tiny-en",
    "revision": "8d8113c4f95f37bc90dbfffab564bba2fc1ed5d4",
    "weights": "onnx/model.onnx",
    "directory": "tamarillo",
    "human": "human",
    "ai": "ai_generated",
}
ASSET_HASHES = {
    "model.onnx": "8731a71de001e7c214ca7d56db5b4295bbdcaf604de990035c35df2e2617b41c",
    "tokenizer.json": "c4d6854a74370769dcf674360468feb68f80d5c14ab4e9ebe388914f1e646a34",
    "config.json": "982aee22a7bd7bef34a49dc10d13a786d76303b6ffb1bd14fb2b925ac818dd98",
}


def read_corpus(corpus_path, expected_sha):
    data = corpus_path.read_bytes()
    digest = sha(data)
    if expected_sha is not None and expected_sha != digest:
        raise ValueError("Corpus does not match the registered SHA-256")

    corpus = json.loads(data)
    records = corpus.get("records") if isinstance(corpus, dict) else None
    if not isinstance(records, list) or not records:
        raise ValueError("Corpus must have a nonempty records array")

    ids = set()
    for position, record in enumerate(records):
        if not isinstance(record, dict) or any(
            not isinstance(record.get(field), str) or not record[field].strip()
            for field in ("id", "text", "arm", "pair")
        ):
            raise ValueError(f"Malformed corpus record at position {position}")
        record_id = record["id"]
        if record_id in ids:
            raise ValueError(f"Duplicate corpus record ID {record_id}")
        if sha(record["text"].encode("utf-8")) != record.get("sha256"):
            raise ValueError(f"Text hash mismatch for {record_id}")
        if type(record.get("words")) is not int or record["words"] < 1:
            raise ValueError(f"Missing or invalid word count for {record_id}")
        ids.add(record_id)
    return digest, records


def score(corpus_path, expected_sha, weights_path):
    digest, records = read_corpus(corpus_path, expected_sha)
    model_dir = weights_path / CHECKPOINT["directory"]
    for asset, expected_asset_sha in ASSET_HASHES.items():
        if file_sha(model_dir / asset) != expected_asset_sha:
            raise ValueError(f"Pinned Tamarillo asset SHA-256 mismatch for {asset}")

    result = run_detector(CHECKPOINT, weights_path, records)
    if result["assets"] != ASSET_HASHES:
        raise ValueError("Tamarillo assets changed during scoring")

    return {
        "schema": "composer/authorship-audit-local/1",
        "corpusSha256": digest,
        "recordedAt": datetime.now(timezone.utc).isoformat(),
        "runtime": {
            "architecture": platform.machine(),
            "platform": platform.system(),
            "python": platform.python_version(),
            "onnxruntime": version("onnxruntime"),
            "tokenizers": version("tokenizers"),
            "numpy": version("numpy"),
        },
        "providerCharges": 0,
        "model": {
            "repository": CHECKPOINT["repository"],
            "revision": CHECKPOINT["revision"],
            "weights": CHECKPOINT["weights"],
            "license": "Apache-2.0",
            "language": "English",
            "rule": "Native binary logit argmax (no threshold fitting)",
            "maxScorerTokens": 512,
            "truncation": False,
            "limits": [
                "Short text and human–AI co-editing are weak settings per the checkpoint's model card.",
                "The training mix includes RAID and MAGE. Scores on their data could reflect training overlap.",
                "Scores are model outputs. This run has no target-domain calibration.",
            ],
        },
        **result,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("corpus", type=Path)
    parser.add_argument("weights", type=Path, help="Directory containing the tamarillo asset subdirectory")
    parser.add_argument("output", type=Path)
    parser.add_argument("--corpus-sha256", help="SHA-256 of the registered corpus bytes")
    args = parser.parse_args()

    report = score(args.corpus, args.corpus_sha256, args.weights)
    with args.output.open("x", encoding="utf-8") as output:
        json.dump(report, output, indent=2)
        output.write("\n")


if __name__ == "__main__":
    main()
