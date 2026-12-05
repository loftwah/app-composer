#!/usr/bin/env python3
"""Build a clean spoken-only index from Dean's solo YouTube talks and seeds."""
from __future__ import annotations

import argparse
import json
import sqlite3
from pathlib import Path

SCHEMA = """
PRAGMA journal_mode = WAL;
CREATE TABLE passages (
    id INTEGER PRIMARY KEY,
    source TEXT NOT NULL,
    kind TEXT NOT NULL,
    date TEXT,
    title TEXT,
    text TEXT NOT NULL,
    url TEXT
);
CREATE VIRTUAL TABLE passages_fts USING fts5(
    text,
    content='passages',
    content_rowid='id',
    tokenize='unicode61'
);
"""


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--youtube", required=True)
    parser.add_argument("--seed", action="append", default=[])
    parser.add_argument("--out", default="voice-spoken.sqlite3")
    args = parser.parse_args()

    out = Path(args.out)
    if out.exists():
        out.unlink()
    conn = sqlite3.connect(out)
    conn.executescript(SCHEMA)

    count = 0
    with Path(args.youtube).open(encoding="utf-8") as fh:
        for line in fh:
            r = json.loads(line)
            if r.get("kind") != "solo":
                continue
            conn.execute(
                "INSERT INTO passages(source, kind, date, title, text, url) VALUES (?, ?, ?, ?, ?, ?)",
                ("youtube", "solo", r.get("date"), r.get("title"), r["text"], r.get("url")),
            )
            count += 1

    for raw in args.seed:
        path = Path(raw)
        text = " ".join(path.read_text(encoding="utf-8", errors="replace").split())
        if len(text) < 20:
            continue
        conn.execute(
            "INSERT INTO passages(source, kind, date, title, text, url) VALUES (?, ?, ?, ?, ?, ?)",
            ("seed", path.stem, None, path.stem, text, str(path)),
        )

    conn.execute("INSERT INTO passages_fts(rowid, text) SELECT id, text FROM passages")
    conn.commit()
    total = conn.execute("SELECT count(*) FROM passages").fetchone()[0]
    words = conn.execute("SELECT sum(length(text) - length(replace(text, ' ', '')) + 1) FROM passages").fetchone()[0]
    print(f"indexed {total} passages, about {words:,} words in {out} ({out.stat().st_size / 1e6:.1f} MB)")
    conn.close()


if __name__ == "__main__":
    main()
