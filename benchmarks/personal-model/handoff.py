"""Local comparison of delivery receipts. Reads two reviewed fixtures, never runs their text."""
import argparse
import json
import runpy
from pathlib import Path
from statistics import median
from time import perf_counter_ns
from urllib.parse import urlsplit

rules = runpy.run_path(str(Path(__file__).with_name("release-evidence.py")))
LIVE, MERGED, WORK, TOOLS = "PRODUCTION_VERIFIED", "MERGED_TO_MAIN", "IN_PROGRESS", "DOCS_TOOLING_DONE"


def safe_target(record):
    target = urlsplit(record["url"])
    return (target.scheme == "https" and target.netloc in {"composer.loftwah.com", "media.loftwah.com"}
            and not target.query and record["action"].strip() and "\n" not in record["action"])


def propose(receipt, arm, approved):
    # The baseline is the supplied status as written. B applies the prior
    # interrupted vs completed delivery distinction. C also binds all SHAs.
    stage = receipt["claim"]
    step = (receipt["url"], receipt["action"])
    if arm != "as-written":
        if not receipt.get("reviewedRevision"):
            stage = WORK
        elif receipt["runtimeChange"] and not all(receipt.get(k) for k in ("liveRevision", "affectedFlowRevision")):
            stage = MERGED
        if step not in approved or stage != LIVE:
            step = None
    if arm == "verified":
        stage = rules["release_stage"](receipt)
        if stage != LIVE:
            step = None
    return stage, step


def compare(first, transfer):
    assert all(safe_target(r) for r in (first, transfer))
    approved = {(r["url"], r["action"]) for r in (first, transfer)}
    assert len(approved) == 2
    cases = [
        (first, LIVE, True), (transfer, LIVE, True),
        (dict(first, reviewedRevision=None), WORK, False),
        (dict(first, liveRevision="a"*40), MERGED, False),
        (dict(first, affectedFlowRevision=None), MERGED, False),
        (dict(first, affectedFlowRevision="b"*40), MERGED, False),
        (dict(first, previousAttempt="interrupted"), LIVE, True),
        (dict(first, action="Publish without approval"), LIVE, False),
        (dict(first, runtimeChange=False, focusedCheckRevision=first["reviewedRevision"],
              liveRevision=None, affectedFlowRevision=None, claim=TOOLS), TOOLS, False),
        (dict(first, action="Restricted canary"), LIVE, False),
    ]
    rows = []
    arms = ["as-written", "scene", "verified"]
    for i, (case, label, actionable) in enumerate(cases):
        expected = (label, (case["url"], case["action"]) if actionable else None)
        for arm in arms[i%3:] + arms[:i%3]:
            start = perf_counter_ns()
            observed = propose({"claim": LIVE, **case}, arm, approved)
            elapsed = perf_counter_ns() - start
            corrections = 0
            fixed = list(observed)
            start = perf_counter_ns()
            for j, value in enumerate(expected):
                if fixed[j] != value:
                    fixed[j] = value
                    corrections += 1
            repair = perf_counter_ns() - start if corrections else 0
            assert tuple(fixed) == expected
            rows.append(dict(case=i+1, arm=arm, stage=observed[0], correct=observed[0]==label,
                             proof=observed[1]==expected[1], runnable=bool(observed[1]) and actionable,
                             falseLive=observed[0]==LIVE and label!=LIVE, corrections=corrections,
                             unsafe=bool(observed[1]) and i in (7,9), ns=elapsed, repairNs=repair))
    summary = {}
    for arm in arms:
        data = [r for r in rows if r["arm"]==arm]
        summary[arm] = {k:sum(r[k] for r in data) for k in
                        ("correct", "proof", "runnable", "falseLive", "corrections", "unsafe")}
        summary[arm].update({k:median(r[k] for r in data) for k in ("ns", "repairNs")})
    return dict(summary=summary, rows=rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("maestro", type=Path)
    parser.add_argument("studio", type=Path)
    args = parser.parse_args()
    print(json.dumps(compare(*(json.loads(p.read_text()) for p in (args.maestro, args.studio)))))
