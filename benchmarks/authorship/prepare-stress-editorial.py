#!/usr/bin/env python3
"""Freeze and execute the Maestro local, paired editorial comparison."""

import hashlib
import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean

OUT = Path(__file__).resolve().parent
CORPUS_REF = "0b89a8f59d95319f76689cde3757c8f035324636"
CORPUS_FILE = "benchmarks/authorship/audit-1-corpus.json"
CORPUS_HASH = "83302eca4063c71b6bf643fbf70330876e2ec7e0666bf7d2c1410ee113331d7a"
OLLAMA = "http://127.0.0.1:11434"
EDITOR = "qwen2.5:3b"
EDITOR_DIGEST = "357c53fb659c5076de1d65ccb0b397446227b71a42be9d1603d46168015c9e4b"
SALT = "maestro-editorial-v1"
ARMS = ("ordinary", "preserve")
WORD_TARGET = (140, 220)
OPTIONS = {
    "temperature": 0.15,
    "top_p": 0.9,
    "top_k": 40,
    "min_p": 0.0,
    "repeat_penalty": 1.1,
    "num_ctx": 2048,
    "num_predict": 450,
}
BASE = (
    "Edit this complete research passage for clarity and readability for an informed "
    "non-specialist. Improve awkward phrasing and transitions. You can reorganise sentences "
    "and paragraphs. Preserve the meaning, and aim to stay near the original length. "
    "Write 140 to 220 words of continuous prose. Return only the edited passage, with no "
    "title, preface, notes, list, or explanation."
)
PROTECT = (
    " Preserve every source claim and citation. Keep exact numbers, dates, quantities, "
    "units, named entities, comparisons and attributions. Preserve the strength and scope "
    "of each hedge or limitation, including where the source expresses uncertainty. "
    "Do not invent any result, cause, example, or detail. Before answering, silently check "
    "these requirements against the passage and retain any detail at risk of being lost."
)
WRAPPER = "\n\n<source>\n{text}\n</source>"
WORD = re.compile(r"\b[\w]+(?:[-’'][\w]+)*\b", re.UNICODE)
CONTENT = re.compile(r"[^\W\d_]+", re.UNICODE)
NUMBER = re.compile(r"(?<![\w])(?:[−+-]?\d[\d,]*(?:\.\d+)?(?:%|\b))")
CITATION = re.compile(r"\[\d+(?:\s*[–,\-]\s*\d+)*\]")
HEDGE = re.compile(
    r"\b(?:may|might|could|possibly|probably|perhaps|likely|unlikely|seem(?:s|ed)?|"
    r"appear(?:s|ed)?|suggest(?:s|ed)?|estimate(?:s|d)?|approximately|roughly|potential(?:ly)?|"
    r"presum(?:ably|ed)|tend(?:s|ed)?|uncertain(?:ty)?|typically|generally|"
    r"to some extent|in part|at least|at most|on average)\b",
    re.IGNORECASE,
)
STOP = set(
    "about above after again also among and another are around because been before being "
    "below both can cannot could did does doing down during each either enough even every "
    "few for from further had has have having her here hers herself him himself his how "
    "however indeed into its itself just last least less like many may might more most much "
    "must near neither never next nor nothing now often once one only other our ourselves "
    "out over own past per same she should since some still such than that the their them "
    "themselves then there these they this those through thus too toward under until upon "
    "very was well were what when where whether which while who whom whose why will with "
    "within would you your".split()
)
META = re.compile(
    r"(?im)^\s*(?:#{1,6}\s|\*\*[^\n]+\*\*\s*$|[-*•]\s|"
    r"here(?: is|['’]s) (?:an?|the) (?:revised|edited|rewritten)|"
    r"(?:revised|edited|rewritten) (?:passage|text)\s*:|source\s*:|</?source>)"
)


def stamp():
    return datetime.now(timezone.utc).isoformat()


def digest(data):
    return hashlib.sha256(data if isinstance(data, bytes) else data.encode("utf-8")).hexdigest()


def atomic_json(path, value):
    target = OUT / path
    tmp = target.with_suffix(target.suffix + ".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(target)


def append_jsonl(path, value):
    with (OUT / path).open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(value, ensure_ascii=False) + "\n")
        handle.flush()


def call(endpoint, body=None, timeout=15):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(
        OLLAMA + endpoint,
        data=data,
        headers={"Content-Type": "application/json"} if data else {},
    )
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return json.load(response)


def load_sources():
    raw = subprocess.check_output(["git", "show", f"{CORPUS_REF}:{CORPUS_FILE}"], cwd=OUT)
    assert digest(raw) == CORPUS_HASH, "Frozen corpus hash mismatch"
    records = json.loads(raw)["records"]
    assert all(digest(row["text"]) == row["sha256"] for row in records)
    return records


def record_rank(row):
    return digest(f"{SALT}:{row['id']}")


def freeze(records):
    humans = {row["pair"]: row for row in records if row["arm"] == "human" and row.get("source")}
    by_model = defaultdict(list)
    for row in records:
        matched = humans.get(row["pair"])
        if row["arm"] == "draft" and matched and "doi" in matched["source"]:
            if all(WORD_TARGET[0] <= candidate["words"] <= WORD_TARGET[1] for candidate in (row, matched)):
                by_model[row["model"]].append(row)
    assert len(by_model) == 2
    selected = []
    for model in sorted(by_model):
        ranked = sorted(by_model[model], key=record_rank)
        domains = sorted({row["domain"] for row in ranked})
        assert len(domains) == 3
        leaders = [next(row for row in ranked if row["domain"] == domain) for domain in domains]
        fourth = next(row for row in ranked if row not in leaders)
        selected.extend(leaders + [fourth])
    assert len({row["pair"] for row in selected}) == 8
    parents = [item for row in selected for item in (row, humans[row["pair"]])]
    tags = call("/api/tags")
    model_metadata = next(row for row in tags["models"] if row["name"] == EDITOR)
    assert model_metadata["digest"] == EDITOR_DIGEST, "Editor digest mismatch"
    registration = {
        "schema": "maestro.editorial.registration.v1",
        "registeredAtUTC": stamp(),
        "corpus": {
            "commit": CORPUS_REF,
            "path": CORPUS_FILE,
            "bytesSha256": CORPUS_HASH,
            "publicUrl": "https://composer.loftwah.com/benchmarks/authorship/audit-corpus-1.json",
        },
        "sourceSelection": (
            "Eligible frozen draft records have a same-pair PLOS human record and both frozen "
            "word counts in [140, 220]. Rank IDs by SHA256(salt + ':' + draft ID) within the "
            "source generator, select the lowest rank within each of three domains, then the "
            "lowest unused rank in that source generator. Use exact same-pair human excerpts. "
            "Process the parent records in seeded SHA256 order, with arm order derived from each parent ID."
        ),
        "rankSalt": SALT,
        "candidateDraftCounts": {model: len(rows) for model, rows in sorted(by_model.items())},
        "sources": [
            {
                "id": row["id"], "pair": row["pair"], "arm": row["arm"],
                "origin": row["origin"], "domain": row["domain"], "words": row["words"],
                "sha256": row["sha256"], "sourceGenerator": row.get("model"),
            }
            for row in parents
        ],
        "ordinaryPrompt": BASE + WRAPPER,
        "preservePrompt": BASE + PROTECT + WRAPPER,
        "editor": model_metadata,
        "editorShow": call("/api/show", {"model": EDITOR}),
        "apiVersion": call("/api/version"),
        "options": OPTIONS,
        "seed": "First seven hex digits of SHA256(salt + ':seed:' + exact parent ID), base 16",
        "transport": {
            "url": OLLAMA + "/api/generate", "stream": False, "keepAlive": "10m",
            "timeoutSeconds": 90, "maxAttemptsPerInputAndArm": 1,
        },
        "eligibility": (
            "The decoded trimmed response finishes with stop, is nonempty, is 140–220 words "
            "under the frozen WORD regex, has no detectable output wrapper under the frozen "
            "META regex, and differs from the trimmed parent. Any failed check is retained "
            "with its reason. No repairs or substitutions. Lexical flags do not affect eligibility."
        ),
        "wordRegex": WORD.pattern,
        "wrapperRegex": META.pattern,
        "hypothesis": (
            "Explicit preservation constraints can reduce missing source numeric/hedge "
            "surface markers and may make the prose lexically closer to its input."
        ),
        "measurement": (
            "Numeric and hedge multiset losses and additions, citation-token changes, "
            "source-normalised and output-normalised content type overlap. The bidirectional "
            "overlap is lexical and can miss changed facts or overflag legitimate rephrasing. "
            "No detector output informed selection, generation, eligibility, or these checks."
        ),
        "codeSha256": digest(Path(__file__).read_bytes()),
    }
    atomic_json("registration.json", registration)
    return parents


def counts(pattern, text):
    return Counter(match.group(0).casefold() for match in pattern.finditer(text))


def count_diff(pattern, original, revised):
    before = counts(pattern, original)
    after = counts(pattern, revised)
    return {
        "source": dict(sorted(before.items())),
        "output": dict(sorted(after.items())),
        "missing": dict(sorted((before - after).items())),
        "added": dict(sorted((after - before).items())),
    }


def terms(text):
    return {term for term in CONTENT.findall(text.casefold()) if len(term) >= 3} - STOP


def compare(original, revised):
    before = terms(original)
    after = terms(revised)
    shared = before & after
    return {
        "directionalContentTypeOverlap": {
            "sourceTypes": len(before),
            "outputTypes": len(after),
            "sharedTypes": len(shared),
            "forwardSourceRetained": round(len(shared) / len(before), 4) if before else None,
            "backwardOutputGrounded": round(len(shared) / len(after), 4) if after else None,
        },
        "numericTokens": count_diff(NUMBER, original, revised),
        "hedgeTokens": count_diff(HEDGE, original, revised),
        "citationTokens": count_diff(CITATION, original, revised),
    }


def generate(parent, arm, index):
    source_text = parent["text"]
    seed = int(digest(f"{SALT}:seed:{parent['id']}")[:7], 16)
    prompt = BASE + (PROTECT if arm == "preserve" else "") + WRAPPER.format(text=source_text)
    request = {
        "model": EDITOR, "prompt": prompt, "stream": False, "keep_alive": "10m",
        "options": dict(OPTIONS, seed=seed),
    }
    key = f"editorial-{arm}-{parent['id']}"
    started = time.monotonic()
    attempt = {
        "index": index, "id": key, "pair": parent["pair"], "parentId": parent["id"],
        "condition": arm, "startedAtUTC": stamp(), "request": request,
        "inputTextSha256": parent["sha256"], "editorDigest": EDITOR_DIGEST,
        "promptSha256": digest(prompt),
    }
    try:
        response = call("/api/generate", request, timeout=90)
    except (OSError, ValueError, urllib.error.URLError) as error:
        attempt.update(
            error=f"{type(error).__name__}: {error}",
            reasons=["technical_error"], elapsedMs=round((time.monotonic() - started) * 1000),
        )
        append_jsonl("attempts.jsonl", attempt)
        return None, attempt["reasons"]
    prose = response.get("response", "").strip()
    words = len(WORD.findall(prose))
    reasons = []
    if not prose:
        reasons.append("empty")
    if not response.get("done") or response.get("done_reason") != "stop":
        reasons.append("incomplete")
    if not WORD_TARGET[0] <= words <= WORD_TARGET[1]:
        reasons.append("outside_word_range")
    if META.search(prose):
        reasons.append("wrapper_detected")
    if prose == source_text.strip():
        reasons.append("unchanged")
    provenance = parent.get("source")
    source_credit = ({
        "title": provenance["title"], "doi": provenance["doi"], "authors": provenance["authors"],
        "sourceUrl": provenance["sourceUrl"], "license": provenance["license"],
        "publicationDate": provenance["publicationDate"], "change": "Edited using Qwen2.5:3b",
    } if provenance else None)
    record = {
        "id": key,
        "parentId": parent["id"],
        "parentSha256": parent["sha256"],
        "pair": parent["pair"],
        "domain": parent["domain"],
        "condition": arm,
        "arm": f"editorial-{arm}",
        "origin": "Mixed" if parent["origin"] == "Human" else "AI",
        "sourceOrigin": parent["origin"],
        "sourceGenerator": parent.get("model"),
        "sourceCredit": source_credit,
        "editor": {"model": EDITOR, "digest": EDITOR_DIGEST},
        "text": prose,
        "words": words,
        "sha256": digest(prose),
        "lexicalDrift": compare(source_text, prose),
    }
    attempt.update(
        response=response, record=record, reasons=reasons,
        elapsedMs=round((time.monotonic() - started) * 1000), finishedAtUTC=stamp(),
    )
    append_jsonl("attempts.jsonl", attempt)
    return record, reasons


def aggregate(rows, exclusions, attempts):
    grouped = defaultdict(list)
    for row in rows:
        grouped[(row["sourceOrigin"], row["condition"])].append(row)
    totals = []
    for (origin, condition), group in sorted(grouped.items()):
        drift = [row["lexicalDrift"] for row in group]
        totals.append({
            "sourceOrigin": origin,
            "condition": condition,
            "count": len(group),
            "meanWords": round(mean(row["words"] for row in group), 2),
            "meanForwardSourceRetained": round(mean(x["directionalContentTypeOverlap"]["forwardSourceRetained"] for x in drift), 4),
            "meanBackwardOutputGrounded": round(mean(x["directionalContentTypeOverlap"]["backwardOutputGrounded"] for x in drift), 4),
            **{
                f"{field}{change.title()}Documents": sum(bool(d[field][change]) for d in drift)
                for field in ("numericTokens", "hedgeTokens", "citationTokens")
                for change in ("missing", "added")
            },
        })
    return {
        "schema": "maestro.editorial.summary.v1",
        "finishedAtUTC": stamp(),
        "attempts": attempts,
        "eligible": len(rows),
        "exclusions": exclusions,
        "noProviderCharges": True,
        "groupsAmongEligible": totals,
        "limits": (
            "Known edit provenance describes the intervention. Token overlap and literal "
            "markers do not validate underlying factual or semantic fidelity. Sources are "
            "reused frozen audit examples, so this is a paired extension rather than an "
            "independent holdout. Different prompts were assigned to each of the same parents."
        ),
    }


def main():
    assert not (OUT / "attempts.jsonl").exists(), "Refusing to overwrite or append to a prior run"
    parents = freeze(load_sources())
    if len(sys.argv) > 1 and sys.argv[1] == "--freeze-only":
        return
    accepted = []
    exclusions = []
    index = 0
    ordered = sorted(parents, key=lambda row: digest(f"{SALT}:order:{row['id']}"))
    for parent in ordered:
        arm_order = ARMS if int(digest(parent["id"])[-1], 16) % 2 == 0 else ARMS[::-1]
        for arm in arm_order:
            index += 1
            record, reasons = generate(parent, arm, index)
            if reasons:
                exclusions.append({"parentId": parent["id"], "condition": arm, "reasons": reasons})
            else:
                append_jsonl("results.jsonl", record)
                accepted.append(record)
            print(index, parent["id"], arm, record["words"] if record else "-", reasons or "eligible", flush=True)
    atomic_json("results.json", {"schema": "maestro.editorial.results.v1", "records": accepted})
    atomic_json("summary.json", aggregate(accepted, exclusions, index))


if __name__ == "__main__":
    main()
