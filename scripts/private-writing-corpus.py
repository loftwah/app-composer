#!/usr/bin/env python3
"""Lossless ChatGPT user-record export from the existing private archive."""

import argparse
from collections import Counter
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile


SHARD = re.compile(r"(?:.*/)?conversations(?:-\d+)?\.json")
EXPORT_VERSION = 1


def file_sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def source_class(message):
    content = message.get("content") or {}
    parts = content.get("parts") or []
    strings = [part for part in parts if isinstance(part, str)]
    text = "\n".join(strings)
    if "<environment_context>" in text or "# AGENTS.md instructions" in text:
        return "wrapper-or-mixed"
    if any(re.search(r"(?im)^\s*(?:assistant:|chatgpt said|> |subagent task:)", part) for part in strings):
        return "quoted-or-mixed"
    if any(not isinstance(part, str) for part in parts) or not strings:
        return "structured-or-nontext"
    return "attribution-unverified"


def write_export(archive, item, stage):
    shards = []
    classifications = Counter()
    first = last = None
    duplicates = 0
    seen = set()
    conversations = 0
    members = sorted(name for name in archive.namelist() if SHARD.fullmatch(name))
    if not members:
        raise ValueError("The ChatGPT archive contains no recognised conversation shards")
    for index, member in enumerate(members, 1):
        raw = archive.read(member)
        document = json.loads(raw)
        if isinstance(document, dict):
            document = [document]
        filename = f"{index:04}.jsonl.gz"
        rows = 0
        with (stage / filename).open("wb") as target, gzip.GzipFile(
            filename="", fileobj=target, mode="wb", compresslevel=4, mtime=0
        ) as stream:
            for offset, conversation in enumerate(document):
                conversations += 1
                cid = conversation.get("conversation_id") or conversation.get("id")
                for node_id, node in (conversation.get("mapping") or {}).items():
                    message = (node or {}).get("message") or {}
                    if (message.get("author") or {}).get("role") != "user":
                        continue
                    # Keep different branch nodes and edited content. Remove identical
                    # representations of the same source occurrence across shards.
                    content_bytes = json.dumps(message, ensure_ascii=False, sort_keys=True).encode()
                    signature = hashlib.sha256(content_bytes).hexdigest()
                    identity = (cid, node_id, signature)
                    if cid and identity in seen:
                        duplicates += 1
                        continue
                    seen.add(identity)
                    classification = source_class(message)
                    classifications[classification] += 1
                    stamp = message.get("create_time")
                    if isinstance(stamp, (int, float)):
                        first = stamp if first is None else min(stamp, first)
                        last = stamp if last is None else max(stamp, last)
                    record = {
                        "conversation": cid, "node": node_id, "parent": node.get("parent"),
                        "children": node.get("children"), "currentNode": conversation.get("current_node"),
                        "ordinal": offset, "class": classification, "messageSha256": signature,
                        "message": message,
                    }
                    stream.write(json.dumps(record, ensure_ascii=False, separators=(",", ":")).encode() + b"\n")
                    rows += 1
        digest = file_sha256(stage / filename)
        shards.append({
            "member": member, "memberSha256": hashlib.sha256(raw).hexdigest(),
            "file": filename, "bytes": (stage / filename).stat().st_size,
            "sha256": digest, "rows": rows,
        })
    return {
        "schema": EXPORT_VERSION, "source": item["object_key"], "sourceSha256": item["sha256"],
        "conversations": conversations, "records": sum(classifications.values()),
        "classes": dict(classifications), "duplicates": duplicates,
        "userTimeStart": first, "userTimeEnd": last, "shards": shards,
    }


def find_records(version, query, offset, limit):
    manifest = json.loads((version / "manifest.json").read_text())
    needle = query.casefold()
    if not needle.strip() or offset < 0 or limit < 1:
        raise ValueError("Enter a phrase, non-negative offset and positive result count")
    results = []
    matches = 0
    for shard in manifest["shards"]:
        with gzip.open(version / shard["file"], "rt", encoding="utf-8") as stream:
            for line in stream:
                record = json.loads(line)
                message = record["message"]
                parts = (message.get("content") or {}).get("parts") or []
                matching = next((part for part in parts if isinstance(part, str) and needle in part.casefold()), None)
                if matching is None:
                    continue
                matches += 1
                if offset < matches <= offset + limit:
                    start = next((match.start() for match in re.finditer(re.escape(query), matching, re.I)), 0)
                    results.append({
                        "excerpt": matching[max(0, start - 90):start + len(query) + 180],
                        "class": record["class"], "member": shard["member"], "ordinal": record["ordinal"],
                        "conversation": record["conversation"], "node": record["node"], "parent": record["parent"],
                        "messageSha256": record["messageSha256"], "created": message.get("create_time"),
                    })
    return {"matches": matches, "offset": offset, "sourceSha256": manifest["sourceSha256"], "results": results}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive_tools", type=Path, help="Existing private archive directory")
    parser.add_argument("output", type=Path, help="Parent folder for the private versioned derivative")
    parser.add_argument("--find", help="Search the local derivative for an exact phrase")
    parser.add_argument("--offset", type=int, default=0, help="Skip this many matching records")
    parser.add_argument("--limit", type=int, default=12, help="Number of excerpts per results page")
    args = parser.parse_args()
    sys.path.insert(0, str(args.archive_tools.resolve()))
    from archive_source import ArchivedZips, archive_manifest

    candidates = [entry for entry in archive_manifest(args.archive_tools) if entry["object_key"].startswith("raw/chatgpt/")]
    item = max(candidates, key=lambda entry: entry["object_key"])
    os.umask(0o077)
    args.output.mkdir(mode=0o700, parents=True, exist_ok=True)
    version = args.output / f"v{EXPORT_VERSION}-{item['sha256'][:16]}"
    if args.find is not None:
        print(json.dumps(find_records(version, args.find, args.offset, args.limit), ensure_ascii=False))
        return
    if version.is_dir():
        manifest = json.loads((version / "manifest.json").read_text())
        for chunk in manifest["shards"]:
            if file_sha256(version / chunk["file"]) != chunk["sha256"]:
                raise ValueError("The retained writing export did not match its manifest")
    else:
        stage = Path(tempfile.mkdtemp(prefix=".writing-", dir=args.output))
        try:
            with ArchivedZips(force_remote=True).open(item) as archive:
                manifest = write_export(archive, item, stage)
            (stage / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
            stage.rename(version)
        finally:
            if stage.is_dir():
                shutil.rmtree(stage)
    print(json.dumps({key: manifest[key] for key in (
        "conversations", "records", "classes", "duplicates", "userTimeStart", "userTimeEnd"
    )} | {"shards": len(manifest["shards"])}))


if __name__ == "__main__":
    main()
