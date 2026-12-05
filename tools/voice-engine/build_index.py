#!/usr/bin/env python3
"""Build a compact FTS5 voice index from X, LinkedIn and seed human writing."""

from __future__ import annotations

import argparse
import json
import re
import sqlite3
from pathlib import Path

SCHEMA = """
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS passages (
    id INTEGER PRIMARY KEY,
    source TEXT NOT NULL,
    kind TEXT NOT NULL,
    date TEXT,
    title TEXT,
    text TEXT NOT NULL,
    url TEXT
);
CREATE VIRTUAL TABLE IF NOT EXISTS passages_fts USING fts5(
    text,
    content='passages',
    content_rowid='id',
    tokenize='unicode61'
);
"""


def chunks(text: str, max_words: int = 220) -> list[str]:
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    out = []
    for paragraph in paragraphs:
        words = paragraph.split()
        if len(words) <= max_words:
            out.append(paragraph)
            continue
        for start in range(0, len(words), max_words):
            out.append(" ".join(words[start : start + max_words]))
    return out


def insert(conn: sqlite3.Connection, source: str, kind: str, date: str | None, text: str, url: str | None, title: str | None = None) -> None:
    text = " ".join(text.split())
    if len(text) < 20:
        return
    conn.execute(
        "INSERT INTO passages(source, kind, date, title, text, url) VALUES (?, ?, ?, ?, ?, ?)",
        (source, kind, date, title, text, url),
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--x", required=True, help="x.jsonl")
    parser.add_argument("--linkedin", required=True, help="linkedin.jsonl")
    parser.add_argument("--chatgpt", help="chatgpt.jsonl")
    parser.add_argument("--youtube", help="youtube.jsonl")
    parser.add_argument("--seed", action="append", default=[], help="Seed text file (repeatable)")
    parser.add_argument("--out", default="voice.sqlite3")
    args = parser.parse_args()

    out = Path(args.out)
    if out.exists():
        out.unlink()

    conn = sqlite3.connect(out)
    conn.executescript(SCHEMA)

    sources = [(Path(args.x), "x"), (Path(args.linkedin), "linkedin")]
    if args.chatgpt:
        sources.append((Path(args.chatgpt), "chatgpt"))
    for path, source in sources:
        count = 0
        with path.open(encoding="utf-8") as handle:
            for line in handle:
                record = json.loads(line)
                insert(conn, source, record.get("kind", ""), record.get("date"), record["text"], record.get("url"))
                count += 1
        print(f"{source}: {count} records")

    if args.youtube:
        count = 0
        with Path(args.youtube).open(encoding="utf-8") as handle:
            for line in handle:
                record = json.loads(line)
                insert(conn, "youtube", record.get("kind", ""), record.get("date"), record["text"], record.get("url"), record.get("title"))
                count += 1
        print(f"youtube: {count} records")

    for raw in args.seed:
        path = Path(raw)
        text = path.read_text(encoding="utf-8", errors="replace")
        for chunk in chunks(text):
            insert(conn, "seed", path.stem, None, chunk, str(path))

    conn.commit()
    conn.execute("INSERT INTO passages_fts(rowid, text) SELECT id, text FROM passages")
    conn.commit()

    total = conn.execute("SELECT count(*) FROM passages").fetchone()[0]
    print(f"indexed {total} passages in {out} ({out.stat().st_size / 1e6:.1f} MB)")
    conn.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
