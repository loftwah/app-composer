"""Audit sealed score receipts in memory. Never open source text or load a model."""
import hashlib
import json
import math
from pathlib import Path
import struct
import sys

ARMS = ("base", "genuine", "synthetic", "mixed", "retrieval_assisted")
SPLITS = {"genuine_holdout": 120, "novel": 24}


def require(ok):
    if not ok:
        raise ValueError("Receipt integrity check failed")


def paired(probabilities, labels, threshold, baseline):
    """One correction changes one binary choice. Rank ties get half credit."""
    require(len(labels) == len(probabilities) == len(baseline) and 0 <= threshold <= 1)
    buckets = {"A": [], "B": []}
    for pair, label in zip(probabilities, labels):
        require(label in buckets and set(pair) == set(buckets))
        require(all(0 <= p <= 1 for p in pair.values()) and abs(sum(pair.values()) - 1) < 1e-6)
        buckets[label].append(pair["A"])
    require(len(buckets["A"]) == len(buckets["B"]) > 0)
    scores = [(a > b) + .5 * (a == b) for a in buckets["A"] for b in buckets["B"]]
    votes = ["A" if p["A"] >= threshold else "B" for p in probabilities]
    return {
        "standaloneMisses": sum(v == "B" and label == "A" for v, label in zip(votes, labels)),
        "replyMisses": sum(v == "A" and label == "B" for v, label in zip(votes, labels)),
        "fixed": sum(v == label != b for v, label, b in zip(votes, labels, baseline)),
        "broke": sum(v != label == b for v, label, b in zip(votes, labels, baseline)),
        "rankAuc": round(sum(scores) / len(scores), 4),
    }


def tensor_bytes(content):
    """Read only safetensors metadata. This measures the tensor payload, never peak RAM."""
    n = struct.unpack("<Q", content[:8])[0]
    require(0 < n <= 2**20)
    metadata = json.loads(content[8:8+n])
    widths = {"F16": 2, "BF16": 2, "F32": 4}
    offsets = []
    for key, spec in metadata.items():
        if key == "__metadata__":
            continue
        low, high = spec["data_offsets"]
        require(high > low >= 0 and high - low == widths[spec["dtype"]] * math.prod(spec["shape"]))
        offsets.append((low, high))
    cursor = 0
    for low, high in sorted(offsets):
        require(low == cursor)
        cursor = high
    require(cursor == len(content) - 8 - n and cursor > 0)
    return cursor


def audit(folder):
    folder = folder.resolve(strict=True)
    require(not (folder.stat().st_mode & 0o077))
    require(not any((p / ".git").exists() for p in (folder, *folder.parents)))

    def read(name):
        path = folder / name
        require(path.resolve(strict=True) == path and path.is_file() and path.stat().st_size <= 16 << 20)
        return path.read_bytes()

    manifest = json.loads(read("run-manifest.json"))
    require(manifest["version"] == "2026-12-05-v1")

    def sealed(name):
        data = read(name)
        expected = manifest["artifacts"][name]
        require(len(data) == expected["bytes"] and hashlib.sha256(data).hexdigest() == expected["sha256"])
        return data

    settings = json.loads(sealed("student-training.json"))
    result = {"weights": {}, "providerFeesAUD": manifest["providerFeesAUD"]}
    for arm in ("genuine", "synthetic", "mixed"):
        record = settings["arms"][arm]
        require(record["rows"] == 120 and record["labels"] == {"A": 60, "B": 60})
        prefix = "student-" + arm + "/adapter/"
        checkpoint = sealed(prefix + "adapters.safetensors")
        require(checkpoint == sealed(prefix + "0000074_adapters.safetensors"))
        result["weights"][arm] = {"fileBytes": len(checkpoint), "tensorBytes": tensor_bytes(checkpoint),
                                  "trainSeconds": record["wallSeconds"]}

    summary = json.loads(sealed("student-eval-evaluation2.json"))
    rows = [json.loads(line) for line in sealed("student-predictions-evaluation2.jsonl").splitlines()]
    require(len(rows) == sum(SPLITS.values()) == len(set(row["id"] for row in rows)))
    thresholds = summary["thresholds"]
    for split, count in SPLITS.items():
        selected = [row for row in rows if row["split"] == split]
        require(len(selected) == count)
        labels = [row["label"] for row in selected]
        base = ["A" if r["predictions"]["base"]["A"] >= thresholds["base"] else "B" for r in selected]
        result[split] = {}
        for arm in ARMS:
            items = [row["predictions"][arm] for row in selected]
            scores = paired(items, labels, thresholds[arm], base)
            recorded = summary["metrics"][arm][split]
            require(recorded["n"] == count and recorded["correct"] == count - scores["standaloneMisses"] - scores["replyMisses"])
            for label, metric in [("A", "standaloneMisses"), ("B", "replyMisses")]:
                require(recorded["byLabel"][label] == {"n": count // 2, "correct": count // 2 - scores[metric]})
            result[split][arm] = scores
    return result


if __name__ == "__main__":
    try:
        print(json.dumps(audit(Path(sys.argv[1])), indent=2))
    except Exception:
        sys.exit("Unable to verify the private routing receipt.")
