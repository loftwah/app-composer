"""Offline, read-only scene retrieval study. The output contains private IDs."""
from collections import Counter
from hashlib import sha256
import json
import math
from pathlib import Path
import re
import sqlite3
import statistics
import subprocess
import time

import numpy as np

ACCESS = "private_work_and_creative"
ARMS = ("keyword", "scene", "hybrid", "reranked", "manual")
ALIASES = {"crash out": "crash", "burnt out": "burnout", "burn out": "burnout",
           "overwhelmed": "overwhelm", "freaking out": "overwhelm"}
STOP = set("the and an of did in was to what how for or this that when where with "
           "about who which his is as find example before later work it both".split())


def digest(path):
    h = sha256()
    with Path(path).open("rb") as f:
        for part in iter(lambda: f.read(65536), b""):
            h.update(part)
    return h.hexdigest()


def terms(text, aliases=False):
    text = text.lower()
    if aliases:
        for phrase, word in ALIASES.items():
            text = text.replace(phrase, word)
    return list(dict.fromkeys(w for w in re.findall(r"[^\W_]+", text) if len(w) > 1))[:32]


def embed(model, texts):
    """Installed CPU weights. Keep the corpus out of argv, logs and files."""
    payload = "\n".join(" ".join(t.split()) for t in texts)
    command = ["llama-embedding", "--offline", "-m", str(model), "-ngl", "0",
               "-t", "2", "-tb", "2", "-f", "/dev/stdin", "--embd-output-format", "array"]
    proc = subprocess.run(command, input=payload.encode(), stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, timeout=30, env={"PATH": "/usr/bin:/opt/homebrew/bin:/usr/local/bin"})
    if proc.returncode:
        raise RuntimeError("Offline embedding failed")
    vectors = np.asarray(json.loads(proc.stdout), dtype=np.float32)
    if vectors.shape != (len(texts), 384) or not np.isfinite(vectors).all():
        raise ValueError("Unexpected vectors")
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    if not np.all(norms > 0):
        raise ValueError("Empty vectors")
    return vectors / norms


def eligible(case, docs):
    # This snapshot grants discovery only. No text is cleared for publication.
    if case["use"] != "discovery":
        return set()
    return {key for key, d in docs.items() if d["last"] <= case["cutoff"]}


def metadata(conn):
    docs = {}
    for row in conn.execute("""
        SELECT s.*, e.id AS source_id, e.date_melbourne, e.author_review, e.audience,
               e.sha256, e.text
        FROM scenes s JOIN scene_excerpt x ON s.id=x.scene_id
        JOIN excerpts e ON x.excerpt_id=e.id WHERE s.access=? ORDER BY s.id,x.position
    """, (ACCESS,)):
        if row["audience"] != "private" or row["author_review"] != "pending":
            raise ValueError("Changed access or review status. Requalify the snapshot.")
        if sha256(row["text"].encode()).hexdigest() != row["sha256"]:
            raise ValueError("Source integrity mismatch")
        if not row["first_date"] <= row["date_melbourne"] <= row["last_date"]:
            raise ValueError("Invalid source date")
        doc = docs.setdefault(row["id"], {
            "first": row["first_date"], "last": row["last_date"], "sources": [],
            "summary": " ".join(row[k] or "" for k in
                                ("title", "situation", "reaction", "response", "reported_outcome"))
        })
        doc["sources"].append(row["source_id"])
    return docs


def search(conn, query, arm, allowed):
    """Mirror the installed keyword rule and the context-only scene branch."""
    words = terms(query, aliases=arm == "scene")
    if not words:
        return []
    match = " OR ".join('"' + w + '"' for w in words)
    if arm == "keyword":
        sql = """SELECT x.scene_id FROM excerpt_fts f
                 JOIN scene_excerpt x ON x.excerpt_id=f.excerpt_id
                 WHERE excerpt_fts MATCH ? ORDER BY bm25(excerpt_fts),x.scene_id"""
    else:
        sql = """SELECT f.scene_id FROM scene_fts f JOIN scenes s ON s.id=f.scene_id
                 WHERE scene_fts MATCH ? ORDER BY bm25(scene_fts)"""
    return list(dict.fromkeys(s for s, in conn.execute(sql, (match,)) if s in allowed))


def rank(conn, case, query, arm, docs, matrix, encoder):
    allowed = eligible(case, docs)
    if not allowed:
        return []
    if arm not in ARMS:
        raise ValueError("Unknown arm")
    if arm == "manual":
        return [s for s in case["gold"] if s in allowed]
    if arm == "keyword":
        return search(conn, query, "keyword", allowed)[:5]
    scenes = search(conn, query, "scene", allowed)
    if arm == "scene":
        return scenes[:5]
    hits = search(conn, query, "keyword", allowed)
    cosine = np.sum(matrix * encoder([query])[0], axis=1, dtype=np.float64)
    if not np.isfinite(cosine).all() or np.max(np.abs(cosine)) > 1.00001:
        raise ValueError("Invalid cosine similarity")
    similarity = dict(zip(docs, cosine))
    semantic = sorted(allowed, key=lambda s: (-similarity[s], s))
    scores = Counter()
    for ranking in (hits, scenes, semantic):
        for i, s in enumerate(ranking[:10]):
            scores[s] += 1 / (10 + i)
    fused = sorted(scores, key=lambda s: (-scores[s], s))
    if arm == "hybrid":
        return fused[:5]
    content = set(terms(query)) - STOP
    if not content:
        return []
    weights = {}
    for s in fused[:10]:
        overlap = len(content.intersection(terms(docs[s]["summary"]))) / len(content)
        if similarity[s] >= .34 or (overlap >= .2 and similarity[s] >= .15):
            weights[s] = scores[s] + .35 * overlap + .45 * similarity[s]
    return sorted(weights, key=lambda s: (-weights[s], s))[:5]


def labels(conn, case, docs):
    if len(case["gold"]) > 5 or set(case["gold"]) - eligible(case, docs):
        raise ValueError("Invalid targets for cutoff or audience")
    for key, sources in case["gold"].items():
        if not sources or docs[key]["sources"] != sources:
            raise ValueError("Unverified source link")
    if case["kind"] == "exact":
        source = next(iter(case["gold"].values()))[0]
        text, = conn.execute("SELECT text FROM excerpts WHERE id=?", (source,)).fetchone()
        return " ".join(text.split()[:10])
    return case["query"]


def measure(case, found, docs, ms):
    gold = set(case["gold"])
    got = set(found)
    return dict(id=case["id"], kind=case["kind"], found=found, ms=round(ms, 3),
                recall=len(got & gold) / len(gold) if gold else None,
                complete=gold <= got if gold else None, abstained=not got,
                wrongEra=sum(docs[s]["last"] > case["cutoff"] for s in found),
                wrongUse=len(got - eligible(case, docs)), wrongSpeaker=None,
                unknownSpeaker=len(found))


def aggregate(rows):
    answerable = [r for r in rows if r["recall"] is not None]
    novel = [r for r in answerable if r["kind"] != "exact"]
    unknown = [r for r in rows if r["recall"] is None]
    def mean(group, key):
        return round(statistics.mean(r[key] for r in group), 4) if group else None
    return dict(n=len(rows), recall=mean(answerable, "recall"),
                complete=mean(answerable, "complete"), novel=mean(novel, "recall"),
                byKind={k: mean([r for r in answerable if r["kind"] == k], "recall")
                        for k in sorted({r["kind"] for r in answerable})},
                abstained=sum(r["abstained"] for r in rows),
                correctAbstentions=sum(r["abstained"] for r in unknown),
                wrongSpeaker=None, unknownSpeaker=sum(r["unknownSpeaker"] for r in rows),
                wrongEra=sum(r["wrongEra"] for r in rows), wrongUse=sum(r["wrongUse"] for r in rows),
                p95ms=sorted(r["ms"] for r in rows)[math.ceil(len(rows) * .95)-1])


def run(snapshot, model, frozen, checkpoint=lambda stage: None):
    plan = frozen["plan"]
    if digest(snapshot) != plan["db"] or digest(model) != plan["model"]:
        raise ValueError("Snapshot or local model changed")
    conn = sqlite3.connect(Path(snapshot).resolve().as_uri() + "?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA temp_store=MEMORY")
        conn.execute("PRAGMA query_only=ON")
        docs = metadata(conn)
        cases = frozen["cases"]
        queries = [labels(conn, c, docs) for c in cases]
        checkpoint("labels")
        def encoder(texts):
            return embed(model, texts)
        start = time.perf_counter()
        matrix = np.vstack([encoder(batch) for batch in
                            chunks([d["summary"] for d in docs.values()], 4)])
        build = round((time.perf_counter()-start)*1000, 3)
        checkpoint("index")
        rows = {arm: [] for arm in ARMS}
        for i, (case, query) in enumerate(zip(cases, queries)):
            shift = i % len(ARMS)
            for arm in ARMS[shift:] + ARMS[:shift]:
                start = time.perf_counter()
                found = rank(conn, case, query, arm, docs, matrix, encoder)
                ms = (time.perf_counter()-start)*1000
                rows[arm].append(measure(case, found, docs, ms))
            if (i+1) % 5 == 0:
                checkpoint("batch")
        return dict(access=ACCESS, allowedUse="historical discovery only, pending author review",
                    db=plan["db"], model=plan["model"], vectorBytes=matrix.nbytes, buildMs=build,
                    links={key: {k: d[k] for k in ("first", "last", "sources")} for key,d in docs.items()},
                    aggregate={arm: aggregate(data) for arm,data in rows.items()}, rows=rows)
    finally:
        conn.close()


def chunks(items, size):
    for i in range(0, len(items), size):
        yield items[i:i+size]


def related(conn, docs, case, initial):
    """Exploratory one-hop expansion. Keep unrelated access scopes outside the graph."""
    allowed = eligible(case, docs)
    seeds = [key for key in initial if key in allowed]
    links = Counter()
    for group, in conn.execute("SELECT scene_ids FROM scene_groups"):
        peers = set(json.loads(group)) & allowed
        for seed in seeds[:2]:
            if seed in peers:
                links.update(peers - {seed})
    candidates = set(seeds) | set(links)
    def score(key):
        base = 1 / (1 + seeds.index(key)) if key in seeds else 0
        return base + .25 * links[key]
    return sorted(candidates, key=lambda k: (-score(k), k))[:5]


def packet(case, found, links, superseded=None):
    """Preserve dated conflicts as links. A later record never authorises a quote."""
    allowed = eligible(case, links)
    superseded = superseded or {}
    result = []
    for key in dict.fromkeys(found):
        if key not in allowed:
            continue
        item = links[key]
        later = superseded.get(key)
        relation = None
        if later in allowed and item["last"] < links[later]["first"]:
            relation = {"by": later, "from": links[later]["first"]}
        result.append(dict(scene=key, dates=[item["first"], item["last"]],
                           sources=item["sources"], historical=True,
                           superseded=relation, scope=ACCESS, attribution="unverified"))
    return result
