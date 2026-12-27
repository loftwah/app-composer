"""Offline paired X experiment replay. Inputs and outputs remain private.

python3 benchmarks/social/replay.py REGISTRY.json OBSERVATIONS.json > REVIEW.json
The registry lists hypotheses, two arms and thresholds. Each observation is one
post or one whole day with a stable block, arm and unique unit ID. Empty samples
stay unmeasured. No credentials, platform interactions or publishing.
"""
from collections import defaultdict
from statistics import mean, median
import json
import math
import sys

MEASURES = ("impressions", "bookmarks", "replies", "clicks", "conversions",
            "daily_total", "minutes", "enjoyment", "post_median")


def number(value):
    return type(value) in (float, int) and math.isfinite(value) and value >= 0


def summary(rows):
    if not rows:
        return None
    result = {"units": len(rows)}
    for k in MEASURES:
        sample = [r[k] for r in rows if r.get(k) is not None]
        if not all(number(v) for v in sample):
            raise ValueError("Metrics must be nonnegative numbers or null")
        result[k] = {"n": len(sample), "median": median(sample) if sample else None}
        if k in ("bookmarks", "replies", "clicks", "conversions"):
            exposure = sum(r["impressions"] for r in rows if r.get(k) is not None)
            result[k]["per_1000"] = 1000 * sum(sample) / exposure if exposure else None
    views = sorted(r["impressions"] for r in rows)
    result["total"] = sum(views)
    result["mean_without_top_5"] = mean(views[:-5]) if len(rows) > 5 else None
    result["share_1000"] = sum(v >= 1000 for v in views) / len(rows)
    return result


def replay(plan, rows):
    primary = plan["primary"]
    if plan["mode"] not in ("historical", "pilot"):
        raise ValueError("Choose historical or pilot")
    if primary not in MEASURES or plan["unit"] not in ("day", "post"):
        raise ValueError("Unknown measure or unit")
    if not (type(plan["pairs"]) is int and plan["pairs"] >= 2 and
            number(plan["hours"]) and plan["hours"] > 0 and number(plan["lift"]) and plan["lift"] > 0):
        raise ValueError("Set the pair count, age and improvement before running")
    pairs = defaultdict(dict)
    seen = set()
    rejected = defaultdict(int)
    for row in rows:
        if row["arm"] not in ("test", "reference") or not row["id"] or row["id"] in seen:
            raise ValueError("Use a unique unit once per experiment")
        seen.add(row["id"])
        if row.get("status") != "observed":
            rejected["not_observed"] += 1
            continue
        if not row["block"] or row["arm"] in pairs[row["block"]]:
            raise ValueError("Duplicate or missing block assignment")
        if not number(row.get("impressions")) or not number(row.get(primary)):
            rejected["missing_metric"] += 1
            continue
        if plan["mode"] == "pilot":
            if not all(row.get(k) for k in ("receipt", "revision", "campaign", "audience")):
                rejected["missing_receipt_or_context"] += 1
                continue
            if not number(row.get("hours")) or abs(row["hours"] - plan["hours"]) > 1:
                rejected["outside_window"] += 1
                continue
            other = next(iter(pairs[row["block"]].values()), None)
            if other and (other["campaign"] != row["campaign"] or other["audience"] != row["audience"]
                          or other["receipt"] == row["receipt"]):
                raise ValueError("Match audience and campaign with independent receipts")
        pairs[row["block"]][row["arm"]] = row
    matched = [pair for pair in pairs.values() if len(pair) == 2]
    rejected["unpaired"] = sum(len(pair) for pair in pairs.values() if len(pair) != 2)
    results = {arm: summary([p[arm] for p in matched]) for arm in ("test", "reference")}
    delta = [p["test"][primary] - p["reference"][primary] for p in matched]
    state = "insufficient"
    if len(delta) >= plan["pairs"]:
        state = "descriptive"
        if plan["mode"] == "pilot":
            state = ("review for repeat" if median(delta) >= plan["lift"] else
                     "stop" if median(delta) < 0 else "revise")
    return dict(results, pairs=len(delta), median_difference=median(delta) if delta else None,
                positive=sum(d > 0 for d in delta), status=state, excluded=dict(rejected))


def run(plans, samples):
    if len(plans) != len({p["id"] for p in plans}) or set(samples) - {p["id"] for p in plans}:
        raise ValueError("Check experiment IDs")
    return {p["id"]: replay(p, samples.get(p["id"], [])) for p in plans}


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    with open(sys.argv[1]) as registry, open(sys.argv[2]) as observations:
        print(json.dumps(run(json.load(registry), json.load(observations)), indent=2))
