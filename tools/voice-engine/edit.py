#!/usr/bin/env python3
"""Cut-only edit in Dean's voice, with source and fact gates.

The editor may only select whole sentences from a human source. It cannot
rewrite a sentence, invent a transition, or add a fact. That makes the
humanizer failure mode — polishing an AI draft and keeping its errors —
impossible by construction.
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

SENT = re.compile(r"(?<=[.!?])\s+")
NUMBER = re.compile(r"\b\d[\d,.]*\b")
URL = re.compile(r"https?://\S+")
BACKTICK = re.compile(r"`([^`]+)`")
WORD = re.compile(r"[A-Za-z][A-Za-z0-9'’.-]*")

STOP = {
    "the", "this", "that", "these", "those", "i", "i'm", "i've", "i'd", "i'll",
    "it", "it's", "its", "my", "we", "we're", "our", "a", "an", "if", "with",
    "for", "and", "but", "so", "there", "there's", "that's", "here's", "what's", "who's", "where's", "they're", "you're", "they", "you", "he", "she", "in", "on",
    "at", "as", "to", "of", "from", "when", "what", "why", "how", "not", "no",
    "yes", "then", "now", "later", "was", "were", "is", "are", "be", "been",
    "also", "after", "before", "because", "although", "while", "where", "who",
    "which", "one", "two", "three", "first", "last", "next", "some", "all",
    "any", "every", "each", "more", "most", "other", "another", "same", "such",
    "only", "just", "even", "still", "yet", "ever", "never", "always",
    "sometimes", "usually", "here", "about", "into", "over", "under", "than",
    "have", "has", "had", "do", "does", "did", "can", "could", "would",
    "should", "will", "may", "might", "must", "shall", "don't", "didn't",
}


def sentences(text: str) -> list[str]:
    text = " ".join(text.split())
    parts = [p.strip() for p in SENT.split(text) if p.strip()]
    return parts


OPERATORS = (
    ("!=", " ne "),
    ("==", " eq "),
    (">=", " ge "),
    ("<=", " le "),
    (">", " gt "),
    ("<", " lt "),
    ("%", " percent "),
    ("$", " usd "),
)

QUALIFIERS = {
    "local", "simulation", "simulated", "fixture", "synthetic", "made-up",
    "measured", "measurement", "trial", "estimate", "estimated", "expected",
    "example", "teaching", "demo", "sample", "test",
}


def normalize(text: str) -> str:
    text = text.lower().replace("’", "'")
    for source, target in OPERATORS:
        text = text.replace(source, target)
    text = re.sub(r"(?<!\w)([+-])(?=\d)", lambda m: " plus " if m.group(1) == "+" else " minus ", text)
    text = re.sub(r"[^a-z0-9' ]+", " ", text)
    return " ".join(text.split())


def entities(text: str) -> set[str]:
    found: set[str] = set()
    for raw in URL.findall(text):
        found.add(raw.lower())
    for raw in BACKTICK.findall(text):
        found.add(raw.lower())
    for raw in NUMBER.findall(text):
        found.add(raw)
    for sentence in sentences(text):
        words = sentence.split()
        group: list[str] = []
        for word in words:
            clean = word.strip(".,;:!?()[]\"'")
            is_cap = bool(clean) and (clean[0].isupper() or clean.isupper())
            if is_cap and clean.lower() not in STOP:
                group.append(clean)
            else:
                if group:
                    found.add(" ".join(group).lower())
                    group = []
        if group:
            found.add(" ".join(group).lower())
    return found


def numbers(text: str) -> set[str]:
    return set(NUMBER.findall(text))


def score_sentence(sentence: str, terms: set[str], first: bool, last: bool) -> float:
    low = sentence.lower()
    score = 0.0
    for term in terms:
        if re.search(r"\b" + re.escape(term), low):
            score += 3.0
    score += 0.6 * len(numbers(sentence))
    if first:
        score += 2.0
    if last:
        score += 0.5
    score -= 0.01 * len(sentence.split())
    return score


def select(source: list[str], brief: str, target_words: int) -> tuple[list[int], list[int]]:
    terms = {w.lower() for w in WORD.findall(brief) if len(w) > 3 and w.lower() not in STOP}
    ranked = []
    for i, sentence in enumerate(source):
        ranked.append((score_sentence(sentence, terms, i == 0, i == len(source) - 1), i))
    ranked.sort(reverse=True)
    chosen: list[int] = []
    words = 0
    for _, i in ranked:
        if words >= target_words and chosen:
            break
        chosen.append(i)
        words += len(source[i].split())
    if 0 not in chosen:
        chosen.append(0)
    return sorted(set(chosen)), sorted(set(range(len(source))) - set(chosen))


def gates(source: list[str], output: list[str], target_words: int, require: list[str], forbid: list[str]) -> dict:
    source_norm = {normalize(s) for s in source}
    output_norm = [normalize(s) for s in output]
    not_source = [s for s in output_norm if s not in source_norm]
    source_text = " ".join(source)
    src_entities = entities(source_text)
    out_entities = entities(" ".join(output))
    source_tokens = set(re.findall(r"[a-z0-9'’.-]+", source_text.lower()))
    new_entities = sorted(e for e in out_entities - src_entities if e not in source_tokens)
    new_numbers = sorted(numbers(" ".join(output)) - numbers(" ".join(source)))
    exact_words = sum(len(s.split()) for s in output if normalize(s) in source_norm)
    total_words = sum(len(s.split()) for s in output)
    exact_share = exact_words / total_words if total_words else 0.0
    required_missing = [t for t in require if t.lower() not in " ".join(output).lower()]
    forbidden_found = [t for t in forbid if t.lower() in " ".join(output).lower()]
    word_count = total_words
    source_norm_list = [normalize(s) for s in source]
    source_index = {sentence: i for i, sentence in enumerate(source_norm_list)}
    output_text = " ".join(output).lower()
    unbound_qualifiers = []
    for sentence in output:
        key = normalize(sentence)
        if key not in source_index or not re.search(r"\d", sentence):
            continue
        index = source_index[key]
        window = source[max(0, index - 2) : index + 3]
        qualifiers = {
            qualifier
            for qualifier in QUALIFIERS
            if any(re.search(r"\b" + re.escape(qualifier) + r"\b", item.lower()) for item in window)
        }
        missing = sorted(qualifier for qualifier in qualifiers if qualifier not in output_text)
        if missing:
            unbound_qualifiers.append({"sentence": sentence, "missing": missing})
    passed = (
        not not_source
        and not new_entities
        and not new_numbers
        and not required_missing
        and not forbidden_found
        and not unbound_qualifiers
        and exact_share >= 0.99
        and 0.5 * target_words <= word_count <= 1.6 * target_words
    )
    return {
        "pass": passed,
        "word_count": word_count,
        "target_words": target_words,
        "exact_source_share": round(exact_share, 3),
        "not_source_sentences": not_source,
        "new_entities": new_entities,
        "new_numbers": new_numbers,
        "required_missing": required_missing,
        "forbidden_found": forbidden_found,
        "unbound_qualifiers": unbound_qualifiers,
    }


def write(out: Path, source: list[str], kept: list[int], cut: list[int], output: list[str], result: dict) -> None:
    out.mkdir(parents=True, exist_ok=True)
    (out / "edit.md").write_text(" ".join(output) + "\n", encoding="utf-8")
    (out / "gates.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    (out / "diff.json").write_text(
        json.dumps(
            {
                "kept": [{"index": i + 1, "text": source[i]} for i in kept],
                "cut": [{"index": i + 1, "text": source[i]} for i in cut],
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", required=True)
    parser.add_argument("--brief", default="")
    parser.add_argument("--target-words", type=int, default=250)
    parser.add_argument("--draft", help="Check an existing draft against the source instead of editing")
    parser.add_argument("--require", action="append", default=[])
    parser.add_argument("--forbid", action="append", default=[])
    parser.add_argument("--out", default="runs/edit")
    args = parser.parse_args()

    source = sentences(Path(args.source).read_text(encoding="utf-8"))
    target = args.target_words
    out = Path(args.out)

    if args.draft:
        draft = sentences(Path(args.draft).read_text(encoding="utf-8"))
        result = gates(source, draft, target, args.require, args.forbid)
        write(out, source, [], [], draft, result)
    else:
        kept, cut = select(source, args.brief, target)
        output = [source[i] for i in kept]
        result = gates(source, output, target, args.require, args.forbid)
        write(out, source, kept, cut, output, result)

    print(json.dumps(result, indent=2))
    return 0 if result["pass"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
