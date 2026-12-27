"""Compare editorial discovery with audience size on the same observations.

python3 benchmarks/social/discovery.py < private-input.json > private-results.json

Input is a JSON list of unique records. Use opaque string keys. The five scores
are accomplishment (0–3), originality (0–2), contribution (0–3), relevance
(0–2) and surprise (0–2). The optional independent novelty vote (0–2) has
half weight. Omit audience when it is unknown. Keep both files private.
"""
import json
import sys


def bounded(n, limit):
    return type(n) is int and 0 <= n <= limit


def compare(rows, k=10):
    if type(k) is not int or k < 1:
        raise ValueError("Expected a positive shortlist length")
    base, assisted, audience = {}, {}, {}
    for row in rows:
        key, scores = row["key"], row["scores"]
        if not isinstance(key, str) or not key.strip() or key in base:
            raise ValueError("Provide unique nonempty string keys")
        vote = row.get("novelty", 0)
        limits = (3, 2, 3, 2, 2)
        if len(scores) != len(limits) or not bounded(vote, 2) or not all(
            bounded(n, limit) for n, limit in zip(scores, limits)
        ):
            raise ValueError("Score outside the rubric")
        base[key] = sum(scores)
        assisted[key] = base[key] + vote / 2
        count = row.get("audience")
        if count is not None:
            if type(count) is not int or count < 0:
                raise ValueError("Audience must be a nonnegative integer or null")
            audience[key] = count

    def rank(keys, values):
        return sorted(keys, key=lambda key: (-values[key], key))

    def overlap(a, b):
        return dict(k=min(k, len(a), len(b)), common=len(set(a[:k]).intersection(b[:k])))

    overall = rank(base, assisted)
    unassisted = rank(base, base)
    matched = rank(audience, assisted)
    counts = rank(audience, audience)
    return dict(overall=overall, scores=assisted, unassisted=unassisted, matched=matched,
                counts=counts, missing=len(base) - len(audience),
                countOverlap=overlap(matched, counts), voteOverlap=overlap(overall, unassisted))


if __name__ == "__main__":
    json.dump(compare(json.load(sys.stdin)), sys.stdout, indent=2)
