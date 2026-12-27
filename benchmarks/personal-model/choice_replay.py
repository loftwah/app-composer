"""Score a sealed local pair review. No generation or owner-store mutations.

Run python3 -B choice_replay.py sealed.json votes.jsonl > private-review.json.
The key has one row per case with id, discipline, episode, kind, impact and owner
(A, B, E for either, N for neither or null). Preserve changes as separate dated
rows. Each reviewer has two rows per case with model, case, reversed and raw.
"""
from collections import Counter
import json
import random
import sys

OUTCOMES = ("A", "B", "E", "N")


def normalise(vote, reverse):
    if vote not in (*OUTCOMES, "U", "invalid") or type(reverse) is not bool:
        raise ValueError("Check vote and orientation")
    return {"A": "B", "B": "A"}.get(vote, vote) if reverse else vote


def decisions(rows, ballots):
    ids = {row["id"] for row in rows}
    if not ids or len(ids) != len(rows) or any(r["owner"] not in (*OUTCOMES, None) for r in rows):
        raise ValueError("Check sealed rows")
    by_model = {}
    for ballot in ballots:
        key = (ballot["case"], ballot["reversed"])
        seen = by_model.setdefault(ballot["model"], {})
        if key[0] not in ids or key in seen:
            raise ValueError("Duplicate or unknown case")
        seen[key] = normalise(ballot["raw"], key[1])
    if len(by_model) < 2 or any(len(seen) != 2 * len(rows) for seen in by_model.values()):
        raise ValueError("Require complete paired votes from two or more reviewers")
    result = {}
    for row in rows:
        key = row["id"]
        votes = {model: [seen[key, False], seen[key, True]] for model, seen in by_model.items()}
        unique = {value for pair in votes.values() for value in pair}
        consensus = next(iter(unique)) if len(unique) == 1 else None
        result[key] = {"votes": votes,
                       "disagreement": len({tuple(pair) for pair in votes.values()}) > 1,
                       "consensus": consensus if consensus in OUTCOMES else None}
    return result


def evaluate(rows, ballots):
    predictions = decisions(rows, ballots)
    models = sorted(predictions[rows[0]["id"]]["votes"])

    def measure(group, rule):
        attempted = [(r["owner"], rule(predictions[r["id"]])) for r in group if r["owner"] is not None]
        calls = [a == b for a, b in attempted if b in OUTCOMES]
        return dict(known=len(attempted), answered=len(calls), correct=sum(calls),
                    accuracy=sum(calls)/len(calls) if calls else None,
                    coverage=len(calls)/len(attempted) if attempted else None)

    def score(group):
        return dict(first_position=measure(group, lambda p: "A"),
                    consensus=measure(group, lambda p: p["consensus"]),
                    stable={model: measure(group, lambda p: p["votes"][model][0]
                            if len(set(p["votes"][model])) == 1 else None) for model in models})

    # Rank without access to owner outcomes. Prefer high impact and a fresh episode
    # within the same disagreement tier. The queue is a retrospective simulation.
    def order():
        pool = list(rows)
        seen = set()
        while pool:
            row = max(pool, key=lambda r: (predictions[r["id"]]["disagreement"],
                                           r["episode"] not in seen, r["impact"]))
            seen.add(row["episode"])
            pool.remove(row)
            yield row

    def review(pool):
        chosen = list(pool)[:3]
        assessed = score(chosen)["consensus"]
        return dict(episodes=len({r["episode"] for r in chosen}),
                    known=assessed["known"], mistakes=assessed["answered"]-assessed["correct"],
                    known_deferred=assessed["known"]-assessed["answered"])

    sampled = list(rows)
    random.Random(2008).shuffle(sampled)
    return dict(overall=score(rows),
                strata={k: {v: score([r for r in rows if r[k] == v]) for v in sorted({r[k] for r in rows})}
                        for k in ("discipline", "kind")},
                review={"random": review(sampled), "prioritised": review(order())},
                order_changes={m: sum(len(set(p["votes"][m])) > 1 for p in predictions.values()) for m in models},
                raw_counts={m: Counter(b["raw"] for b in ballots if b["model"] == m) for m in models},
                disagreements=sum(p["disagreement"] for p in predictions.values()),
                deferred=sum(p["consensus"] is None for p in predictions.values()),
                total=len(rows))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    with open(sys.argv[1]) as key_file, open(sys.argv[2]) as votes_file:
        print(json.dumps(evaluate(json.load(key_file), [json.loads(line) for line in votes_file]), indent=2))
