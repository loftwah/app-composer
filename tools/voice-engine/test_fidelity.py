#!/usr/bin/env python3
"""Tests for the fidelity dial and the quality proxy."""
from __future__ import annotations

from pathlib import Path

from edit import sentences
from fidelity import analyze, band, policy

FIX = Path(__file__).resolve().parent / "tests/fixtures"
DEAN = {s for s in (str(s) for s in sentences((FIX / "fidelity-dean.txt").read_text()))}
AI = {s for s in (str(s) for s in sentences((FIX / "fidelity-ai.txt").read_text()))}

# Use the same normalisation the tool uses.
from edit import normalize

DEAN = {normalize(s) for s in sentences((FIX / "fidelity-dean.txt").read_text())}
AI = {normalize(s) for s in sentences((FIX / "fidelity-ai.txt").read_text())}
FORMAL = {normalize(s) for s in sentences((FIX / "fidelity-formal.txt").read_text())}


def run(name: str, dial: float = 90) -> dict:
    draft = (FIX / name).read_text()
    return analyze(draft, DEAN, AI, dial)


def main() -> None:
    dean = run("fidelity-draft-dean.md")
    assert dean["fidelity"] == 100.0, dean
    assert dean["band"] == "Verbatim", dean
    assert dean["dial_pass"], dean
    assert dean["ai_share"] == 0.0, dean
    assert "Publish as Human" in dean["recommendation"], dean
    print(f"PASS  exact Dean draft: {dean['fidelity']}/100, quality {dean['quality']}/100")

    ai = run("fidelity-draft-ai.md")
    assert ai["fidelity"] == 0.0, ai
    assert ai["band"] == "Generated", ai
    assert ai["ai_share"] == 1.0, ai
    assert not ai["dial_pass"], ai
    assert "Do not publish as Human" in ai["recommendation"], ai
    assert any("stock AI" in flag for flag in ai["quality_flags"]), ai
    print(f"PASS  exact AI draft: {ai['fidelity']}/100, quality {ai['quality']}/100, labelled")

    mixed = run("fidelity-draft-mixed.md")
    assert 40 <= mixed["fidelity"] <= 60, mixed
    assert mixed["band"] == "Co-written", mixed
    assert not mixed["dial_pass"], mixed
    print(f"PASS  mixed draft: {mixed['fidelity']}/100, dial 90 rejected")

    formal = analyze((FIX / "fidelity-formal.txt").read_text(), FORMAL, set(), 90)
    assert formal["fidelity"] == 100.0, formal
    assert formal["register"] == "formal", formal
    assert not formal["voice_pass"], formal
    assert "receipt" in formal["recommendation"], formal
    allowed = analyze((FIX / "fidelity-formal.txt").read_text(), FORMAL, set(), 90, allow_formal=True)
    assert allowed["voice_pass"], allowed
    print(f"PASS  formal receipt: {formal['fidelity']}/100, register {formal['register']}, not voice")

    generated = run("fidelity-draft-generated.md")
    assert generated["fidelity"] == 0.0, generated
    assert generated["generated_share"] == 1.0, generated
    print("PASS  generated draft: 0/100, no Dean source")

    dean_text = (FIX / "fidelity-draft-dean.md").read_text()
    first = sentences(dean_text)[0]

    low = analyze(dean_text, DEAN, AI, 90, min_quality=101)
    assert not low["quality_floor_pass"], low
    assert not low["voice_pass"], low
    print("PASS  quality floor enforced: 101 rejects a 100-quality draft")

    missing = analyze(dean_text, DEAN, AI, 90, require=["definitely-not-there"])
    assert missing["required_missing"], missing
    assert not missing["voice_pass"], missing
    print("PASS  missing required term fails the verdict")

    key = normalize(first)
    overlap = analyze(first, {key: ["dean.txt"]}, {key: ["ai.txt"]}, 90)
    assert overlap["overlap_words"] > 0 and overlap["overlap_share"] == 1.0, overlap
    strict = analyze(first, {key: ["dean.txt"]}, {key: ["ai.txt"]}, 90, strict_overlap=True)
    assert not strict["voice_pass"], strict
    print("PASS  overlap reported; strict overlap rejects the sentence")

    duplicated = analyze(dean_text + " " + first, DEAN, AI, 90)
    assert duplicated["quality_metrics"]["duplicate_sentences"] >= 1, duplicated
    assert not duplicated["quality_pass"], duplicated
    assert not duplicated["voice_pass"], duplicated
    print("PASS  duplicate sentence fails the quality gate")

    assert policy(100)["label"] == "Verbatim"
    assert policy(90)["label"] == "Extractive"
    assert policy(70)["label"] == "Framed"
    assert policy(50)["label"] == "Co-written"
    assert policy(10)["label"] == "Generated"
    assert band(95) == "Extractive"
    assert band(70) == "Framed"
    assert band(50) == "Co-written"
    print("PASS  bands and policies")

    exact = run("fidelity-draft-ai.md", dial=0)
    assert exact["dial_pass"], exact
    print("PASS  dial 0 allows an AI draft, but never calls it Human")


if __name__ == "__main__":
    main()
