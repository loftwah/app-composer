#!/usr/bin/env python3
"""Assemble or verify a local draft using reviewed author excerpts."""

import argparse
import hashlib
import json
from pathlib import Path
import sys


def digest(data):
    return hashlib.sha256(data).hexdigest()


def required_text(value, label):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{label} requires text")
    return value.strip()


def assemble(manifest_bytes, root):
    manifest = json.loads(manifest_bytes)
    if not isinstance(manifest, dict) or not isinstance(manifest.get("beats"), list):
        raise ValueError("provide an ordered beats array")
    beats = manifest["beats"]
    if not beats:
        raise ValueError("provide at least one beat")

    parts, sources, gaps = [], [], []
    seen_names, seen_excerpts = set(), set()
    for beat in beats:
        if not isinstance(beat, dict):
            raise ValueError("each beat must be an object")
        name = required_text(beat.get("name"), "beat name")
        if name in seen_names:
            raise ValueError("beat names must be unique")
        seen_names.add(name)
        if "file" not in beat:
            gaps.append({"beat": name, "question": required_text(beat.get("question"), "gap question")})
            continue
        if beat.get("origin") != "author":
            raise ValueError("included excerpts must have reviewed author origin")
        reference = required_text(beat.get("reference"), "source reference")
        relative = Path(required_text(beat["file"], "excerpt path"))
        path = (root / relative).resolve()
        if relative.is_absolute() or not path.is_relative_to(root):
            raise ValueError("excerpt paths must stay inside the packet")
        original = path.read_bytes()
        original_hash = digest(original)
        if original_hash != beat.get("sha256"):
            raise ValueError("source bytes changed or the excerpt is missing its SHA-256")
        excerpt = original.decode("utf-8").strip()
        if not excerpt:
            raise ValueError("excerpts must contain text")
        if excerpt in seen_excerpts:
            raise ValueError("excerpts must be unique")
        seen_excerpts.add(excerpt)
        parts.append(excerpt)
        sources.append({
            "beat": name,
            "file": relative.as_posix(),
            "reference": reference,
            "origin": beat["origin"],
            "source_sha256": original_hash,
            "excerpt_sha256": digest(excerpt.encode("utf-8")),
        })

    draft = ("\n\n".join(parts) + "\n").encode("utf-8") if parts else b""
    receipt = {
        "schema": 1,
        "method": "assembly-from-declared-author-excerpts",
        "manifest_sha256": digest(manifest_bytes),
        "draft_sha256": digest(draft),
        "words": sum(len(part.split()) for part in parts),
        "beats_included": len(sources),
        "beats_requested": len(beats),
        "sources": sources,
        "gaps": gaps,
    }
    return draft, (json.dumps(receipt, indent=2, ensure_ascii=False) + "\n").encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("output", type=Path, help="new directory for local draft and receipt")
    parser.add_argument("--verify", action="store_true", help="check existing output against current packet")
    parser.add_argument(
        "--require-complete", action="store_true", help="require a reviewed author excerpt for every beat"
    )
    args = parser.parse_args()
    try:
        draft, receipt = assemble(args.manifest.read_bytes(), args.manifest.resolve().parent)
        parsed = json.loads(receipt)
        if args.require_complete and parsed["gaps"]:
            questions = "\n".join(f"- {gap['beat']}: {gap['question']}" for gap in parsed["gaps"])
            raise ValueError(f"author material is missing for {len(parsed['gaps'])} beat(s)\n{questions}")
        files = {"draft.txt": draft, "provenance.json": receipt}
        if args.verify:
            if any((args.output / name).read_bytes() != data for name, data in files.items()):
                raise ValueError("draft or receipt differs from the current packet")
            print("Verified draft and receipt against the packet.")
        else:
            args.output.mkdir(mode=0o700)
            for name, data in files.items():
                with (args.output / name).open("xb") as handle:
                    handle.write(data)
            print(f"Assembled {parsed['words']} words. {len(parsed['gaps'])} beat(s) need material.")
        if args.require_complete:
            print(f"Complete packet. Reviewed excerpts supply all {parsed['words']} assembled words.")
    except (OSError, ValueError) as error:
        print(f"Voice packet: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
