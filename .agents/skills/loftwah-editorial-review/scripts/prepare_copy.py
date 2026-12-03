#!/usr/bin/env python3
"""Write exact reader prose, an RTF transport and a local input receipt."""
import argparse
import hashlib
from html import unescape
import json
from pathlib import Path
import re


def markdown_prose(markdown):
    without_code = re.sub(
        r"(?ms)^[ \t]*(```+|~~~+)[^\n]*\n.*?^[ \t]*\1[ \t]*$",
        "",
        markdown,
    )
    without_comments = re.sub(r"<!--.*?-->", "", without_code, flags=re.S)
    without_references = re.sub(
        r"(?m)^\s*\[[^\]]+\]:\s*https?://.*$", "", without_comments
    )
    text = re.sub(r"!?\[([^\]]+)\]\([^\n)]*\)", r"\1", without_references)
    text = re.sub(r"\[([^\]\n]+)\]\[[^\]\n]*\]", r"\1", text)
    text = re.sub(r"<[^>\n]+>|https?://[^\s>]+", "", text)
    text = re.sub(r"(?m)^\s*\|?[ :|-]{3,}\|?\s*$", "", text)
    text = re.sub(r"(?m)^\s{0,3}(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?)", "", text)
    text = text.replace("**", "").replace("`", "").replace("|", "  ")
    return unescape(re.sub(r"\n[ \t]*\n(?:[ \t]*\n)+", "\n\n", text)).strip()


def rtf_text(text):
    pieces = []
    for character in text:
        if character == "\n":
            pieces.append("\\par\n")
        elif character in "\\{}":
            pieces.append("\\" + character)
        elif character.isascii():
            pieces.append(character)
        else:
            units = character.encode("utf-16-le")
            for i in range(0, len(units), 2):
                value = int.from_bytes(units[i:i + 2], "little", signed=True)
                pieces.append(f"\\u{value}?")
    return "{\\rtf1\\ansi\\uc1 " + "".join(pieces) + "}\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Markdown or already extracted plain text")
    parser.add_argument("output", type=Path, help="New directory for the three output files")
    args = parser.parse_args()
    source = args.source.read_text(encoding="utf-8")
    text = markdown_prose(source) if args.source.suffix.lower() in {".md", ".markdown"} else source.strip()
    args.output.mkdir()
    stem = args.source.stem
    (args.output / f"{stem}.txt").write_text(text, encoding="utf-8")
    (args.output / f"{stem}.rtf").write_text(rtf_text(text), encoding="ascii")
    receipt = {
        "source": str(args.source),
        "words": len(text.split()),
        "sha256": hashlib.sha256(text.encode()).hexdigest(),
    }
    (args.output / "input.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print(json.dumps(receipt))


if __name__ == "__main__":
    main()
