"""Recompute the public panel summaries from the frozen corpus and redacted receipts."""

import argparse
from collections import Counter
from datetime import datetime
import hashlib
import json
import math
from pathlib import Path
import re

LABELS = ("Human", "Mixed", "AI")
RATES = ("fraction_human", "fraction_ai_assisted", "fraction_ai")
NUMBER = re.compile(r"(?<![\w.])[+−-]?\d+(?:[.,]\d+)*(?:%|\b)")
ROOT = Path(__file__).resolve().parent


def digest(data):
    return hashlib.sha256(data).hexdigest()


def journal_time(value):
    return datetime.fromisoformat(value.removesuffix("Z") + "+00:00") if value.endswith("Z") else datetime.fromisoformat(value)


def binomial_tail(n, k, probability):
    return sum(math.comb(n, j) * probability**j * (1 - probability)**(n - j)
               for j in range(k, n + 1))


def exact_lower(n, k, alpha):
    if not k:
        return 0.0
    low, high = 0.0, 1.0
    for _ in range(52):
        middle = (low + high) / 2
        if binomial_tail(n, k, middle) < alpha:
            low = middle
        else:
            high = middle
    return (low + high) / 2


def rate(n, count):
    if n == 0:
        return {"count": count, "n": n, "ci95": None, "upper95": None}
    return {
        "count": count,
        "n": n,
        "ci95": [exact_lower(n, count, 0.025), 1 - exact_lower(n, n - count, 0.025)],
        "upper95": 1 - exact_lower(n, n - count, 0.05),
    }


def observation_from_journal(corpus, pin, journal):
    events = [json.loads(line) for line in journal.read_text().splitlines()]
    registration = events[0]["plan"]
    planned = {entry["id"]: entry for entry in registration["documents"]}
    rows = {row["id"]: row for row in corpus["records"]}
    if (registration["corpusSha256"] != pin or registration.get("publicDashboardLink") is not False
            or registration.get("expectedVersion") != "4.1"
            or list(planned) != list(rows)):
        raise ValueError("Journal registration differs from corpus")
    submitted = {}
    observations = {}
    for event in events[1:]:
        kind = event["event"]
        row_id = event.get("id")
        if kind == "submitting":
            if row_id in submitted or rows[row_id]["sha256"] != event["sha256"]:
                raise ValueError(f"Repeated or mismatched submission: {row_id}")
            submitted[row_id] = journal_time(event["at"])
        if kind in ("terminal", "invalid-terminal"):
            if row_id in observations or row_id not in submitted:
                raise ValueError(f"Repeated or unplanned result: {row_id}")
            elapsed = round((journal_time(event["at"]) - submitted[row_id]).total_seconds() * 1000)
            if kind == "invalid-terminal" or event["stage"] != "STAGE_SUCCESS":
                observations[row_id] = {"status": "failed", "elapsedMs": elapsed}
                continue
            if (event["version"] != "4.1" or event["prediction_short"] not in LABELS
                    or rows[row_id]["sha256"] != event["submittedSha256"]
                    or any(not 0 <= event[field] <= 1 for field in RATES)):
                raise ValueError(f"Invalid successful result: {row_id}")
            observations[row_id] = {
                "status": "scored", "label": event["prediction_short"], "elapsedMs": elapsed,
                "analyzedSha256": event["analyzedSha256"], **{field: event[field] for field in RATES},
            }
    for row_id in rows:
        observations.setdefault(row_id, {"status": "incomplete" if row_id in submitted else "unsent"})
    billings = [event["balanceDeltaCents"] for event in events if event["event"] == "billing"]
    if len(billings) > 1:
        raise ValueError("Ambiguous debit")
    return {
        "version": "4.1",
        "source": registration["source"],
        "startedAt": events[0]["at"],
        "lastRecordedAt": events[-1]["at"],
        "scope": {
            "estimatedCents": registration["estimatedCents"],
            "capCents": registration["capCents"],
            "reserveCents": registration["reserveCents"],
            "balanceDeltaCents": billings[0] if billings else None,
        },
        "observations": observations,
    }


def matched_transitions(rows, observations, row_arm, unavailable):
    matrix = {label: dict.fromkeys(LABELS, 0) for label in LABELS}
    comparison = [{"id": row["id"], "before": observations.get(row["parent"], {}).get("label"),
                   "after": observations.get(row["id"], {}).get("label")}
                  for row in rows if row["arm"] == row_arm]
    for pair in comparison:
        if pair["before"] is not None and pair["after"] is not None:
            matrix[pair["before"]][pair["after"]] += 1
    completed = sum(sum(row.values()) for row in matrix.values())
    changes = completed - sum(matrix[label][label] for label in LABELS)
    lost = matrix["AI"]["Human"] + matrix["AI"]["Mixed"]
    gained = matrix["Human"]["AI"] + matrix["Mixed"]["AI"]
    return {
        "matrix": matrix,
        "comparison": comparison,
        "incomplete": len(comparison) - completed + unavailable,
        "fixedAiLabel": {"lost": lost, "gained": gained,
                         "mcnemarPExact": min(1, 2 * binomial_tail(lost + gained, max(lost, gained), 0.5))},
        "changed": rate(completed, changes),
    }


def cohort(rows, observations):
    labels = Counter(observations.get(row["id"], {}).get("label") for row in rows)
    statuses = Counter(observations.get(row["id"], {}).get("status", "unscored") for row in rows)
    scores = sum(labels[label] for label in LABELS)
    truth = rows[0]["origin"]
    errors = None if truth == "Mixed" else rate(scores, scores - labels[truth])
    return {
        "planned": len(rows), "scored": scores, "truth": truth, "labels": {label: labels[label] for label in LABELS},
        "labelRates": {label: rate(scores, labels[label]) for label in LABELS},
        "statuses": dict(statuses),
        "missing": len(rows) - scores, "strictErrors": errors,
        "reviewFlagRate": rate(scores, labels["AI"] + labels["Mixed"]),
    }


def audit_panels(rows, observations):
    pure_human = [row for row in rows if row["arm"] == "human"]
    drafts = [row for row in rows if row["arm"] == "draft"]
    by_model = sorted({row["model"] for row in drafts})
    panels = {
        "all-human": cohort(pure_human, observations),
        "historical-research": cohort([row for row in pure_human if row["frame"] == "research"], observations),
        "historical-books": cohort([row for row in pure_human if row["frame"] == "books"], observations),
        "draft": cohort(drafts, observations),
        "rewrite": cohort([row for row in rows if row["arm"] == "rewrite"], observations),
        "mixed": cohort([row for row in rows if row["arm"] == "mixed"], observations),
    }
    for model in by_model:
        panels[model] = cohort([row for row in drafts if row["model"] == model], observations)
    return panels


def preserve_numbers(rows_by_id):
    result = []
    for row in rows_by_id.values():
        if row["arm"] != "rewrite":
            continue
        before = Counter(NUMBER.findall(rows_by_id[row["parent"]]["text"]))
        after = Counter(NUMBER.findall(row["text"]))
        result.append({"id": row["id"], "numberTokens": sum(before.values()),
                       "removed": list((before - after).elements()), "introduced": list((after - before).elements())})
    return result


def summarise(corpus, pangram, local):
    rows = corpus["records"]
    by_id = {row["id"]: row for row in rows}
    observations = pangram["observations"]
    local_rows = {row["id"]: row for row in local["observations"]}
    if set(local_rows) != set(by_id) or len(local_rows) != len(local["observations"]):
        raise ValueError("Local receipt membership differs from corpus")
    local_observations = {
        row_id: {"status": row["status"], **(
            {"label": {"ai": "AI", "human": "Human"}[row["label"]]} if row["status"] == "scored" else {}
        )} for row_id, row in local_rows.items()
    }
    mixed = []
    inconsistent_fractions = []
    repeats = []
    comparisons = []
    for row in rows:
        current = observations.get(row["id"])
        if row["arm"] == "mixed" and current and current["status"] == "scored":
            if abs(sum(current[field] for field in RATES) - 1) > 0.005:
                inconsistent_fractions.append(row["id"])
            else:
                estimate = sum(current[field] for field in RATES[1:])
                mixed.append({"id": row["id"], "label": current["label"],
                              "insertedWordShare": row["insertedAiFraction"],
                              "insertedCharacterShare": row["insertedAiCharacterFraction"], "estimated": estimate,
                              "wordError": estimate - row["insertedAiFraction"],
                              "characterError": estimate - row["insertedAiCharacterFraction"]})
        if row["arm"] == "repeat":
            previous = observations.get(row["repeatOf"])
            if current and "label" in current and previous and "label" in previous:
                repeats.append({"id": row["id"], "before": previous["label"], "after": current["label"],
                                "maxFractionDelta": max(abs(previous[field] - current[field]) for field in RATES)})
        if row["arm"] in ("human", "draft", "rewrite") and current and "label" in current and row["id"] in local_observations:
            comparisons.append({"id": row["id"], "truth": row["origin"], "pangram": current["label"],
                                "local": local_observations[row["id"]]["label"]})
    times = sorted(result["elapsedMs"] for result in observations.values() if result["status"] == "scored")
    return {
        "pangram": audit_panels(rows, observations),
        "localBinary": {
            key: panel for key, panel in audit_panels(rows, local_observations).items() if key != "mixed"
        },
        "labelAgreement": {
            "comparedPureRows": len(comparisons),
            "disagreements": [row for row in comparisons if row["pangram"] != row["local"]],
        },
        "paired": matched_transitions(
            rows, observations, "rewrite",
            sum(item["arm"] == "rewrite" for item in corpus["collection"]["unavailable"]),
        ),
        "mixed": {
            "scored": len(mixed), "items": mixed, "inconsistentFractionIds": inconsistent_fractions,
            "wordMae": sum(abs(row["wordError"]) for row in mixed) / len(mixed) if mixed else None,
            "wordBias": sum(row["wordError"] for row in mixed) / len(mixed) if mixed else None,
            "characterMae": sum(abs(row["characterError"]) for row in mixed) / len(mixed) if mixed else None,
            "characterBias": sum(row["characterError"] for row in mixed) / len(mixed) if mixed else None,
        },
        "repeat": {"planned": sum(row["arm"] == "repeat" for row in rows), "completed": len(repeats),
                   "changedLabels": sum(row["before"] != row["after"] for row in repeats),
                   "largestFractionDelta": max((row["maxFractionDelta"] for row in repeats), default=None),
                   "observations": repeats},
        "numericCheck": preserve_numbers(by_id),
        "latency": {"scored": len(times),
                    "p50Ms": times[math.ceil(len(times) * 0.5) - 1] if times else None,
                    "p95Ms": times[math.ceil(len(times) * 0.95) - 1] if times else None},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("corpus", type=Path)
    parser.add_argument("pangram", type=Path)
    parser.add_argument("local", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--redacted", action="store_true", help="Read a public Pangram receipt instead of a private journal")
    parser.add_argument("--registration", required=True, help="Commit registering methods before data collection")
    args = parser.parse_args()
    corpus_bytes = args.corpus.read_bytes()
    pin = digest(corpus_bytes)
    corpus = json.loads(corpus_bytes)
    if (pin != (ROOT / "audit-1.sha256").read_text().strip()
            or corpus["protocolSha256"] != digest((ROOT / "audit-1-protocol.json").read_bytes())
            or any(digest(row["text"].encode()) != row["sha256"] for row in corpus["records"])):
        raise ValueError("Corpus or registered protocol changed")
    if len({row["id"] for row in corpus["records"]}) != len(corpus["records"]):
        raise ValueError("Duplicate observation identities")
    if not re.fullmatch(r"[a-f0-9]{40}", args.registration):
        raise ValueError("Provide a full method registration commit")
    local = json.loads(args.local.read_text())
    if local["corpusSha256"] != pin:
        raise ValueError("Local receipt corpus changed")
    # Model load and inference exceptions can contain local filesystem paths.
    for row in local["observations"]:
        if row["status"] == "failed":
            row.pop("detail", None)
    pangram = json.loads(args.pangram.read_text()) if args.redacted else observation_from_journal(corpus, pin, args.pangram)
    editorial = json.loads((ROOT / "audit-1-editorial-review.json").read_text())
    if editorial["corpusSha256"] != pin:
        raise ValueError("Editorial review corpus changed")
    publication = {
        "schema": "composer/authorship-audit-evidence/1", "edition": corpus["edition"],
        "registeredSource": args.registration, "corpusSha256": pin, "protocolSha256": corpus["protocolSha256"],
        "corpus": {"total": len(corpus["records"]), "collection": corpus["collection"]},
        "pangram": pangram, "local": local, "editorialReview": editorial, "analysis": summarise(corpus, pangram, local),
    }
    with args.output.open("x") as handle:
        json.dump(publication, handle, ensure_ascii=False, indent=2, allow_nan=False)
        handle.write("\n")


if __name__ == "__main__":
    main()
