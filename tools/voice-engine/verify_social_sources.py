#!/usr/bin/env python3
"""Check a selected X JSONL pack against a separate archive extraction."""

import argparse
from collections import Counter
from datetime import date, datetime
from hashlib import sha256
import json
from pathlib import Path
import re


STATUS_URL = re.compile(r"https://(?:x|twitter)\.com/[A-Za-z0-9_]+/status/([0-9]+)")


def dated_text(record):
    stamp = record["date"]
    day = date.fromisoformat(stamp) if len(stamp) == 10 else datetime.fromisoformat(stamp).date()
    return day, " ".join(record["text"].split())


def read_rows(path, digest):
    with path.open("rb") as handle:
        for number, line in enumerate(handle, 1):
            digest.update(line)
            if not line.strip():
                continue
            try:
                record = json.loads(line)
                if not isinstance(record, dict):
                    raise ValueError
            except (UnicodeError, ValueError):
                raise ValueError(f"Invalid JSON object on line {number}") from None
            yield number, record


def verify(selection, archive):
    if selection.samefile(archive):
        raise ValueError("Choose a separate archive extraction")
    selection_digest, archive_digest = sha256(), sha256()
    selected = {}
    for number, record in read_rows(selection, selection_digest):
        try:
            url = record["url"]
            day, text = dated_text(record)
            status = STATUS_URL.fullmatch(url)
            if not status or not text or status[1] in selected:
                raise ValueError
        except (AttributeError, KeyError, TypeError, ValueError):
            raise ValueError(f"Invalid or repeated selection on line {number}") from None
        selected[status[1]] = (number, url, day, text)
    if not selected:
        raise ValueError("The selection is empty")

    counts = Counter()
    matches = Counter()
    failures = {}
    for number, record in read_rows(archive, archive_digest):
        try:
            archive_id = str(record["id"]).removeprefix("x-")
            kind, url = record["kind"], record["url"]
            if (record["source"] != "x" or not archive_id.isascii() or not archive_id.isdigit()
                    or kind not in {"post", "reply", "repost", "quote"}):
                raise ValueError
            day, text = dated_text(record)
        except (AttributeError, KeyError, TypeError, ValueError):
            raise ValueError(f"Invalid X archive record on line {number}") from None
        counts[kind] += 1
        status = STATUS_URL.fullmatch(url) if isinstance(url, str) else None
        status_id = status[1] if status else archive_id
        if status_id not in selected:
            continue
        line, expected_url, expected_date, expected_text = selected[status_id]
        matches[status_id] += 1
        if matches[status_id] > 1:
            failures[line] = "ambiguous_archive_permalink"
        elif status_id != archive_id or url != expected_url:
            failures[line] = "archive_permalink_or_id_mismatch"
        elif kind != "post":
            failures[line] = "not_a_standalone_post"
        elif day != expected_date or text != expected_text:
            failures[line] = "date_or_text_mismatch"

    for status_id, (line, _, _, _) in selected.items():
        if status_id not in matches:
            failures[line] = "missing_from_archive"
    return {
        "selected": len(selected),
        "matched": len(selected) - len(failures),
        "archive_by_kind": dict(counts),
        "selection_sha256": selection_digest.hexdigest(),
        "archive_sha256": archive_digest.hexdigest(),
        "failures": [{"selection_line": line, "reason": failures[line]} for line in sorted(failures)],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("selection", type=Path, help="Selected posts JSONL with date, text and URL")
    parser.add_argument("archive", type=Path, help="X archive extraction JSONL")
    args = parser.parse_args()
    try:
        result = verify(args.selection, args.archive)
    except (OSError, ValueError) as error:
        parser.exit(2, f"{error}\n")
    print(json.dumps(result, indent=2))
    return 1 if result["failures"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
