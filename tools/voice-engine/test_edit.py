#!/usr/bin/env python3
"""Tests for the cut-only voice edit and the fact gate."""
from __future__ import annotations

from pathlib import Path

from edit import gates, select, sentences

FIX = Path(__file__).resolve().parent / "tests/fixtures"
SOURCE = sentences((FIX / "nine-publishing-source.txt").read_text(encoding="utf-8"))
CORRUPT = sentences((FIX / "nine-publishing-corrupt.txt").read_text(encoding="utf-8"))
BRIEF = (
    "Cut to 250 words for a LinkedIn post. Keep the facts about the technical test, "
    "Golang, the mux library, the bash script that tested the function, the hour it took, "
    "and the database I would add with more time."
)
REQUIRE = ["Nine Publishing", "Golang", "bash", "test the function", "hour", "database"]
FORBID = ["Dean's Nine Publishing", "populated a database"]


def run_cut(target: int, require: list[str] | None = None) -> tuple[str, dict]:
    kept, _ = select(SOURCE, BRIEF, target)
    output = [SOURCE[i] for i in kept]
    return " ".join(output), gates(SOURCE, output, target, require or REQUIRE, FORBID)


def main() -> None:
    text, result = run_cut(250)
    assert result["pass"], result
    assert 200 <= result["word_count"] <= 400, result
    assert result["exact_source_share"] == 1.0, result
    assert "Nine Publishing" in text
    assert "Dean's Nine Publishing" not in text
    assert "populated a database" not in text
    assert "test the function" in text
    assert "database" in text
    print(f"PASS  cut-only edit: {result['word_count']} words, {result['exact_source_share']:.0%} exact source")

    short_text, short = run_cut(100, ["Nine Publishing"])
    assert short["pass"], short
    assert "Nine Publishing" in short_text
    print(f"PASS  short cut: {short['word_count']} words")

    check = gates(SOURCE, CORRUPT, 250, REQUIRE, FORBID)
    assert not check["pass"], check
    assert any("dean" in e for e in check["new_entities"]), check
    assert "populated a database" in check["forbidden_found"], check
    assert "test the function" in check["required_missing"], check
    assert check["exact_source_share"] == 0.0, check
    print("PASS  corrupt draft rejected: new entity, missing fact, forbidden phrase, 0% source")


if __name__ == "__main__":
    main()
