"""Build a private, read-only withdrawal report or seal a versioned run inventory."""
import argparse
import json
import os
from pathlib import Path
import re

from storage_preflight import now, sha256_file


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate(plan):
    require(isinstance(plan["issue"], int) and plan["issue"] > 0, "Missing issue")
    require(re.fullmatch(r"[0-9a-f]{40}", plan["revision"]), "Missing source revision")
    require(type(plan["costMicroAUD"]) is int and plan["costMicroAUD"] >= 0, "Invalid cost")
    require(plan["runId"] and plan["artifacts"], "Missing run identity or artifacts")
    known = set()
    for row in plan["artifacts"]:
        key = row["id"]
        require(isinstance(key, str) and key and key not in known, "Duplicate or empty identity")
        kind = row["kind"]
        require(kind in {"source", "model", "split", "result", "checkpoint", "export"}, "Unknown kind")
        require(isinstance(row["parents"], list) and set(row["parents"]) <= known,
                "References must point to earlier entries")
        require(row["parents"] or kind in {"source", "model"}, "Unlinked derivative")
        require(row["version"] and row["allowedUse"], "Missing version or permission")
        require(row["retention"] in {"local-only", "active", "archived"}, "Unknown retention")
        require(re.fullmatch(r"[0-9a-f]{64}", row["sha256"]), "Missing digest")
        if row["retention"] == "archived":
            proof = row["restore"]
            require(proof["ok"] is True and proof["remote"] is True and proof["bucket"] and proof["key"]
                    and proof["verified"]["ok"] is True
                    and proof["verified"]["sha256"] == row["sha256"], "Missing matching restore proof")
        known.add(key)


def withdrawal(plan, key):
    validate(plan)
    affected = set()
    for row in plan["artifacts"]:
        if row["id"] == key or affected.intersection(row["parents"]):
            affected.add(row["id"])
    require(key in affected, "Unknown source")
    return [r["id"] for r in plan["artifacts"] if r["id"] in affected]


def seal(directory, plan):
    validate(plan)
    root = directory.resolve(strict=True)
    require(not any((p / ".git").exists() for p in [root, *root.parents]), "Keep runs outside source control")
    require(root.stat().st_mode & 0o077 == 0, "Private directory required")
    receipt = root / "storage-receipt.json"
    require(not receipt.is_symlink(), "Receipt must be local")
    record = json.loads(receipt.read_text())
    require(record["runId"] == plan["runId"] and record["outcome"] == "completed", "Run mismatch")
    for row in plan["artifacts"]:
        path = (root / row["path"]).resolve(strict=True)
        path.relative_to(root)
        require(path.is_file() and path.stat().st_mode & 0o077 == 0, "Private file required")
        require(sha256_file(path) == row["sha256"], "Artifact changed")
    manifest = dict(plan, schema="private-run-inventory/v1", sealedAt=now(),
                    receiptSha256=sha256_file(receipt))
    target = root / "run-inventory.json"
    with open(target, "x", opener=lambda name, flags: os.open(name, flags, 0o600)) as out:
        json.dump(manifest, out, indent=2)
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--plan", type=Path)
    mode.add_argument("--withdrawal-impact")
    args = parser.parse_args()
    if args.plan:
        sealed = seal(args.directory, json.loads(args.plan.read_text()))
        print("Sealed", len(sealed["artifacts"]), "artifacts")
    else:
        inventory = json.loads((args.directory / "run-inventory.json").read_text())
        print(json.dumps(withdrawal(inventory, args.withdrawal_impact)))
