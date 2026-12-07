#!/usr/bin/env python3
"""Classify the strongest delivery stage supported by a supplied release receipt."""
import argparse
import json
from pathlib import Path
import re

SHA = re.compile(r"[a-f0-9]{40}")


def release_stage(evidence):
    reviewed = evidence.get("reviewedRevision")
    if not isinstance(reviewed, str) or not SHA.fullmatch(reviewed):
        return "IN_PROGRESS"
    runtime_change = evidence.get("runtimeChange")
    if runtime_change is False and evidence.get("focusedCheckRevision") == reviewed:
        return "DOCS_TOOLING_DONE"
    if (runtime_change is True and evidence.get("liveRevision") == reviewed
            and evidence.get("affectedFlowRevision") == reviewed):
        return "PRODUCTION_VERIFIED"
    return "MERGED_TO_MAIN"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipt", type=Path)
    args = parser.parse_args()
    evidence = json.loads(args.receipt.read_text(encoding="utf-8"))
    if not isinstance(evidence, dict):
        parser.error("Expected a single release receipt object.")
    print(json.dumps({"stage": release_stage(evidence)}))


if __name__ == "__main__":
    main()
