"""Compare reviewed phrases on official pages. Never change public records."""
import argparse
from zoneinfo import ZoneInfo
import concurrent.futures
from datetime import datetime
from email.utils import parsedate_to_datetime
import hashlib
import html.parser
import http.client
import json
import os
import pathlib
import re
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

root = pathlib.Path(__file__).resolve().parents[1]
records = json.loads((root / "src/editorial/opportunities/opportunities.json").read_text())
cache = root / "output/opportunity-review/state.json"
limit = 4_000_000


class Redirects(urllib.request.HTTPRedirectHandler):
    max_redirections = 3

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urlparse(newurl)
        # Another listing's publisher cannot supply evidence for this one.
        if target.scheme != "https" or target.netloc != req.host:
            raise ValueError("unexpected redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class VisibleText(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.ignore = None
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style"}:
            self.ignore = tag

    def handle_endtag(self, tag):
        if tag == self.ignore:
            self.ignore = None

    def handle_data(self, data):
        if not self.ignore:
            self.parts.append(data)


def normalise(value):
    return re.sub(r"\s+", " ", value.lower()).strip()


def digest(value):
    return hashlib.sha256(value.encode("utf8")).hexdigest()


def conditional(etag):
    return isinstance(etag, str) and re.fullmatch(r'(?:W/)?"[!#-~]{0,250}"', etag)


def acquire(record, previous, opener):
    request = urllib.request.Request(record["source"], headers={
        "User-Agent": "ComposerOpportunityReview/1.0 (+https://composer.loftwah.com/opportunities)"
    })
    if request.type != "https" or request.host != urllib.parse.urlparse(record["source"]).hostname:
        raise ValueError("invalid reviewed origin")
    etag = previous.get("etag")
    if conditional(etag) and previous.get("hash"):
        # Never forward conditional headers to a redirect destination.
        request.add_unredirected_header("If-None-Match", etag)
    try:
        result = opener.open(request, timeout=8)
    except urllib.error.HTTPError as error:
        with error:
            if error.code == 304 and request.has_header("If-none-match") and error.url == request.full_url:
                return {k: previous[k] for k in ("hash", "missing", "etag")}, 304, 0
            raise
    with result as response:
        if response.status != 200 or response.headers.get_content_type() not in ("text/html", "application/xhtml+xml"):
            raise ValueError("incomplete or unexpected response")
        payload = response.read(limit + 1)
        if len(payload) > limit or response.headers.get("Content-Length", str(len(payload))) != str(len(payload)):
            raise ValueError("invalid length")
        parser = VisibleText()
        parser.feed(payload.decode(response.headers.get_content_charset() or "utf-8", errors="replace"))
        parser.close()
        text = normalise(" ".join(parser.parts))
        missing = [i for i, marker in enumerate(record["sourceMarkers"]) if normalise(marker) not in text]
        snapshot = {"hash": digest(text), "missing": missing}
        etag = response.headers.get("ETag")
        if conditional(etag) and response.url == request.full_url:
            snapshot["etag"] = etag
        return snapshot, 200, len(payload)


def retry_time(error, now, failures):
    retry = now + min(86400, 900 * 2 ** (failures - 1))
    if not isinstance(error, urllib.error.HTTPError):
        return retry
    value = (error.headers or {}).get("Retry-After", "")
    if re.fullmatch("[0-9]{1,10}", value):
        return max(retry, now + int(value))
    try:
        return max(retry, int(parsedate_to_datetime(value).timestamp()))
    except (ValueError, TypeError, OSError, OverflowError):
        return retry


def review(record, saved, now, opener):
    # A new editorial rule needs fresh evidence even when the URL is unchanged.
    key = digest(json.dumps([record["source"], record["sourceMarkers"]]))
    previous = saved if saved.get("key") == key else {"key": key}
    row = {"id": record["id"], "verifiedOn": record["verifiedOn"], "lastRead": previous.get("lastRead")}
    for field in ("endsAt", "closesAt"):
        date = record.get(field)
        if date and datetime.fromisoformat(date.replace("Z", "+00:00")).timestamp() <= now:
            row["elapsed"] = field
            break
    if record.get("lastDay") and "elapsed" not in row:
        local_day = datetime.fromtimestamp(now, ZoneInfo("Australia/Melbourne")).date().isoformat()
        if local_day > record["lastDay"]:
            row["elapsed"] = "lastDay"
    if previous.get("retryAfter", 0) > now:
        return {**row, "state": "backoff", "retryAfter": previous["retryAfter"]}, previous
    try:
        evidence, status, size = acquire(record, previous, opener)
    except (OSError, ValueError, LookupError, http.client.HTTPException) as error:
        failures = min(previous.get("failures", 0) + 1, 8)
        retry = retry_time(error, now, failures)
        row.update(state="unavailable", retryAfter=retry,
                   reason="HTTP " + str(error.code) if isinstance(error, urllib.error.HTTPError) else "read failed")
        return row, {**previous, "failures": failures, "retryAfter": retry}
    change = "new"
    if "hash" in previous:
        change = "unchanged" if evidence["hash"] == previous["hash"] else "changed"
    missing = [record["sourceMarkers"][i] for i in evidence["missing"]]
    row.update(state="review-change" if missing else "markers-present", missing=missing,
               status=status, bytes=size, text=change, lastRead=now,
               recovered=bool(previous.get("failures")))
    return row, {"key": key, **evidence, "lastRead": now}


def save(state):
    with tempfile.NamedTemporaryFile("w", dir=cache.parent, delete=False) as pending:
        json.dump(state, pending)
    os.replace(pending.name, cache)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--id", action="append", choices=[r["id"] for r in records], help="Check only these listings")
    cli.add_argument("--remember", action="store_true", help="Compare with the last private read and back off on failure")
    args = cli.parse_args()
    chosen = [r for r in records if not args.id or r["id"] in args.id]
    if len({r["id"] for r in chosen}) != len(chosen):
        cli.error("Resolve duplicate opportunity IDs before checking.")
    if args.remember:
        import fcntl
        cache.parent.mkdir(exist_ok=True, parents=True)
        lock = cache.with_suffix(".lock").open("a")
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            cli.error("Another source review is in progress.")
    state = json.loads(cache.read_text()) if args.remember and cache.exists() else {}
    started = time.monotonic()

    def check(record):
        return review(record, state.get(record["id"], {}), int(time.time()), urllib.request.build_opener(Redirects()))

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(check, chosen))
    rows = [row for row, _ in results]
    if args.remember:
        state.update({row["id"]: snapshot for row, snapshot in results})
        save(state)
        print(json.dumps({"elapsedMs": round(1000*(time.monotonic()-started)),
                          "reads": sum(row["state"] != "backoff" for row in rows),
                          "modelCalls": 0, "rows": rows}, indent=2))
    else:
        print(json.dumps(rows, ensure_ascii=False, indent=2))
    sys.exit(int(any(row["state"] != "markers-present" for row in rows)))
