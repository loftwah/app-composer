#!/usr/bin/env python3
"""Lossless user-message exports from the private ChatGPT archive or local Codex sessions."""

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
LOCATOR = re.compile(r"([0-9]{4,}\.jsonl\.gz):([1-9][0-9]{0,7}):([0-9a-f]{64})")
EXPORT_VERSION = 1


def file_sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def message_parts(message):
    content = message.get("content") or {}
    if isinstance(content, list):
        return [part.get("text") if isinstance(part, dict) and part.get("type") == "input_text" else part
                for part in content]
    return (content.get("parts") or []) if isinstance(content, dict) else []


def source_class(message):
    parts = message_parts(message)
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
            for row, line in enumerate(stream, 1):
                record = json.loads(line)
                message = record["message"]
                parts = message_parts(message)
                matching = next((part for part in parts if isinstance(part, str) and needle in part.casefold()), None)
                if matching is None:
                    continue
                matches += 1
                if offset < matches <= offset + limit:
                    start = next((match.start() for match in re.finditer(re.escape(query), matching, re.I)), 0)
                    results.append({
                        "excerpt": matching[max(0, start - 90):start + len(query) + 180],
                        "locator": f"{shard['file']}:{row}:{record['messageSha256']}",
                        "class": record["class"], "member": shard["member"], "ordinal": record["ordinal"],
                        "conversation": record["conversation"], "node": record["node"], "parent": record["parent"],
                        "messageSha256": record["messageSha256"], "created": record.get("timestamp", message.get("create_time")),
                    })
    return {"matches": matches, "offset": offset, "sourceSha256": manifest["sourceSha256"], "results": results}


def read_record(version, locator):
    match = LOCATOR.fullmatch(locator)
    if not match:
        raise ValueError("Copy a record locator from the search result")
    file, row, message_sha256 = match.groups()
    row = int(row)
    manifest = json.loads((version / "manifest.json").read_text())
    shard = next((entry for entry in manifest["shards"] if entry["file"] == file), None)
    if shard is None or row > shard["rows"]:
        raise ValueError("That record is outside the retained version")
    path = version / file
    if file_sha256(path) != shard["sha256"]:
        raise ValueError("The retained shard did not match its manifest")
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        for position, line in enumerate(stream, 1):
            if position == row:
                record = json.loads(line)
                if record["messageSha256"] == message_sha256:
                    return {
                        "locator": locator, "sourceSha256": manifest["sourceSha256"],
                        "member": shard["member"], "memberSha256": shard["memberSha256"],
                        "record": record,
                    }
                break
    raise ValueError("That locator does not match a record in this version")


def codex_snapshot(root):
    sources = []
    for path in sorted(root.rglob("rollout-*.jsonl")):
        if not path.is_file() or path.is_symlink():
            continue
        stat = path.stat()
        sources.append((path.relative_to(root).as_posix(), stat.st_size, stat.st_mtime_ns))
    if not sources:
        raise ValueError("No local Codex session files were found")
    return sources


def write_codex_export(root, sources, stage):
    shards = []
    classifications = Counter()
    source_states = Counter()
    first = last = None
    for member, size, modified in sources:
        digest = hashlib.sha256()
        filename = f"{len(shards) + 1:04}.jsonl.gz"
        target = stage / filename
        conversation = None
        source_kind = "origin-unverified"
        file_classes = Counter()
        file_first = file_last = None
        malformed = 0
        try:
            source = (root / member).open("rb")
        except (FileNotFoundError, PermissionError):
            source_states["source-unavailable"] += 1
            continue
        with source, target.open("wb") as output, gzip.GzipFile(
            filename="", fileobj=output, mode="wb", compresslevel=4, mtime=0
        ) as stream:
            opened = os.fstat(source.fileno())
            remaining = size
            line_number = 0
            while remaining and (raw := source.readline(remaining)):
                line_number += 1
                remaining -= len(raw)
                digest.update(raw)
                if b'"session_meta"' not in raw and not (
                    b'"response_item"' in raw and b'"message"' in raw and b'"user"' in raw
                ):
                    continue
                try:
                    envelope = json.loads(raw)
                except ValueError:
                    malformed += 1
                    continue
                if not isinstance(envelope, dict) or not isinstance(payload := envelope.get("payload"), dict):
                    continue
                if envelope.get("type") == "session_meta":
                    if isinstance(payload.get("source"), dict) and "subagent" in payload["source"]:
                        source_kind = "subagent-excluded"
                        break
                    source_kind = "session"
                    conversation = payload.get("id")
                    continue
                if (envelope.get("type"), payload.get("type"), payload.get("role")) != ("response_item", "message", "user"):
                    continue
                classification = source_class(payload)
                stamp = envelope.get("timestamp")
                if isinstance(stamp, str):
                    file_first = stamp if file_first is None else min(stamp, file_first)
                    file_last = stamp if file_last is None else max(stamp, file_last)
                record = {
                    "conversation": conversation, "node": payload.get("id"), "parent": None,
                    "ordinal": line_number, "class": classification, "timestamp": stamp,
                    "messageSha256": hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest(),
                    "rawLineSha256": hashlib.sha256(raw).hexdigest(), "message": payload,
                }
                stream.write(json.dumps(record, separators=(",", ":")).encode() + b"\n")
                file_classes[classification] += 1
            closed = os.fstat(source.fileno())
            # Live sessions can append after discovery. Read and identify the
            # captured prefix. A rewrite/truncation needs a fresh snapshot.
            if opened.st_size < size or closed.st_size < size or (
                opened.st_size == size and (opened.st_mtime_ns != modified or closed.st_mtime_ns != modified)
                and closed.st_size == size
            ):
                raise ValueError("A local Codex session changed during export. Retry for a fresh snapshot.")
            if remaining and source_kind != "subagent-excluded":
                raise ValueError("A local Codex session ended before its captured size")
        source_states[source_kind] += 1
        source_states["unreadable-candidate-lines"] += malformed
        rows = sum(file_classes.values())
        if rows and source_kind != "subagent-excluded":
            classifications.update(file_classes)
            if file_first is not None:
                first = file_first if first is None else min(first, file_first)
                last = file_last if last is None else max(last, file_last)
            shards.append({
                "member": member, "memberSha256": digest.hexdigest(), "sourceBytes": size,
                "file": filename, "bytes": target.stat().st_size,
                "sha256": file_sha256(target), "rows": rows,
            })
        else:
            target.unlink()
    source_hash = hashlib.sha256(json.dumps(
        [(entry["member"], entry["memberSha256"]) for entry in shards], ensure_ascii=False
    ).encode()).hexdigest()
    return {
        "schema": EXPORT_VERSION, "source": "local-codex-sessions", "sourceSha256": source_hash,
        "sourceFiles": len(sources), "sourceCounts": dict(source_states),
        "conversations": len(shards), "records": sum(classifications.values()),
        "classes": dict(classifications), "duplicates": 0,
        "userTimeStart": first, "userTimeEnd": last, "shards": shards,
    }


def verify_retained(version):
    manifest = json.loads((version / "manifest.json").read_text())
    for chunk in manifest["shards"]:
        if file_sha256(version / chunk["file"]) != chunk["sha256"]:
            raise ValueError("The retained writing export did not match its manifest")
    return manifest


def codex_main(argv):
    parser = argparse.ArgumentParser(description="Collect local Codex user-message records into the private writing archive")
    parser.add_argument("sessions", type=Path, help="Local Codex session directory")
    parser.add_argument("output", type=Path, help="Parent folder for private writing corpus versions")
    parser.add_argument("--find", help="Search the captured version for an exact phrase")
    parser.add_argument("--version", help="Open an existing Codex version by its name")
    parser.add_argument("--offset", type=int, default=0)
    parser.add_argument("--limit", type=int, default=12)
    args = parser.parse_args(argv)
    os.umask(0o077)
    args.output.mkdir(mode=0o700, parents=True, exist_ok=True)
    if args.version:
        if not re.fullmatch(rf"codex-v{EXPORT_VERSION}-[a-f0-9]{{16}}", args.version):
            parser.error("Choose a retained Codex export version")
        version = args.output / args.version
        manifest = verify_retained(version)
    else:
        sources = codex_snapshot(args.sessions)
        snapshot_id = hashlib.sha256(json.dumps(sources, ensure_ascii=False).encode()).hexdigest()
        version = args.output / f"codex-v{EXPORT_VERSION}-{snapshot_id[:16]}"
        if version.is_dir():
            manifest = verify_retained(version)
        else:
            stage = Path(tempfile.mkdtemp(prefix=".writing-codex-", dir=args.output))
            try:
                manifest = write_codex_export(args.sessions, sources, stage)
                (stage / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
                try:
                    stage.rename(version)
                except OSError:
                    if not version.is_dir():
                        raise
                    manifest = verify_retained(version)
            finally:
                if stage.is_dir():
                    shutil.rmtree(stage)
    if args.find is not None:
        print(json.dumps(find_records(version, args.find, args.offset, args.limit)))
        return
    print(json.dumps({key: manifest[key] for key in (
        "sourceFiles", "sourceCounts", "conversations", "records", "classes", "userTimeStart", "userTimeEnd"
    )} | {"version": version.name}))


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "codex":
        return codex_main(sys.argv[2:])
    if len(sys.argv) > 1 and sys.argv[1] == "read":
        parser = argparse.ArgumentParser(description="Read one original record from a retained local writing export")
        parser.add_argument("version", type=Path, help="Retained export directory containing manifest.json")
        parser.add_argument("locator", help="Locator from a --find result")
        args = parser.parse_args(sys.argv[2:])
        try:
            record = read_record(args.version, args.locator)
        except (OSError, ValueError) as error:
            parser.error(str(error))
        print(json.dumps(record, ensure_ascii=False))
        return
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
        manifest = verify_retained(version)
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
