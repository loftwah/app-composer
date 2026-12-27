"""Offline creator history comparison. See history.md for the import contract."""
import argparse
from collections import defaultdict
from datetime import datetime, timedelta
from hashlib import sha256
from html import escape
import json
from pathlib import Path
from statistics import median
from urllib.parse import urlsplit

VERSION = "history-v1"
MINIMUM = 5
MATURE = timedelta(days=7)


def timestamp(value):
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.utcoffset() is None:
        raise ValueError("Include a timezone")
    return parsed


def required(record, *keys):
    if any(not isinstance(record.get(k), str) or not record[k].strip() for k in keys):
        raise ValueError(f"Expected nonempty text in {keys}")


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=True, allow_nan=False)


def analyse(data):
    required(data, "project", "question", "revision", "coverage", "inspection", "rights")
    if data["selection"] not in ("history", "partial", "viral"):
        raise ValueError("Declare the sampling method")
    start, end = map(timestamp, (data["start"], data["end"]))
    if start >= end or not 1 <= len(data["posts"]) <= 250:
        raise ValueError("Choose a valid window and 1–250 observations")
    sources = defaultdict(list)
    for row in data["posts"]:
        required(row, "platform", "creator", "id", "metric", "content", "url", "source")
        link = urlsplit(row["url"])
        if link.scheme != "https" or not link.hostname or link.username is not None:
            raise ValueError("Provide a public HTTPS source link")
        if row["paid"] not in ("paid", "organic", "unknown"):
            raise ValueError("Declare distribution or use unknown")
        if type(row.get("revoked", False)) is not bool:
            raise ValueError("Revocation must be a boolean")
        if row.get("views") is not None and (type(row["views"]) is not int or row["views"] < 0):
            raise ValueError("Views must be nonnegative integers or missing")
        if row.get("captured") is not None and timestamp(row["captured"]) < timestamp(row["published"]):
            raise ValueError("Capture predates publication")
        samples = sources[row["platform"], row["id"]]
        if samples and (samples[0]["creator"], samples[0]["published"]) != (row["creator"], row["published"]):
            raise ValueError("Conflicting source identity")
        if row not in samples:
            samples.append(row)

    records, groups, excluded = [], defaultdict(list), {}
    for key, samples in sorted(sources.items()):
        if any(s.get("captured") is None for s in samples):
            idx = len(records)
            records.append(dict(current=dict(samples[0], views=None), observations=samples))
            excluded[idx] = "revoked" if any(s.get("revoked") for s in samples) else "unknown capture time"
            continue
        samples.sort(key=lambda s: timestamp(s["captured"]))
        if len({timestamp(s["captured"]) for s in samples}) != len(samples):
            raise ValueError("Correct conflicting captures in a new revision")
        r = samples[-1]
        idx = len(records)
        records.append(dict(current=r, observations=samples))
        published = timestamp(r["published"])
        if any(s.get("revoked") for s in samples):
            excluded[idx] = "revoked"
        elif not start <= published < end:
            excluded[idx] = "outside window"
        elif data["selection"] == "viral":
            excluded[idx] = "selected for popularity"
        elif timestamp(r["captured"]) - published < MATURE:
            excluded[idx] = "under seven days"
        elif r.get("views") is None:
            excluded[idx] = "missing count"
        else:
            groups[r["platform"], r["creator"], r["metric"], r["paid"]].append(idx)

    for members in groups.values():
        seen = set()
        for idx in sorted(members, key=lambda i: timestamp(records[i]["current"]["published"])):
            content = records[idx]["current"]["content"]
            if content in seen:
                excluded[idx] = "reupload"
            seen.add(content)
        eligible = [i for i in members if i not in excluded]
        for i in eligible:
            baseline = [j for j in eligible if j != i]
            record = records[i]
            record["baseline"] = baseline
            center = median(records[j]["current"]["views"] for j in baseline) if baseline else None
            record["median"] = center
            if len(baseline) < MINIMUM:
                record["reason"] = "fewer than five matching references"
            elif not center:
                record["reason"] = "zero median"
            else:
                record["lift"] = record["current"]["views"] / center
    for i, reason in excluded.items():
        records[i]["reason"] = reason
    digest = sha256(canonical([VERSION, data]).encode()).hexdigest()
    return dict(method=VERSION, fingerprint=digest, records=records,
                scope={k: v for k, v in data.items() if k != "posts"})


def render(report):
    scope = report["scope"]
    records = report["records"]
    h = lambda value: escape(str(value))
    page = ["""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Private creator comparison</title>
<style>
body{margin:2rem auto;padding:0 1rem;max-width:58rem;font:1rem/1.6 system-ui;color:#192639;background:white;overflow-wrap:anywhere}
h1,h2{line-height:1.15}h2{border-top:1px solid #bbc6d2;padding-top:1rem}
a{color:#004da2}a:focus-visible,summary:focus-visible{outline:3px solid #9a3d09}
table{width:100%;table-layout:fixed;border-collapse:collapse;font-variant-numeric:tabular-nums}
caption{text-align:left;font-weight:bold;padding:1rem 0}td,th{padding:.4rem .2rem;text-align:left;border-bottom:1px solid #bbc6d2}
summary{cursor:pointer;padding:.5rem 0}li{margin-bottom:.6rem}article:target{outline:3px solid #9a3d09}
</style><main id="start">""",
            f'<p>Private · {h(scope["project"])} · {h(scope["revision"])}</p>',
            f'<h1>{h(scope["question"])}</h1>',
            f'<p>{h(scope["start"])} to {h(scope["end"])} (exclusive) · {h(scope["selection"])} · {len(records)} unique posts</p>',
            *[f"<p>{h(scope[k])}</p>" for k in ("coverage", "inspection", "rights")],
            """<p>Lift divides the observed count by the median of at least five other posts
from the same creator, platform, metric and distribution group. Each needs seven days.
These cumulative counts can cover different ages. Unknown distribution may include paid reach.
A partial sample can miss ordinary posts. Comparisons describe the sample only.</p>"""]
    groups = defaultdict(list)
    for i, record in enumerate(records):
        r = record["current"]
        groups[tuple(r[k] for k in ("platform", "creator", "metric", "paid"))].append(i)
    for key, members in sorted(groups.items()):
        page.append(f'<table><caption>{h(" · ".join(key))}</caption><thead><tr><th>Post</th><th>Count</th><th>Median</th><th>Lift</th></tr></thead><tbody>')
        for i in sorted(members, key=lambda j: -records[j].get("lift", -1)):
            rec = records[i]
            label = f'{rec["lift"]:.2f}×' if "lift" in rec else "See note"
            values = [None if rec.get("reason") == "revoked" else rec["current"].get("views"), rec.get("median")]
            cells = "".join(f'<td>{h(n) if n is not None else "—"}</td>' for n in values)
            page.append(f'<tr><th scope="row"><a href="#post-{i}">#{i+1}</a></th>{cells}<td>{label}</td></tr>')
        page.append("</tbody></table>")
    page.append("<h2>Source observations</h2>")
    for i, record in enumerate(records):
        r = record["current"]
        page.append(f'<article id="post-{i}"><h3>#{i+1} · {h(r["creator"])} · {h(r["published"])}</h3>')
        if "reason" in record:
            page.append(f'<p>Comparison unavailable · {h(record["reason"])}</p>')
        if record.get("reason") != "revoked":
            page.append(f'<a rel="noreferrer" href="{h(r["url"])}">Inspect source {h(r["id"])}</a><ul>')
            for s in record["observations"]:
                page.append(f'<li>{h(s.get("captured") or "Time unknown")} · {h(s["source"])} · {h(s.get("views") if s.get("views") is not None else "unavailable")} {h(s["metric"])}</li>')
            page.append('</ul>')
        indices = record.get("baseline", [])
        if indices:
            links = " · ".join(f'<a href="#post-{j}">#{j+1}</a>' for j in indices)
            page.append(f'<details><summary>Compare with {len(indices)} posts</summary>{links}</details>')
        page.append('<a href="#start">Back to comparison</a></article>')
    page.append(f'<p>{h(report["method"])} · {h(report["fingerprint"])}</p></main></html>')
    return "\n".join(page)


def save(data, output):
    report = analyse(data)
    folder = output / report["fingerprint"]
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    for name, body in (("report.json", canonical(report)), ("index.html", render(report))):
        path = folder / name
        try:
            with path.open("x", encoding="utf-8") as f:
                f.write(body)
        except FileExistsError:
            if path.read_text(encoding="utf-8") != body:
                raise ValueError("Existing report differs. Preserve it and choose another output directory.")
    return folder


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    print(save(json.loads(args.input.read_text(encoding="utf-8")), args.output))
