#!/usr/bin/env python3
"""Attach short, owner-only X post excerpts from the same verified archive."""

import argparse
import importlib.util
import json
import os
import re
import sys
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive_tools", type=Path)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()

    spec = importlib.util.spec_from_file_location("following_snapshot", Path(__file__).with_name("private-social-snapshot.py"))
    source = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(source)
    sys.path.insert(0, str(args.archive_tools.resolve()))
    from archive_source import ArchivedZips, archive_manifest

    snapshot = json.loads(args.snapshot.read_text(encoding="utf-8"))
    item = next((entry for entry in archive_manifest(args.archive_tools)
                 if entry["object_key"].startswith("raw/x/") and entry["sha256"] == snapshot["sourceSha"]), None)
    if item is None:
        raise ValueError("The snapshot does not match a verified X archive.")
    needed = {example["id"] for account in snapshot["accounts"] for example in account["examples"]}
    evidence = {}
    with ArchivedZips().open(item, verify_local=True) as archive:
        for name in sorted(member for member in archive.namelist() if source.TWEETS.fullmatch(member)):
            for ordinal, tweet in enumerate(source.ytd(archive, name, "tweet")):
                identifier = source.x_id(tweet.get("id_str") or tweet.get("id"))
                if identifier not in needed or identifier in evidence:
                    continue
                text = re.sub(r"\s+", " ", tweet.get("full_text", "")).strip()
                if text:
                    excerpt = text if len(text) <= 220 else text[:219].rstrip() + "…"
                    evidence[identifier] = {"excerpt": excerpt, "member": name, "ordinal": ordinal}
    for account in snapshot["accounts"]:
        for example in account["examples"]:
            example.update(evidence.get(example["id"], {}))

    os.umask(0o077)
    with args.output.open("x", encoding="utf-8") as stream:
        json.dump(snapshot, stream, ensure_ascii=False, separators=(",", ":"))
    print(json.dumps({
        "joinedPosts": len(evidence), "requestedPosts": len(needed),
        "accountsWithExcerpts": sum(any("excerpt" in example for example in account["examples"]) for account in snapshot["accounts"]),
        "bytes": args.output.stat().st_size,
    }))


if __name__ == "__main__":
    main()
