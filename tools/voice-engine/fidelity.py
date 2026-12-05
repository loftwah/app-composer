#!/usr/bin/env python3
"""Fidelity dial: how much of a draft is exactly Dean's text.

The dial is a policy (0-100). The score is a measurement. The quality proxy
is a warning, not a verdict. See FIDELITY.md in the voice system.

The key distinction is authorship, not just extraction:

- dean:      an exact sentence from a Dean-origin source
- ai:        an exact sentence from an AI-assisted source
- generated: a sentence that is in neither

A cut of an AI-assisted lesson can be 100% exact and still score 0 here.
That is the point.
"""
from __future__ import annotations

import argparse
import bisect
import json
import re
import statistics
from collections import Counter
from pathlib import Path

from edit import normalize, sentences

AI_CONNECTORS = (
    "moreover",
    "furthermore",
    "additionally",
    "in conclusion",
    "it is important to note",
    "delve",
    "landscape",
    "tapestry",
    "seamless",
    "robust",
    "leverage",
    "utilize",
    "facilitate",
    "underscore",
    "pivotal",
    "crucial",
    "comprehensive",
    "holistic",
    "nuanced",
    "multifaceted",
    "unlock",
    "streamline",
    "empower",
    "elevate",
)

FORMAL_MARKERS = (
    "please",
    "could you",
    "kindly",
    "regards",
    "apologies",
    "ticket",
    "invoice",
    "refund",
    "billing",
    "account",
    "confirm",
    "requesting",
    "thank you",
    "i am writing",
    "to whom it may concern",
)

CONTRACTIONS = (
    "i'm",
    "i've",
    "i'd",
    "i'll",
    "don't",
    "can't",
    "won't",
    "it's",
    "that's",
    "we're",
    "you're",
    "isn't",
    "aren't",
)

FORMAT_DIAL = {
    "article": 90,
    "linkedin": 90,
    "script": 90,
    "social": 90,
    "email": 90,
    "bio": 95,
    "song": 90,
    "landing": 70,
    "case_study": 75,
    "docs": 60,
    "release": 50,
    "meeting": 80,
    "podcast": 90,
}


def band(score: float) -> str:
    if score >= 99.5:
        return "Verbatim"
    if score >= 85:
        return "Extractive"
    if score >= 60:
        return "Framed"
    if score >= 30:
        return "Co-written"
    return "Generated"


def policy(dial: float) -> dict:
    """What the dial allows. These are source-packet rules, not editor tricks."""
    if dial >= 99:
        return {
            "label": "Verbatim",
            "dean_min": 1.0,
            "ai_max": 0.0,
            "generated_max": 0.0,
            "pangram": "Human",
            "use": "Bios, legal, a strong point of view. No new words.",
        }
    if dial >= 85:
        return {
            "label": "Extractive",
            "dean_min": dial / 100,
            "ai_max": 0.0,
            "generated_max": 1 - dial / 100,
            "pangram": "Human",
            "use": "Articles, LinkedIn, scripts, social. The default.",
        }
    if dial >= 60:
        return {
            "label": "Framed",
            "dean_min": dial / 100,
            "ai_max": 0.10,
            "generated_max": 1 - dial / 100,
            "pangram": "Human or Mixed",
            "use": "Explainers, landing pages, case studies with a facts block.",
        }
    if dial >= 30:
        return {
            "label": "Co-written",
            "dean_min": dial / 100,
            "ai_max": 0.25,
            "generated_max": 1 - dial / 100,
            "pangram": "Mixed",
            "use": "Docs, release notes, technical briefs. Label assisted.",
        }
    return {
        "label": "Generated",
        "dean_min": 0.0,
        "ai_max": 1.0,
        "generated_max": 1.0,
        "pangram": "AI",
        "use": "Internal drafts only. Never publish as Dean's voice.",
    }


def load_sentences(paths: list[str]) -> tuple[dict[str, list[str]], dict[str, int]]:
    """Map each normalised sentence to its source files and first position."""
    found: dict[str, list[str]] = {}
    order: dict[str, int] = {}
    index = 0
    for path in paths:
        name = Path(path).name
        text = Path(path).read_text(encoding="utf-8")
        for sentence in sentences(text):
            key = normalize(sentence)
            if not key:
                continue
            found.setdefault(key, [])
            if name not in found[key]:
                found[key].append(name)
            if key not in order:
                order[key] = index
                index += 1
    return found, order


def _as_map(value: dict[str, list[str]] | set[str]) -> dict[str, list[str]]:
    if isinstance(value, dict):
        return value
    return {key: ["unknown"] for key in value}


def classify(
    draft: str,
    dean: dict[str, list[str]] | set[str],
    ai: dict[str, list[str]] | set[str],
    order: dict[str, int] | None = None,
) -> list[dict]:
    dean_map = _as_map(dean)
    ai_map = _as_map(ai)
    rows = []
    for sentence in sentences(draft):
        key = normalize(sentence)
        in_dean = key in dean_map
        in_ai = key in ai_map
        if in_dean and in_ai:
            origin = "overlap"
        elif in_dean:
            origin = "dean"
        elif in_ai:
            origin = "ai"
        else:
            origin = "generated"
        rows.append(
            {
                "text": sentence,
                "origin": origin,
                "words": len(sentence.split()),
                "source_index": (order or {}).get(key),
                "dean_sources": dean_map.get(key, []),
                "ai_sources": ai_map.get(key, []),
            }
        )
    return rows


def syllables(word: str) -> int:
    word = re.sub(r"[^a-z]", "", word.lower())
    if not word:
        return 0
    count = 0
    previous = False
    for char in word:
        vowel = char in "aeiouy"
        if vowel and not previous:
            count += 1
        previous = vowel
    if word.endswith("e") and count > 1:
        count -= 1
    return max(1, count)


def flesch(text: str) -> float:
    sentence_list = sentences(text) or [text]
    words = re.findall(r"[A-Za-z']+", text)
    if not words:
        return 0.0
    total_syllables = sum(syllables(word) for word in words)
    return 206.835 - 1.015 * (len(words) / len(sentence_list)) - 84.6 * (
        total_syllables / len(words)
    )


def register(rows: list[dict]) -> tuple[str, float, dict]:
    """Flag formal/business writing that is authored but not conversational voice."""
    texts = [row["text"] for row in rows if row["words"]]
    words = sum(row["words"] for row in rows)
    if not words:
        return "neutral", 50.0, {}
    joined = " ".join(texts).lower()
    formal = sum(joined.count(marker) for marker in FORMAL_MARKERS)
    contractions = sum(joined.count(marker) for marker in CONTRACTIONS)
    formal_density = formal / words * 100
    contraction_density = contractions / words * 100
    average = words / len(texts) if texts else 0
    score = 50.0
    score += min(35.0, formal_density * 8)
    score -= min(25.0, contraction_density * 8)
    if average > 22:
        score += 10
    if average < 12:
        score -= 10
    score = max(0.0, min(100.0, score))
    label = "formal" if score >= 65 else "conversational" if score <= 45 else "neutral"
    metrics = {
        "score": round(score, 1),
        "formal_markers": formal,
        "formal_density": round(formal_density, 1),
        "contractions": contractions,
        "contraction_density": round(contraction_density, 1),
        "average_words": round(average, 1),
    }
    return label, score, metrics


def _lis_ratio(values: list[int]) -> float:
    if not values:
        return 1.0
    tails: list[int] = []
    for value in values:
        index = bisect.bisect_left(tails, value)
        if index == len(tails):
            tails.append(value)
        else:
            tails[index] = value
    return len(tails) / len(values)


def quality(rows: list[dict], require: list[str]) -> tuple[float, dict, list[str]]:
    texts = [row["text"] for row in rows if row["words"]]
    lengths = [row["words"] for row in rows if row["words"]]
    if not texts:
        return 0.0, {"sentences": 0}, ["empty draft"]

    count = len(lengths)
    average = sum(lengths) / count
    deviation = statistics.pstdev(lengths) if count > 1 else 0.0
    variation = deviation / average if average else 0.0
    openers = Counter(text.split()[0].lower().strip("#*`") for text in texts if text.split())
    top_opener = max(openers.values()) / count if openers else 0.0
    long_share = sum(1 for length in lengths if length > 45) / count
    short_share = sum(1 for length in lengths if length < 4) / count
    joined = " ".join(texts).lower()
    # Only count stock connectors in text that is not an exact Dean sentence.
    # If Dean used "seamless", it is his word, not an AI tell.
    non_dean = " ".join(row["text"] for row in rows if row["origin"] != "dean").lower()
    connectors = sum(non_dean.count(connector) for connector in AI_CONNECTORS)
    readability = flesch(" ".join(texts))
    missing = [term for term in require if term.lower() not in joined]
    duplicate_sentences = sum(
        count - 1 for count in Counter(normalize(text) for text in texts).values() if count > 1
    )
    indices = [row["source_index"] for row in rows if row.get("source_index") is not None]
    order_score = _lis_ratio(indices) if len(indices) >= 3 else None

    score = 100.0
    flags: list[str] = []
    if count < 3:
        score -= 10
        flags.append("too few sentences to judge rhythm")
    if variation < 0.25:
        score -= 15
        flags.append("sentence lengths are too uniform")
    if top_opener > 0.4 and count >= 4:
        score -= 10
        flags.append("repeated sentence openers")
    if long_share > 0.15:
        score -= 10
        flags.append("too many long sentences")
    if short_share > 0.25:
        score -= 10
        flags.append("too many fragments")
    if connectors:
        score -= min(20, connectors * 4)
        flags.append(f"{connectors} stock AI connector(s)")
    if readability < 30:
        score -= 10
        flags.append("very hard to read")
    if average > 32:
        score -= 10
        flags.append("average sentence is long")
    if missing:
        score -= min(30, len(missing) * 10)
        flags.append("missing required: " + ", ".join(missing))
    if duplicate_sentences:
        score -= min(20, duplicate_sentences * 8)
        flags.append(f"{duplicate_sentences} duplicate sentence(s)")
    if not flags:
        flags.append("none")

    metrics = {
        "sentences": count,
        "average_words": round(average, 1),
        "length_variation": round(variation, 2),
        "top_opener_share": round(top_opener, 2),
        "long_sentence_share": round(long_share, 2),
        "short_sentence_share": round(short_share, 2),
        "ai_connectors": connectors,
        "readability": round(readability, 1),
        "missing_required": missing,
        "duplicate_sentences": duplicate_sentences,
        "order_score": round(order_score, 2) if order_score is not None else None,
    }
    return max(0.0, min(100.0, score)), metrics, flags


def analyze(
    draft: str,
    dean: set[str],
    ai: set[str],
    dial: float,
    require: list[str] | None = None,
    allow_formal: bool = False,
    min_quality: float = 70.0,
    strict_overlap: bool = False,
    order: dict[str, int] | None = None,
) -> dict:
    rows = classify(draft, dean, ai, order)
    total = sum(row["words"] for row in rows)
    overlap_words = sum(row["words"] for row in rows if row["origin"] == "overlap")
    if strict_overlap:
        dean_words = sum(row["words"] for row in rows if row["origin"] == "dean")
        ai_words = sum(row["words"] for row in rows if row["origin"] in ("ai", "overlap"))
    else:
        dean_words = sum(row["words"] for row in rows if row["origin"] in ("dean", "overlap"))
        ai_words = sum(row["words"] for row in rows if row["origin"] == "ai")
    generated_words = total - dean_words - ai_words
    score = round(100 * dean_words / total, 1) if total else 0.0
    dean_share = dean_words / total if total else 0.0
    ai_share = ai_words / total if total else 0.0
    generated_share = generated_words / total if total else 0.0
    overlap_share = overlap_words / total if total else 0.0
    quality_score, metrics, flags = quality(rows, require or [])
    register_label, register_score, register_metrics = register(rows)
    required_missing = metrics.get("missing_required", [])
    quality_floor_pass = quality_score >= min_quality
    quality_pass = quality_floor_pass and metrics.get("duplicate_sentences", 0) == 0
    rule = policy(dial)
    checks = {
        "dean_min": dean_share + 0.001 >= rule["dean_min"],
        "ai_max": ai_share <= rule["ai_max"] + 0.001,
        "generated_max": generated_share <= rule["generated_max"] + 0.001,
    }
    dial_pass = all(checks.values())
    voice_pass = dial_pass and quality_pass and not required_missing and (register_label != "formal" or allow_formal)
    warnings = []
    if overlap_words:
        warnings.append(
            f"{overlap_words} words ({overlap_share:.1%}) appear in both source packets; resolve them against the dated source."
        )
    order_score = metrics.get("order_score")
    if order_score is not None and order_score < 0.8:
        warnings.append("Source order is mixed; review the opening, transitions and closing in order.")
    if metrics.get("duplicate_sentences"):
        warnings.append("Duplicate sentences found; remove the repeat before publishing.")

    if required_missing:
        recommendation = "Missing required term(s): " + ", ".join(required_missing) + ". Do not publish."
    elif ai_share > 0 or score < 60:
        recommendation = "Do not publish as Human. Rebuild from Dean source or label assisted."
    elif score >= 85 and register_label == "formal" and not allow_formal:
        recommendation = "Exact source, but formal register. Use as a receipt, not a Human post."
    elif not quality_pass:
        if metrics.get("duplicate_sentences"):
            recommendation = "Duplicate sentences found; remove the repeat before publishing."
        else:
            recommendation = f"Quality {quality_score:.1f} is below the {min_quality:g} floor. Do not publish."
    elif score >= 99.5 and generated_share == 0:
        recommendation = "Publish as Human 100%."
    elif score >= 85:
        recommendation = "Publish as Human. Read it aloud first."
    else:
        recommendation = "Publish with a facts block and a label; check Pangram."
    if quality_score < 60:
        recommendation += " Quality proxy is low: fix the rhythm or retrieve more."

    return {
        "fidelity": score,
        "band": band(score),
        "dean_words": dean_words,
        "ai_words": ai_words,
        "generated_words": generated_words,
        "total_words": total,
        "dean_share": round(dean_share, 3),
        "ai_share": round(ai_share, 3),
        "generated_share": round(generated_share, 3),
        "overlap_words": overlap_words,
        "overlap_share": round(overlap_share, 3),
        "overlap_sentences": [
            {
                "text": row["text"],
                "dean_sources": row["dean_sources"],
                "ai_sources": row["ai_sources"],
            }
            for row in rows
            if row["origin"] == "overlap"
        ],
        "strict_overlap": strict_overlap,
        "quality": round(quality_score, 1),
        "quality_metrics": metrics,
        "quality_flags": flags,
        "register": register_label,
        "register_score": round(register_score, 1),
        "register_metrics": register_metrics,
        "voice_pass": voice_pass,
        "min_quality": min_quality,
        "quality_floor_pass": quality_floor_pass,
        "quality_pass": quality_pass,
        "required_missing": required_missing,
        "dial": dial,
        "policy": rule,
        "dial_checks": checks,
        "dial_pass": dial_pass,
        "recommendation": recommendation,
        "warnings": warnings,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--draft", required=True)
    parser.add_argument("--dean-source", action="append", default=[])
    parser.add_argument("--ai-source", action="append", default=[])
    parser.add_argument("--dial", type=float)
    parser.add_argument("--format", choices=sorted(FORMAT_DIAL))
    parser.add_argument("--require", action="append", default=[])
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--min-quality", type=float, default=70.0)
    parser.add_argument("--allow-formal", action="store_true", help="Allow a formal register at a high dial")
    parser.add_argument("--strict-overlap", action="store_true", help="Treat a sentence in both packets as ambiguous")
    parser.add_argument("--check", action="store_true", help="Exit 1 when the dial or quality floor fails")
    args = parser.parse_args()

    dial = args.dial if args.dial is not None else FORMAT_DIAL.get(args.format, 90)
    draft = Path(args.draft).read_text(encoding="utf-8")
    dean_map, _ = load_sentences(args.dean_source)
    ai_map, _ = load_sentences(args.ai_source)
    _, order = load_sentences(args.dean_source + args.ai_source)
    result = analyze(
        draft,
        dean_map,
        ai_map,
        dial,
        args.require,
        args.allow_formal,
        args.min_quality,
        args.strict_overlap,
        order,
    )

    if args.json:
        print(json.dumps(result, indent=2, ensure_ascii=False))
    else:
        print(f"Fidelity: {result['fidelity']}/100 — {result['band']}")
        print(f"Dean exact: {result['dean_share']:.1%}")
        print(f"AI-assisted exact: {result['ai_share']:.1%}")
        print(f"Generated: {result['generated_share']:.1%}")
        print(f"Quality proxy: {result['quality']}/100")
        print(f"Register: {result['register']} ({result['register_score']}/100)")
        print(f"  {result['quality_metrics']}")
        print(f"  flags: {', '.join(result['quality_flags'])}")
        print(f"Dial: {dial:g} — {'pass' if result['dial_pass'] else 'FAIL'}")
        print(f"Quality floor: {result['min_quality']:g} — {'pass' if result['quality_floor_pass'] else 'FAIL'}")
        print(f"Quality gate: {'pass' if result['quality_pass'] else 'FAIL'}")
        print(f"Overlap: {result['overlap_share']:.1%} ({result['overlap_words']} words)")
        if result["warnings"]:
            print("Warnings:")
            for warning in result["warnings"]:
                print(f"  - {warning}")
        print(f"Recommendation: {result['recommendation']}")

    if args.check and not result["voice_pass"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
