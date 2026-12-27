"""Read the public opportunity directory and exercise a disposable review queue."""
import hashlib
import http.client
import json
import math
import statistics
import time

ROUTE = "/opportunities/data.json?limit=3"


def sample(get):
    values = []
    started = time.monotonic()
    for _ in range(12):
        tick = time.monotonic()
        data = get(ROUTE)
        values.append(round((time.monotonic() - tick) * 1000, 2))
        if data["schema"] != "composer.opportunities/1" or len(data["items"]) != 3:
            raise ValueError("Unexpected public catalogue")
        digest = hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()
        if len(values) > 1 and digest != expected:
            raise ValueError("Catalogue changed mid-run")
        expected = digest
    return {"p50Ms": round(statistics.median(values), 3), "p95Ms": sorted(values)[math.ceil(.95 * len(values))-1],
            "sequentialPerSecond": round(len(values) / (time.monotonic()-started), 2),
            "samplesMs": values, "sha256": digest}


def managed():
    def get(path):
        conn = http.client.HTTPSConnection("composer.loftwah.com", timeout=10)
        try:
            conn.request("GET", path)
            response = conn.getresponse()
            if path == "/_emdash/admin":
                return response.status
            if response.status != 200:
                raise ValueError(f"Public read failed: {response.status}")
            return json.loads(response.read())
        finally:
            conn.close()
    before = get("/build.json")["commit"]
    result = sample(get)
    result["commit"] = before
    result["anonymousAdminStatus"] = get("/_emdash/admin")
    if result["anonymousAdminStatus"] not in (302, 401, 403):
        raise ValueError("Unexpected anonymous admin response")
    if get("/build.json")["commit"] != before:
        raise ValueError("Managed build changed during sampling")
    return result
