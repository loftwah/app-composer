"""Score frozen public text locally using pinned, data-only ONNX checkpoints."""

import argparse
import hashlib
import json
import platform
import random
import re
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROTOCOL = ROOT / "pilot.json"


def sha(value):
    return hashlib.sha256(value).hexdigest()


def file_sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def inputs(corpus_path):
    protocol = json.loads(PROTOCOL.read_text())
    data = corpus_path.read_bytes()
    corpus = json.loads(data)
    if corpus["edition"] != protocol["edition"] or corpus["split"] != "development":
        raise ValueError("Unexpected corpus edition or split")
    expected = {f"{pair['id']}-{arm}" for pair in protocol["pairs"] for arm in ("human", "draft", "edit")}
    records = corpus["records"]
    by_id = {row["id"]: row for row in records}
    if set(by_id) != expected or len(records) != len(by_id):
        raise ValueError("Missing or repeated records")
    hashes = set()
    for row in records:
        if row["id"] != f"{row['pair']}-{row['arm']}":
            raise ValueError(f"Invalid pair for {row['id']}")
        digest = sha(row["text"].encode("utf-8"))
        if digest != row["sha256"] or digest in hashes or not row["rights"]:
            raise ValueError(f"Text hash, uniqueness or rights failed for {row['id']}")
        hashes.add(digest)
        if row["arm"] == "edit":
            parent = by_id[f"{row['pair']}-draft"]
            if row["parent"] != parent["id"] or row["parentSha256"] != parent["sha256"]:
                raise ValueError(f"Broken lineage for {row['id']}")
    random.Random(1750).shuffle(records)
    return protocol, corpus, sha(data), records


def run_detector(detector, weights, records):
    import numpy as np
    import onnxruntime as ort
    from tokenizers import Tokenizer

    folder = weights / detector["directory"]
    graph = folder / Path(detector["weights"]).name
    tokenizer_path = folder / "tokenizer.json"
    config = folder / "config.json"
    result = {"detector": detector["id"], "assets": {}, "observations": []}
    try:
        for asset in (graph, tokenizer_path, config):
            result["assets"][asset.name] = file_sha(asset)
        config_labels = json.loads(config.read_text())["id2label"]
        labels = [config_labels[str(index)] for index in range(2)]
        if set(labels) != {detector["ai"], detector["human"]}:
            raise ValueError(f"Unexpected native labels {labels!r}")
        tokenizer = Tokenizer.from_file(str(tokenizer_path))
        tokenizer.no_truncation()
        tokenizer.no_padding()
        settings = ort.SessionOptions()
        settings.intra_op_num_threads = 4
        settings.inter_op_num_threads = 1
        model = ort.InferenceSession(str(graph), sess_options=settings, providers=["CPUExecutionProvider"])
        input_names = {entry.name for entry in model.get_inputs()}
    except (OSError, RuntimeError, KeyError, ValueError) as error:
        result["observations"] = [
            {"id": row["id"], "status": "failed", "detail": str(error)}
            for row in records
        ]
        return result

    for row in records:
        entry = {"id": row["id"], "status": "failed"}
        result["observations"].append(entry)
        started = time.perf_counter()
        encoded = tokenizer.encode(row["text"])
        entry["tokens"] = len(encoded.ids)
        if entry["tokens"] > 512:
            entry.update(status="unsupported", detail="Exceeds 512 tokens; no truncation applied")
            continue
        options = {
            "input_ids": np.asarray([encoded.ids], dtype=np.int64),
            "attention_mask": np.asarray([encoded.attention_mask], dtype=np.int64),
            "token_type_ids": np.asarray([encoded.type_ids], dtype=np.int64),
        }
        try:
            logits = model.run(["logits"], {key: options[key] for key in input_names})[0][0]
            if len(logits) != 2 or not np.isfinite(logits).all():
                raise ValueError("Unexpected model output")
            weights = np.exp(logits - np.max(logits))
            label = labels[int(np.argmax(logits))]
            entry.update(
                status="scored",
                nativeLabel=label,
                label="ai" if label == detector["ai"] else "human",
                aiScore=round(float(weights[labels.index(detector["ai"])] / weights.sum()), 8),
            )
        except Exception as error:
            entry["detail"] = str(error)
        entry["elapsedMs"] = round(1000 * (time.perf_counter() - started), 2)
    return result


def summaries(corpus, results):
    records = {row["id"]: row for row in corpus["records"]}
    for result in results:
        by_id = {item["id"]: item for item in result["observations"]}
        counts = {arm: dict(human=0, ai=0, failed=0, unsupported=0) for arm in ("human", "draft", "edit")}
        transitions = {name: 0 for name in ("ai-to-human", "human-to-ai", "unchanged", "incomplete")}
        for item in result["observations"]:
            counts[records[item["id"]]["arm"]][item.get("label", item["status"])] += 1
        for original in corpus["records"]:
            if original["arm"] == "draft":
                before = by_id[original["id"]].get("label")
                after = by_id[f"{original['pair']}-edit"].get("label")
                key = "incomplete" if None in (before, after) else "unchanged" if before == after else f"{before}-to-{after}"
                transitions[key] += 1
        result.update(counts=counts, paired=transitions)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("corpus", type=Path)
    parser.add_argument("weights", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--source", required=True, help="Full Git revision of the frozen protocol")
    args = parser.parse_args()
    if not re.fullmatch("[0-9a-f]{40}", args.source):
        raise ValueError("Supply a full Git revision")
    protocol, corpus, digest, records = inputs(args.corpus)
    from importlib.metadata import version

    with args.output.open("x") as output:
        results = [run_detector(detector, args.weights, records) for detector in protocol["detectors"]]
        summaries(corpus, results)
        report = {
            "schema": "composer/authorship-results/1",
            "edition": protocol["edition"],
            "study": protocol["study"],
            "split": "development",
            "source": args.source,
            "protocolSha256": file_sha(PROTOCOL),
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
            "results": results,
        }
        json.dump(report, output, indent=2)
        output.write("\n")


if __name__ == "__main__":
    main()
