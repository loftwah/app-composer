"""Read local X Content and Overview CSVs. Write the report only to a private path.

python3 scripts/review-x-outcomes.py CONTENT.csv OVERVIEW.csv > PRIVATE.md
python3 scripts/review-x-outcomes.py --coverage WIDE.csv WEEK1.csv WEEK2.csv ... > PRIVATE.md
Use matching account and date filters. Neither input nor output belongs in Git.
"""
import csv
import datetime as dt
import hashlib
from pathlib import Path
import re
import statistics
import sys

DOMAIN = re.compile(r"(?<![\w@.-])(maestro|composer|media|ready|spin)\.loftwah\.com(?=[/\s?#…]|$)\S*", re.I)
FIELDS = ["Impressions", "URL Clicks", "Profile visits", "New follows", "Bookmarks", "Likes"]


def day(row):
    return dt.datetime.strptime(row["Date"], "%a, %b %d, %Y").date()


def metric(row, key):
    if not row[key].isdecimal():
        raise ValueError(f"Missing or invalid {key}")
    return int(row[key])


def stats(label, posts):
    if not posts:
        return f"| {label} | 0 | — | — | — | — | — | — | — | — |"
    views, clicks, profiles, follows, saves, likes = [
        sum(metric(p, k) for p in posts) for k in FIELDS]
    rate = f"{1000*clicks/views:.2f}" if views else "—"
    med = statistics.median(metric(p, "URL Clicks") for p in posts)
    return f"| {label} | {len(posts)} | {views:,} | {clicks:,} | {rate} | {med:g} | {profiles:,} | {follows:,} | {saves:,} | {likes:,} |"


def review(posts, daily):
    dates = {day(row) for row in daily}
    if not posts or len(dates) != len(daily) or not dates:
        raise ValueError("Provide posts and one row per overview day")
    start, end = min(dates), max(dates)
    if (end-start).days + 1 != len(dates):
        raise ValueError("Missing overview dates")
    accounts = set()
    ids = set()
    seen = []
    for row in posts:
        post_id = row["Post id"]
        link = re.fullmatch(r"https://x\.com/([A-Za-z0-9_]{1,15})/status/([0-9]+)", row["Post Link"])
        if not link or link[2] != post_id or post_id in ids or day(row) not in dates:
            raise ValueError("Check post IDs, dates and export scope")
        accounts.add(link[1].lower())
        ids.add(post_id)
        text = row["Post text"].strip()
        match = DOMAIN.search(text)
        if match:
            seen.append((row, match[1].lower(), match.end() == len(text)))
    if len(accounts) != 1:
        raise ValueError("Use one account")
    result = [f"# X to Maestro · @{accounts.pop()} · private",
              f"{start} to {end} inclusive · {len(dates)} overview days · {len(posts)} distinct exported posts",
              "## What did readers do?",
              "**Account totals**  " + " · ".join(f"{sum(metric(r,k) for r in daily):,} {k.lower() if k != 'Create Post' else 'posts created'}" for k in
                   ("Impressions", "Profile visits", "New follows", "Unfollows", "Create Post")),
              "The overview counts activity during the window. The content table uses only returned post IDs. The two totals can differ. Check the selected account on both exports because Overview omits its handle.",
              "## Where did people click?",
              "| X content | Posts | Impressions | URL clicks | Per 1,000 impressions | Median clicks per post | Profile visits | New follows | Bookmarks | Likes |\n"
              "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
              stats("All exported", posts),
              stats("Maestro family", [r for r, _, _ in seen])]
    for domain in sorted({d for _, d, _ in seen}):
        result.append(stats(domain + ".loftwah.com", [r for r, d, _ in seen if d == domain]))
    for label, series in [("Articles", "/articles/"), ("Other pages", "")]:
        result.append(stats(label, [r for r, _, _ in seen
                                    if ("/articles/" in DOMAIN.search(r["Post text"]).group()) == bool(series)]))
    for label, flag in [("Address last", True), ("More text after", False)]:
        result.append(stats(label, [r for r, _, last in seen if last == flag]))
    for label, lo, hi in [("0–6 days old", 0, 7), ("7–27 days", 7, 28), ("28+ days", 28, 99999)]:
        result.append(stats(label, [r for r, _, _ in seen if lo <= (end-day(r)).days < hi]))
    result.extend(["", "The articles group needs a visible /articles/ path. Other pages include shortened addresses without a visible path. The first displayed maestro, composer, media, ready or spin address under loftwah.com in each post determines its group. Position uses displayed text, including shortened links. Age is measured at the last export date. Rates divide total URL clicks by total impressions. Median clicks give each post equal weight.",
                   "", "## Check the posts", "",
                   "| X post | Age in days | First host | Address last | Impressions | URL clicks |",
                   "|---|---:|---|---|---:|---:|"])
    for r, host, last in sorted(seen, key=lambda item: -metric(item[0], "URL Clicks")):
        result.append(f"| [{day(r)}]({r['Post Link']}) | {(end-day(r)).days} | {host} | {'Yes' if last else 'No'} | {r['Impressions']} | {r['URL Clicks']} |")
    result.extend(["", "## Where the evidence ends", "",
                   "A URL click can belong to any link in the post. X does not identify the clicked destination here. Impressions can repeat. Differences by placement combine audience, topic and age. This comparison cannot establish which placement works better.", "",
                   "For the next authorised post, keep its public ID alongside the exact Share campaign, artwork revision and tagged landing URL. Compare the same seven full days of X clicks and eligible product completions. Count an owned deployment only with a matching release receipt. Keep test visits out of the audience total."])
    return "\n\n".join(result[:6]) + "\n\n" + "\n".join(result[6:])


def load(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def coverage(paths):
    """Compare a wide X export against adjacent segments without assuming completeness."""
    account = None
    previous = None
    segments = {}
    evidence = []
    for i, path in enumerate(paths):
        match = re.fullmatch(r"account_analytics_content_(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})\.csv", path.name)
        if not match:
            raise ValueError("Use the original X Content filenames with both dates")
        start, end = map(dt.date.fromisoformat, match.groups())
        if i == 0:
            first, last = start, end
        elif (first if i == 1 else previous + dt.timedelta(days=1)) != start:
            raise ValueError("Use consecutive exports in date order without gaps or overlaps")
        if end < start or end > last:
            raise ValueError("Check the content window")
        previous = end
        rows = load(path)
        ids = {}
        for row in rows:
            key = row["Post id"]
            link = re.fullmatch(r"https://x\.com/([A-Za-z0-9_]{1,15})/status/([0-9]+)", row["Post Link"])
            if not link or link[2] != key or key in ids or (i and key in segments):
                raise ValueError("Duplicate or inconsistent post ID")
            account = account or link[1].lower()
            if link[1].lower() != account or not start <= day(row) <= end:
                raise ValueError("Mixed accounts or rows outside the selected dates")
            ids[key] = metric(row, "Impressions")
        if i == 0:
            wide = ids
        else:
            segments.update(ids)
        evidence.append(f"| {start} | {end} | {len(ids)} | {len(set(day(r) for r in rows))} | {hashlib.sha256(path.read_bytes()).hexdigest()} |")
    if previous != last or not wide or not segments:
        raise ValueError("Provide nonempty exports covering the same period")
    common = wide.keys() & segments.keys()
    return "\n".join([
        f"# X export coverage · @{account} · private", "",
        f"{len(wide)} IDs across the full window and {len(segments)} across the consecutive exports.",
        f"{len(common)} shared, {len(wide)-len(common)} only in the full window and {len(segments)-len(common)} only in the segments.",
        f"Impression totals differ for {sum(wide[k] != segments[k] for k in common)} shared IDs.",
        "Counts can change between exports. Neither source proves complete coverage. Match the dates, account and filters before comparing performance.",
        "", "| From | Through | IDs | Days represented | SHA-256 |", "|---|---|---:|---:|---|", *evidence,
    ])


if __name__ == "__main__":
    if sys.argv[1:2] == ["--coverage"] and len(sys.argv) >= 5:
        print(coverage(list(map(Path, sys.argv[2:]))))
    elif len(sys.argv) == 3:
        paths = list(map(Path, sys.argv[1:]))
        print(review(*map(load, paths)))
        for name, path in zip(("Content", "Overview"), paths):
            print(f"\n{name} SHA-256 `{hashlib.sha256(path.read_bytes()).hexdigest()}`")
    else:
        sys.exit(__doc__)
