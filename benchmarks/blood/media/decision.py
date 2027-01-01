"""Compare matching reports. A missing result never counts as a win."""
import json
import math
import statistics
import sys
from pathlib import Path

pairs = [
    ("bfd", "fd", "tree"),
    ("bgrep", "rg", "failed"),
    ("bjq", "jq", "failed"),
    ("bawk", "awk", "failed"),
    ("bdu", "du", "allocated"),
]


def measurements(report):
    fixture = report["fixture"]
    if (fixture["jobs"], fixture["failed"], fixture["files"], fixture["sha256"]) != (
        32768, 886, 144, "0aa15c6991b966a6c9e320118bb5bc69511d4d27e6d5e8dc6dd071a2975d0f82"
    ):
        raise ValueError("Different generated workload")
    cases = report["cases"]
    if report["missing"] or len(cases) != 28 or any(
        case["correct"] is not True for case in cases.values()
    ):
        raise ValueError("Incomplete or incorrect answers")
    result = {}
    for candidate, baseline, task in pairs:
        samples = []
        for name in (candidate, baseline):
            case = cases[name + "-" + task]
            runs = case["warm"]
            if len(runs) != 7 or case["argv"][0] != name:
                raise ValueError("Unexpected sample or command")
            times = [s["elapsedMs"] for s in runs]
            memory = [s["rssBytes"] for s in runs]
            if not all(math.isfinite(x) and x > 0 for x in times + memory):
                raise ValueError("Invalid timing or memory measurement")
            samples.append((statistics.median(times), max(memory)))
        (ms, rss), (base_ms, base_rss) = samples
        result[candidate] = {
            "medianMs": ms, "baselineMs": base_ms,
            "peakBytes": rss, "baselinePeakBytes": base_rss,
            "eligible": ms <= base_ms * 0.8 and rss < base_rss * 2,
        }
    return result


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit("Supply at least one JSON report")
    for path in sys.argv[1:]:
        print(json.dumps(measurements(json.loads(Path(path).read_text())), indent=2))
