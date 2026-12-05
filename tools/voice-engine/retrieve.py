#!/usr/bin/env python3
"""Query the local voice index."""

from __future__ import annotations

import argparse
import json
import re
import sqlite3
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_DB = HERE / "voice.sqlite3"


def fts_query(query: str) -> str:
    query = query.strip()
    if any(token in query for token in ['"', " OR ", " AND ", " NEAR ", "*"]):
        return query
    terms = [t for t in re.findall(r"[A-Za-z0-9’'-]+", query) if len(t) > 2]
    return " OR ".join(f'"{t}"' for t in terms) or '""'


def search(db: Path, query: str, limit: int = 20, source: str | None = None, kind: str | None = None):
    conn = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    sql = """
        SELECT p.id, p.source, p.kind, p.date, p.title, p.text, p.url, bm25(passages_fts) AS rank
        FROM passages_fts
        JOIN passages p ON p.id = passages_fts.rowid
        WHERE passages_fts MATCH ?
    """
    params: list = [fts_query(query)]
    if source:
        sql += " AND p.source = ?"
        params.append(source)
    if kind:
        sql += " AND p.kind = ?"
        params.append(kind)
    sql += " ORDER BY rank LIMIT ?"
    params.append(limit)
    rows = conn.execute(sql, params).fetchall()
    conn.close()
    return [
        {"id": r[0], "source": r[1], "kind": r[2], "date": r[3], "title": r[4], "text": r[5], "url": r[6], "rank": r[7]}
        for r in rows
    ]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("query")
    parser.add_argument("--db", default=str(DEFAULT_DB))
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--source")
    parser.add_argument("--kind")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    results = search(Path(args.db), args.query, args.limit, args.source, args.kind)
    if args.json:
        print(json.dumps(results, ensure_ascii=False, indent=2))
    else:
        for i, r in enumerate(results, 1):
            print(f"[{i}] {r['source']}/{r['kind']} {r['date'] or ''} rank={r['rank']:.2f}")
            print(f"    {r['text']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
