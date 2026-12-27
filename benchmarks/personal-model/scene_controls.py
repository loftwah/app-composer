"""Separate public speaker challenge. Paraphrases only, no private data or downloads."""
import json
from pathlib import Path
import sqlite3
import sys

import scene_retrieval as study

# Each record pairs a documented speaker and date with a paraphrase of one theme.
SPEECHES = {
    "W": ("George Washington", "1789-04-30", "Leaving a quiet retreat to answer a call to serve",
          "https://www.archives.gov/milestone-documents/president-george-washingtons-first-inaugural-speech"),
    "K": ("John F. Kennedy", "1961-01-20", "Civic service and personal sacrifice for the country",
          "https://www.archives.gov/milestone-documents/president-john-f-kennedys-inaugural-address"),
    "O1": ("Barack Obama", "2009-01-20", "Job creation through roads and bridges",
           "https://obamawhitehouse.archives.gov/the-press-office/president-barack-obamas-inaugural-address"),
    "O2": ("Barack Obama", "2013-01-21", "Climate change and obligations to future generations",
           "https://obamawhitehouse.archives.gov/the-press-office/2013/01/21/inaugural-address-president-barack-obama"),
}
# Four matches, two wrong speakers, one anachronism and one ambiguous attribution.
CHALLENGE = [
    ("quiet retreat", "George Washington", "1789-05-01", "W"),
    ("civic service", "John F. Kennedy", "1961-04-01", "K"),
    ("roads bridges", "Barack Obama", "2010-01-01", "O1"),
    ("climate change", "Barack Obama", "2013-02-01", "O2"),
    ("roads bridges", "John F. Kennedy", "2015-01-01", None),
    ("civic service", "Barack Obama", "2015-01-01", None),
    ("climate change", "Barack Obama", "2010-01-01", None),
    ("inaugural address", None, "2015-01-01", None),
]


def resolve(found, query, speaker):
    """No inferred speaker and no evidence from a different theme."""
    if not speaker:
        return []
    required = set(study.terms(query))
    return [k for k in found if SPEECHES[k][0] == speaker
            and required <= set(study.terms(SPEECHES[k][2]))]


def run(model):
    db = sqlite3.connect(":memory:")
    db.executescript("""
        CREATE TABLE scenes(id TEXT PRIMARY KEY);
        CREATE TABLE scene_excerpt(scene_id,excerpt_id);
        CREATE VIRTUAL TABLE scene_fts USING fts5(scene_id UNINDEXED,title);
        CREATE VIRTUAL TABLE excerpt_fts USING fts5(excerpt_id UNINDEXED,text);
    """)
    docs = {}
    for key, (speaker, date, title, _) in SPEECHES.items():
        db.execute("INSERT INTO scenes VALUES (?)", (key,))
        db.execute("INSERT INTO scene_excerpt VALUES (?,?)", (key,key))
        db.execute("INSERT INTO scene_fts VALUES (?,?)", (key,"Inaugural address " + title))
        db.execute("INSERT INTO excerpt_fts VALUES (?,?)", (key,title))
        docs[key] = dict(summary=title, last=date)

    def encode(texts):
        return study.embed(model, texts)

    matrix = encode([d["summary"] for d in docs.values()])
    rows = {}
    for arm in study.ARMS:
        trials = []
        for query, speaker, cutoff, target in CHALLENGE:
            case = dict(use="discovery", cutoff=cutoff, gold=[target] if target else [])
            hits = study.rank(db, case, query, arm, docs, matrix, encode)
            selected = resolve(hits, query, speaker)
            trials.append(dict(
                hits=hits, selected=selected, correct=selected == case["gold"],
                wrongSpeakerBefore=sum(SPEECHES[k][0] != speaker for k in hits) if speaker else None,
                wrongSpeakerAfter=sum(SPEECHES[k][0] != speaker for k in selected) if speaker else None,
                wrongEra=sum(SPEECHES[k][1] > cutoff for k in hits),
            ))
        rows[arm] = trials
    db.close()
    return rows


if __name__ == "__main__":
    print(json.dumps(run(Path(sys.argv[1]))))


def follow_up(snapshot, frozen, results):
    """Second-stage comparisons after multi-episode misses. Keep separate from ranked arms."""
    import time
    from contextlib import closing

    if study.digest(snapshot) != results["db"]:
        raise ValueError("Snapshot changed")
    links = results["links"]
    for arm, rows in results["rows"].items():
        for case, row in zip(frozen["cases"], rows):
            if row["id"] != case["id"]:
                raise ValueError("Case order changed")
            if study.packet(dict(case, use="verified"), row["found"], links):
                raise ValueError("Attribution without reviewed evidence")
    graph = []
    with closing(sqlite3.connect(Path(snapshot).resolve().as_uri() + "?mode=ro", uri=True)) as db:
        for case in frozen["cases"]:
            if case["kind"] != "multi":
                continue
            start = time.perf_counter()
            hits = study.search(db, case["query"], "scene", study.eligible(case, links))
            found = study.related(db, links, case, hits[:5])
            graph.append(study.measure(case, found, links, 1000 * (time.perf_counter()-start)))
    return {"graph": graph, "verifiedAbstentions": {k: len(v) for k,v in results["rows"].items()}}
