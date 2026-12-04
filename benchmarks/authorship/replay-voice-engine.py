#!/usr/bin/env python3
"""Compare saved Voice Engine drafts, source lists and Pangram responses locally."""

import argparse
from contextlib import closing
import hashlib
import json
from pathlib import Path
import sqlite3
from statistics import median


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def replay(runs, corpus):
    results = []
    for path in sorted(runs.glob("*/draft.md")):
        draft = path.read_text(encoding="utf-8").strip()
        sources = load(path.with_name("sources.json"))
        scan = load(path.with_name("scan.json"))
        indexed = [
            corpus.execute("SELECT text FROM passages WHERE id = ?", (source["id"],)).fetchone()
            for source in sources
        ]
        results.append({
            "run": path.parent.name,
            "draft_sha256": hashlib.sha256(draft.encode()).hexdigest(),
            "words": len(draft.split()),
            "matches_saved_sources": draft == "\n\n".join(source["text"].strip() for source in sources),
            "matches_indexed_sources": (
                all(row is not None for row in indexed)
                and draft == "\n\n".join(row[0] for row in indexed)
            ),
            "scan_matches_after_whitespace_normalisation": draft.split() == scan["text"].split(),
            "version": scan["version"],
            "verdict": scan["prediction_short"],
            "fraction_ai": scan["fraction_ai"],
            "fraction_ai_assisted": scan["fraction_ai_assisted"],
        })
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("runs", type=Path)
    parser.add_argument("corpus", type=Path)
    parser.add_argument("--details", action="store_true", help="include per-run metadata, with no excerpts")
    args = parser.parse_args()
    with closing(sqlite3.connect(f"{args.corpus.resolve().as_uri()}?mode=ro", uri=True)) as corpus:
        rows = replay(args.runs, corpus)
    if not rows:
        parser.error("no saved drafts were found")

    counts = {
        "runs": len(rows),
        "unique_drafts": len({row["draft_sha256"] for row in rows}),
        "median_words": median(row["words"] for row in rows),
        "exact_saved_sources": sum(row["matches_saved_sources"] for row in rows),
        "exact_indexed_sources": sum(row["matches_indexed_sources"] for row in rows),
        "matching_scan_inputs_after_whitespace_normalisation": sum(
            row["scan_matches_after_whitespace_normalisation"] for row in rows
        ),
        "words_under_50": sum(row["words"] < 50 for row in rows),
        "versions": sorted({row["version"] for row in rows}),
        "verdicts": {name: sum(row["verdict"] == name for row in rows)
                     for name in sorted({row["verdict"] for row in rows})},
    }
    print(json.dumps({"summary": counts, **({"runs": rows} if args.details else {})}, indent=2))


if __name__ == "__main__":
    main()
