"""Compare dated peer summaries and select low, typical and high observed posts.

python3 benchmarks/social/relative.py private-input.json > private-comparison.json
Provide a list of {handle, source, start, end, followers, n, median, mean, posts}.
Each optional post observation has an id, day, impressions and ageDays. Omitted
posts leave the examples empty. Keep account data outside the repository.
"""
from datetime import date
import json
import re
import sys
import math


def count(value):
    return type(value) is int and value >= 0


def compare(sample):
    start, end = [date.fromisoformat(sample[k]) for k in ("start", "end")]
    n = sample["n"]
    if not (start <= end and count(n) and sample["source"] and
            re.fullmatch(r"[a-zA-Z0-9_]{1,15}", sample["handle"])):
        raise ValueError("Check the account, source, sample size and dates")
    views = sample.get("median")
    average = sample.get("mean")
    followers = sample.get("followers")
    if not count(followers) or not followers:
        raise ValueError("Provide a positive follower denominator")
    for value in (views, average):
        if n == 0 and value is None:
            continue
        if not n or type(value) not in (float, int) or not math.isfinite(value) or value < 0:
            raise ValueError("Use observed values or null for an empty sample")
    observed = {}
    for row in sample.get("posts", []):
        key = row["id"]
        if not re.fullmatch(r"[0-9]{1,22}", key) or key in observed:
            raise ValueError("Check the post ID")
        if not (count(row["impressions"]) and count(row["ageDays"]) and
                start <= date.fromisoformat(row["day"]) <= end):
            raise ValueError("Check the observation and creation date")
        observed[key] = row
    if len(observed) > n:
        raise ValueError("More posts than the declared sample")
    eligible = sorted((r for r in observed.values() if r["ageDays"] >= 7),
                      key=lambda r: (r["impressions"], r["id"]))
    examples = {}
    if len(eligible) >= 3:
        typical = min(eligible[1:-1], key=lambda r: abs(r["impressions"] - views))
        for label, row in zip(("low", "nearestInterior", "high"), (eligible[0], typical, eligible[-1])):
            examples[label] = dict(id=row["id"], ageDays=row["ageDays"], impressions=row["impressions"],
                                   relative=row["impressions"] / views if views else None)
    return dict(handle=sample["handle"], source=sample["source"], start=start.isoformat(),
                end=end.isoformat(), n=n, medianPerThousand=1000 * views / followers if n else None,
                meanOverMedian=average / views if views else None, observed=len(observed),
                mature=len(eligible), examples=examples)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    with open(sys.argv[1]) as source:
        print(json.dumps([compare(row) for row in json.load(source)], indent=2, allow_nan=False))
