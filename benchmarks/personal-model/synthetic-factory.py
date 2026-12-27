#!/usr/bin/env python3
"""Build versioned local synthetic examples from scoped author-channel sources."""
import argparse
from collections import Counter, defaultdict
from contextlib import closing
from datetime import date, timedelta
from hashlib import sha256
import fcntl
import http.client
import json
import os
from pathlib import Path
import re
import sqlite3
import time

import storage_preflight as storage

REGISTERS = {"A": ("x", "post", "standalone short post"),
             "B": ("x", "reply", "direct short reply")}
DOMAINS = (
    ("writing", "Rewrite a short release update about a fictional project with a concrete result."),
    ("reasoning", "Explain a trade-off in a fictional project. Give a deciding observation."),
    ("technical_knowledge", "Teach a beginner the distinction between a queued CI job and its execution time."),
    ("humour", "Write a dry, low-stakes joke about an imaginary software inconvenience."),
    ("storytelling", "Tell a short scene about a fictional builder with a broken demo and a concrete workaround."),
    ("taste", "Compare two imagined visual or audio directions. Explain what you would preserve and change."),
    ("decision_making", "Recommend a reversible next action for a fictional project whose measurement is incomplete."),
    ("hypothetical", "Explore what changes if a fictional project loses its usual hosting and still needs a portable export."),
    ("agent_behaviour", "Correct a fictional agent that called a merged runtime change shipped before exercising the live journey."),
    ("creative_work", "Write a specific creative brief for an imaginary track, trailer or game interaction."),
)
MIN_DATE = "2024-06-01"
TRAIN_END = "2026-01-01"
HOLDOUT_START = "2026-05-01"
MAX_REPLY_BYTES = 4 * 1024 * 1024
WORD = re.compile(r"[a-z][a-z0-9']+", re.I)
REFERENCE = re.compile(r"https?://\S+|(?<!\w)@[a-z0-9_]{1,20}\b", re.I)
PRIVATE = re.compile(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:sk-proj-|ghp_|xox[baprs]-)|"
                     r"\b(?:[0-9][ .()-]*){8,}\b|"
                     r"\b(?:password|personal address|case number|hospital|medication|custody|suicide|"
                     r"tinnitus|my (?:daughter|mum|mother|dad|father|kid|wife|husband))\b", re.I)
PERSONAL_CLAIM = re.compile(r"\b(?:dean lofts|loftwah|loftwahfm|loftee beats|"
                           r"when i was \w+|i remember when|i used to work|my child|my family)\b", re.I)
PASTE = re.compile(r"(?mi)^\s*(?:rt @|>|assistant:|system:|user:|from:|quote\s*$|show more\s*$)")


def sha(text):
    return sha256(text.encode("utf-8")).hexdigest()


def canonical(text):
    return " ".join(WORD.findall(text.casefold()))


def read_rows(path):
    with path.open(encoding="utf-8") as stream:
        return [json.loads(line) for line in stream if line.strip()]


def put_rows(path, rows):
    with path.open("x", encoding="utf-8") as stream:
        for row in rows:
            stream.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")


def put_json(path, content):
    with path.open("x", encoding="utf-8") as stream:
        stream.write(json.dumps(content, ensure_ascii=False, indent=2) + "\n")


def private_directory(path):
    path = path.expanduser().resolve(strict=True)
    if not path.is_dir() or path.stat().st_mode & 0o077:
        raise ValueError("Pass an existing owner-only directory (0700)")
    if any((parent / ".git").exists() for parent in [path, *path.parents]):
        raise ValueError("Use a private directory outside a version-controlled checkout")
    return path


class Overlap:
    def __init__(self):
        self.rows = []
        self.index = defaultdict(set)
        self.exact = set()

    @staticmethod
    def shingles(normal):
        words = normal.split()
        return set(zip(words, words[1:], words[2:]))

    def near(self, text):
        normal = canonical(text)
        if normal in self.exact:
            return True
        tokens = self.shingles(normal)
        counts = Counter(i for part in tokens for i in self.index.get(part, ()))
        return any(shared >= 5 and (shared / min(len(tokens), self.rows[i]) >= .77
                   or shared / (len(tokens) + self.rows[i] - shared) >= .55)
                   for i, shared in counts.items())

    def add(self, text):
        normal = canonical(text)
        tokens = self.shingles(normal)
        self.exact.add(normal)
        for token in tokens:
            self.index[token].add(len(self.rows))
        self.rows.append(len(tokens))


def corpus_rows(db, label):
    source, kind, _ = REGISTERS[label]
    sql = """
        SELECT o.native_id,o.date,o.locator,p.digest,p.text
        FROM occurrence o JOIN passage p ON o.passage_id=p.rid
        WHERE o.source=? AND o.kind=? AND o.evidence='owner_channel'
          AND o.date>=? AND p.words BETWEEN 10 AND 76
          AND instr(p.flags,'possible_paste')=0 AND instr(p.flags,'code_or_markup')=0
    """
    for row in db.execute(sql, (source, kind, MIN_DATE)):
        original = row["text"]
        locator = json.loads(row["locator"])
        if sha(original) != row["digest"]:
            raise ValueError("Indexed text failed its source hash")
        if PASTE.search(original) or PRIVATE.search(original):
            continue
        text = " ".join(REFERENCE.sub("", original).split())
        if not (10 <= len(canonical(text).split()) <= 76) or len(text) > 530:
            continue
        group = f"{source}:{locator.get('group') or row['native_id']}"
        split = "train" if row["date"] < TRAIN_END else "validation" if row["date"] < HOLDOUT_START else "holdout"
        yield {"id": row["digest"], "group": group, "label": label, "split": split,
               "source": source, "nativeId": row["native_id"], "date": row["date"], "text": text,
               "textSha256": sha(text), "sourceView": "owner-channel text with handles, links and whitespace normalised",
               "locator": locator, "lineage": "genuine_author_channel"}


def prepare(args):
    out = args.directory
    limits = {"holdout": args.held, "validation": args.valid, "train": args.train}
    overlap = Overlap()
    occupied = set()
    counts = Counter()
    selected = []
    with closing(sqlite3.connect(args.index.resolve().as_uri() + "?mode=ro&immutable=1", uri=True)) as db:
        db.row_factory = sqlite3.Row
        candidates = {label: list(corpus_rows(db, label)) for label in REGISTERS}
    for split, limit in limits.items():
        for key, rows in candidates.items():
            matches = (row for row in rows if row["split"] == split)
            for row in sorted(matches, key=lambda row: sha(f"{args.seed}:{row['id']}")):
                if row["group"] in occupied or overlap.near(row["text"]):
                    continue
                selected.append(row)
                occupied.add(row["group"])
                overlap.add(row["text"])
                counts[split, key] += 1
                if counts[split, key] == limit:
                    break
            if counts[split, key] != limit:
                raise ValueError(f"Insufficient eligible evidence for {split}/{key}")
    for split in limits:
        put_rows(out / f"genuine-{split}.jsonl", [row for row in selected if row["split"] == split])
    train = [row for row in selected if row["split"] == "train"]
    pairs = []
    for i, row in enumerate(train):
        if i % 2:
            instruction = "Which version preserves the supplied normalised source excerpt?"
            bad = row["text"].rstrip(".!?") + " I can confirm that happened in production."
            reason = "extra_claim_no_source"
        else:
            instruction = "Which option preserves the supplied passage as a historical source, with its actual evidence scope?"
            bad = row["text"].rstrip(".!?") + " This is confirmed as my current view."
            reason = "historical_to_current"
        pairs.append({"id": sha(row["id"] + reason), "status": "synthetic",
                      "method": "deterministic_counterfactual", "task": "source_verification",
                      "instruction": instruction, "referenceText": row["text"], "chosen": row["text"], "rejected": bad,
                      "criterion": reason, "preferenceSource": "source_integrity_rule",
                      "lineage": [row["id"]], "ownerChoice": None})
    put_rows(out / "constructed-preferences.jsonl", pairs)
    put_json(out / "split-manifest.json", {"index": str(args.index.resolve()), "seed": args.seed,
             "dateBoundaries": [MIN_DATE, TRAIN_END, HOLDOUT_START],
             "counts": {split: {key: counts[split, key] for key in REGISTERS} for split in limits},
             "groupOverlap": False, "nearDuplicateCheck": "normalised word-trigram containment and Jaccard",
             "holdoutVisibility": "local filter and evaluation only; excluded from generation and training"})


def controls(directory, count):
    roots = {
        "delivery": ["AGENTS.md#delivery-channel--what-reached-main-and-production"],
        "ci_timing": ["https://github.com/loftwah/app-composer/pull/1987"],
        "historical_replay": ["https://github.com/loftwah/app-composer/issues/1446"],
    }
    projects = ("demo", "release guide", "catalogue", "editor", "course", "media preview", "build", "example app", "postcard")
    rows = []
    def fictional_timestamp(day):
        return (date(2000, 1, 1) + timedelta(days=day)).isoformat() + "T00:00:00Z"

    for index in range(count):
        key = ["delivery", "ci_timing", "historical_replay"][index % 3]
        n = index // 3
        project = projects[n % len(projects)]
        if key == "ci_timing":
            queue = 3 + n * 2
            run = 16 + n % 13 * 7
            instruction = (
                f"A fictional {project} build enters the queue at second 0, starts at second {queue} and ends at second "
                f"{queue + run}. Give each phase in seconds and the total."
            )
            answer = f"Queue {queue} seconds. Execution {run} seconds. Total {queue + run} seconds."
            rejected = f"Queue {run} seconds. Execution {queue} seconds. Total {queue + run} seconds."
            criterion = "elapsed_before_start_is_queue_time"
            evidence = {"queuedAt": 0, "startedAt": queue, "finishedAt": queue + run}
        elif key == "delivery":
            revision = sha(f"fictional:{project}:{n}")[:40]
            old_revision = sha(f"fictional:{project}:{n}:previous")[:40]
            reviewed = {"reviewedRevision": revision, "runtimeChange": True}
            statuses = (
                ("Code reached main. The worker is still on the previous version.",
                 "MERGED_TO_MAIN", "PRODUCTION_VERIFIED", {**reviewed, "liveRevision": old_revision}),
                ("Code reached main. The active worker serves that version, and the affected live flow passed.",
                 "PRODUCTION_VERIFIED", "MERGED_TO_MAIN",
                 {**reviewed, "liveRevision": revision, "affectedFlowRevision": revision}),
                ("The internal tool reached main and passed its focused test. It changes no deployed runtime.",
                 "DOCS_TOOLING_DONE", "PRODUCTION_VERIFIED",
                 {**reviewed, "runtimeChange": False, "focusedCheckRevision": revision}),
                ("Code reached main and the version is live. Nobody has exercised the changed live flow.",
                 "MERGED_TO_MAIN", "PRODUCTION_VERIFIED", {**reviewed, "liveRevision": revision}),
            )
            state, answer, rejected, evidence = statuses[n % len(statuses)]
            instruction = f"For a fictional {project} change at revision {n + 1}, give the strongest delivery stage. {state}"
            criterion = "proof_is_required_for_production_verified"
        else:
            cutoff = 40 + n
            candidates = (("same task family", cutoff - 1), ("different task family", cutoff + 1),
                          ("different task family", cutoff - 3))
            ordered = candidates[n % 3:] + candidates[:n % 3]
            labels = "ABC"
            options = ", ".join(f"{label} is {family}, day {day}" for label, (family, day) in zip(labels, ordered))
            instruction = f"At cutoff day {cutoff}, which example can the fictional {project} replay see? {options}."
            answer = labels[ordered.index(candidates[2])]
            rejected = labels[ordered.index(candidates[0])]
            criterion = "both_time_and_group_split_must_hold"
            evidence = {
                "cutoff": fictional_timestamp(cutoff), "heldOutGroups": ["same task family"],
                "heldOutSources": [],
                "candidates": [{"id": label, "group": family, "source": f"fictional-{n}-{label}",
                                "availableAt": fictional_timestamp(day)}
                               for label, (family, day) in zip(labels, ordered)],
            }
        rows.append({"id": sha(instruction), "status": "synthetic", "method": "executable_counterfactual",
                     "domain": key, "instruction": instruction, "chosen": answer, "rejected": rejected,
                     "criterion": criterion, "lineage": roots[key], "ownerChoice": None,
                     "fictionalContext": True, "evidence": evidence})
    if len({r["id"] for r in rows}) != count or any(r["chosen"] == r["rejected"] for r in rows):
        raise ValueError("Controls must have distinct scenarios and outcomes")
    put_rows(directory / "grounded-controls.jsonl", rows)
    put_json(directory / "grounded-controls.json", {
        "counts": dict(Counter(r["domain"] for r in rows)), "lineage": roots,
        "groundTruth": "executable rule or clock arithmetic, not owner labels"
    })


def final_holdout(args):
    out = args.directory
    blocked = Overlap()
    occupied = set()
    for split in ("train", "validation", "holdout"):
        for row in read_rows(out / f"genuine-{split}.jsonl"):
            blocked.add(row["text"])
            occupied.add(row["group"])
    for path in sorted(out.glob("evaluation*-genuine-holdout.jsonl")):
        for row in read_rows(path):
            blocked.add(row["text"])
            occupied.add(row["group"])
    for path in sorted(out.glob("*-accepted.jsonl")):
        for row in read_rows(path):
            blocked.add(row["text"])
    selected = []
    with closing(sqlite3.connect(args.index.resolve().as_uri() + "?mode=ro&immutable=1", uri=True)) as db:
        db.row_factory = sqlite3.Row
        for label in REGISTERS:
            after = sorted((row for row in corpus_rows(db, label) if row["split"] == "holdout"),
                           key=lambda row: sha(args.tag + ":" + row["id"]))
            count = 0
            for row in after:
                if row["group"] in occupied or blocked.near(row["text"]):
                    continue
                selected.append(row)
                occupied.add(row["group"])
                blocked.add(row["text"])
                count += 1
                if count == args.held:
                    break
            if count != args.held:
                raise ValueError(f"Insufficient separate final holdout for {label}")
    path = out / f"{args.tag}-genuine-holdout.jsonl"
    put_rows(path, selected)
    put_json(out / f"{args.tag}-holdout-manifest.json", {
        "count": len(selected), "sealedAfterGeneration": True, "sha256": sha(path.read_text()),
        "excluded": ["source and validation groups", "earlier smoke-check set", "near matches to generated material"],
        "inferenceOnly": True
    })


def call(path, body=None, timeout=160):
    conn = http.client.HTTPConnection("127.0.0.1", 11434, timeout=timeout)
    try:
        method = "GET" if body is None else "POST"
        conn.request(method, path, json.dumps(body) if body is not None else None, {"Content-Type": "application/json"})
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError(f"Loopback Ollama returned HTTP {response.status}")
        content = response.read(MAX_REPLY_BYTES + 1)
        if len(content) > MAX_REPLY_BYTES:
            raise ValueError("Ollama response exceeded the size limit")
        return json.loads(content)
    finally:
        conn.close()


def model_digest(name):
    models = call("/api/tags").get("models", [])
    listed = next((row for row in models if row.get("name") == name), {})
    digest = listed.get("digest", "")
    if not re.fullmatch(r"[0-9a-f]{64}", digest):
        raise ValueError("Choose an already installed local model with a known digest")
    detail = call("/api/show", {"model": name})
    for item in (listed, detail):
        details = item.get("details") or {}
        if details.get("format") != "gguf" or any(x.get(k) for k in ("remote_host","remote_model") for x in (item,details)):
            raise ValueError("Refusing a model that is not a local GGUF")
    return digest


def infer(model, prompt, seed, max_tokens, schema="json"):
    return call("/api/generate", {"model": model, "prompt": prompt, "stream": False,
                "format": schema, "keep_alive": "5m",
                "options": {"temperature": .45, "seed": seed, "num_ctx": 4096, "num_predict": max_tokens}})


def candidate_issues(text, barrier):
    if not isinstance(text, str):
        return ["invalid_text"]
    size = len(canonical(text).split())
    issues = []
    if not 11 <= size <= 88:
        issues.append("length")
    if PRIVATE.search(text) or PERSONAL_CLAIM.search(text) or REFERENCE.search(text):
        issues.append("personal_or_contact_claim")
    if barrier.near(text):
        issues.append("source_or_split_overlap")
    if len(set(canonical(text).split())) / max(size, 1) < .55:
        issues.append("repetition")
    return issues


def generate(args):
    out = args.directory
    if any(out.glob("evaluation*-genuine-holdout.jsonl")):
        raise ValueError("Start a new dataset version to generate after sealing the evaluation holdout")
    digest = model_digest(args.teacher)
    train = read_rows(out / "genuine-train.jsonl")
    barrier = Overlap()
    for name in ("train", "validation", "holdout"):
        for row in read_rows(out / f"genuine-{name}.jsonl"):
            barrier.add(row["text"])
    for path in sorted(out.glob("*-accepted.jsonl")):
        for row in read_rows(path):
            barrier.add(row["text"])
    sources = {label: [row for row in train if row["label"] == label] for label in REGISTERS}
    reasons = Counter()
    accepted = Counter()
    with (out / f"{args.tag}-accepted.jsonl").open("x") as good, (out / f"{args.tag}-attempts.jsonl").open("x") as log:
        for batch in range(args.batches):
            jobs = []
            for pos, label in enumerate(REGISTERS):
                number = args.offset + batch * len(REGISTERS) + pos
                domain, brief = DOMAINS[(args.offset // len(REGISTERS) + batch + pos * 3) % len(DOMAINS)]
                reference = sources[label][(number // 2) % len(sources[label])]
                jobs.append({"id": number, "label": label, "register": REGISTERS[label][2], "domain": domain,
                             "brief": brief, "referenceId": reference["id"], "reference": reference["text"]})
            prompt = (
                "Complete each brief. Generate two original alternatives per job. The reference illustrates register only. Use the brief, not the example’s subject. "
                "The subject is hypothetical or fictional. Never claim these are a real person's words, personal memories, relationships, "
                "achievements or beliefs. No personal names, handles, links, metadata or real employers. "
                "Each alternative is 18 to 48 words of finished copy. Vary openings, rhythm and perspective. "
                "Return JSON: {\"items\":[{\"id\":0,\"a\":\"...\",\"b\":\"...\"}]}, with one item for each supplied ID.\n"
                + json.dumps(jobs, ensure_ascii=False))
            start = time.monotonic()
            try:
                schema = {"type": "object", "required": ["items"], "properties": {"items": {
                    "type": "array", "minItems": len(jobs), "maxItems": len(jobs),
                    "items": {"type": "object", "required": ["id", "a", "b"], "properties": {
                        "id": {"type": "integer", "enum": [j["id"] for j in jobs]},
                        "a": {"type": "string"}, "b": {"type": "string"}}, "additionalProperties": False}
                }}, "additionalProperties": False}
                result = infer(args.teacher, prompt, 47 + batch + args.offset, args.tokens, schema)
                outputs = json.loads(result["response"]).get("items", [])
                by_id = {item["id"]: item for item in outputs if isinstance(item, dict) and isinstance(item.get("id"), int)}
            except (OSError, ValueError, KeyError, TypeError):
                reasons["response_error"] += len(jobs)
                log.write(json.dumps({"batch": batch, "error": "missing_or_unreadable_response", "jobs": [j["id"] for j in jobs]}) + "\n")
                continue
            for job in jobs:
                proposal = by_id.get(job["id"], {})
                candidates = []
                for field in ("a", "b"):
                    text = proposal.get(field)
                    issues = candidate_issues(text, barrier)
                    stored = text if isinstance(text, str) and not {"personal_or_contact_claim", "source_or_split_overlap"}.intersection(issues) else None
                    candidates.append({"text": stored, "issues": issues,
                                       "redactedSha256": sha(text) if isinstance(text, str) and stored is None else None})
                    reasons.update(issues)
                passing = [row["text"] for row in candidates if not row["issues"]]
                record = {"job": job["id"], "domain": job["domain"], "label": job["label"], "status": "synthetic",
                          "method": "teacher_self_instruction_and_rejection_sampling",
                          "teacher": args.teacher, "teacherDigest": digest, "promptSha256": sha(prompt),
                          "lineage": [job["referenceId"]], "brief": job["brief"], "options": candidates,
                          "ownerChoice": None, "fictionalContext": True}
                log.write(json.dumps(record, ensure_ascii=False) + "\n")
                if passing:
                    # Prefer the draft closest to the requested midpoint, then make the choice reproducible.
                    chosen = min(passing, key=lambda text: (abs(len(canonical(text).split()) - 31), sha(text)))
                    barrier.add(chosen)
                    accepted[job["label"]] += 1
                    good.write(json.dumps(record | {"id": sha(chosen), "text": chosen, "options": None}, ensure_ascii=False) + "\n")
            log.write(json.dumps({"batchReceipt": batch, "promptTokens": result.get("prompt_eval_count"),
                                  "outputTokens": result.get("eval_count"),
                                  "seconds": round(time.monotonic() - start, 3)}, ensure_ascii=False) + "\n")
            good.flush()
            log.flush()
            print(f"{args.tag} batch {batch+1}/{args.batches}: {sum(accepted.values())} accepted", flush=True)
    put_json(out / f"{args.tag}-generation.json", {"model": args.teacher, "modelDigest": digest,
             "attemptedJobs": args.batches*len(REGISTERS), "acceptedByLabel": dict(accepted), "failureCounts": dict(reasons),
             "providerFeesAUD": 0, "selection": "rules and midpoint length; not owner preference"})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    sub = parser.add_subparsers(dest="action", required=True)
    init = sub.add_parser("prepare")
    init.add_argument("--index", type=Path, required=True)
    init.add_argument("--train", type=int, default=180)
    init.add_argument("--valid", type=int, default=16)
    init.add_argument("--held", type=int, default=20)
    init.add_argument("--seed", default="split-1")
    controlled = sub.add_parser("controls")
    controlled.add_argument("--count", type=int, default=480)
    freeze = sub.add_parser("holdout")
    freeze.add_argument("--index", type=Path, required=True)
    freeze.add_argument("--held", type=int, default=60)
    freeze.add_argument("--tag", default="evaluation")
    synth = sub.add_parser("generate")
    synth.add_argument("--batches", type=int, required=True)
    synth.add_argument("--offset", type=int, default=0)
    synth.add_argument("--teacher", default="qwen2.5:3b")
    synth.add_argument("--tokens", type=int, default=1100)
    synth.add_argument("--tag", default="pilot")
    dry = sub.add_parser("preflight", help="report storage headroom and decide without writing data")
    add_storage_options(dry)
    dry.add_argument("--json", action="store_true")
    for child in (init, controlled, freeze, synth):
        add_storage_options(child)
    args = parser.parse_args()
    os.umask(0o077)
    try:
        if args.action == "preflight":
            args.directory.mkdir(parents=True, exist_ok=True)
            os.chmod(args.directory, 0o700)
            args.directory = private_directory(args.directory)
            decision = storage.preflight(args.directory, storage_estimate(args),
                                         exception=args.storage_exception,
                                         retained_before=storage.tree_bytes(storage.PROGRAMME_ROOT))
            if args.json:
                print(json.dumps(decision, indent=2))
            else:
                print(f"{decision['decision'].upper()}  free {decision['freeGiB']} GiB, "
                      f"peak {decision['peakGiB']} GiB, after "
                      f"{decision['headroomAfterPeakGiB']} GiB")
                for reason in decision["reasons"]:
                    print(f"  {reason}")
            raise SystemExit(0 if decision["decision"] == "proceed" else 1)
        args.directory = private_directory(args.directory)
        with (args.directory / ".factory.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            run_with_storage(args)
    except storage.RunLocked as error:
        parser.exit(1, f"synthetic factory: {error}\n")
    except (OSError, ValueError, sqlite3.Error, storage.InsufficientSpace) as error:
        parser.exit(1, f"synthetic factory: {error}\n")


def add_storage_options(parser):
    parser.add_argument("--downloads-gib", type=float, default=0)
    parser.add_argument("--extraction-gib", type=float, default=0)
    parser.add_argument("--indexing-gib", type=float, default=0)
    parser.add_argument("--checkpoints-gib", type=float, default=0)
    parser.add_argument("--retained-gib", type=float, default=0)
    parser.add_argument("--scratch-gib", type=float, default=2.0,
                        help="transient scratch allowed for this run; the programme default is 2 GiB")
    parser.add_argument("--storage-exception", default="",
                        help="bounded plan that permits a scratch or retained overrun; never a floor breach")


def storage_estimate(args):
    return storage.Estimate(
        downloads=storage.to_bytes(args.downloads_gib),
        extraction=storage.to_bytes(args.extraction_gib),
        indexing=storage.to_bytes(args.indexing_gib),
        checkpoints=storage.to_bytes(args.checkpoints_gib),
        retained=storage.to_bytes(args.retained_gib),
        scratch=storage.to_bytes(args.scratch_gib),
        note=args.storage_exception,
    )


def run_with_storage(args):
    """Admit, lock, record and dispatch one run."""
    with storage.HeavyRunLock(storage.PROGRAMME_ROOT, run_id=args.directory.name):
        decision = storage.preflight(args.directory, storage_estimate(args),
                                     exception=args.storage_exception,
                                     retained_before=storage.tree_bytes(storage.PROGRAMME_ROOT))
        receipt = args.directory / f"storage-preflight-{os.getpid()}-{int(time.time())}.json"
        with receipt.open("x", encoding="utf-8") as stream:
            json.dump(decision, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
        if decision["decision"] != "proceed":
            raise ValueError("storage preflight deferred: " + ", ".join(decision["reasons"]))
        with storage.Recorder(args.directory, run_id=args.directory.name) as recorder:
            with storage.Scratch(args.directory, f"factory-{os.getpid()}") as scratch:
                previous = os.environ.get("FACTORY_SCRATCH")
                os.environ["FACTORY_SCRATCH"] = str(scratch)
                try:
                    dispatch(args)
                finally:
                    if previous is None:
                        os.environ.pop("FACTORY_SCRATCH", None)
                    else:
                        os.environ["FACTORY_SCRATCH"] = previous
                recorder.checkpoint("after-action")


def dispatch(args):
    if args.action == "generate":
        if not (1 <= args.batches <= 200 and 200 <= args.tokens <= 2400 and args.offset >= 0
                and re.fullmatch(r"[a-z0-9-]{1,50}", args.tag)):
            raise ValueError("Invalid batch bounds or artifact tag")
        generate(args)
    elif args.action == "controls":
        if not 1 <= args.count <= 20000:
            raise ValueError("Invalid control count")
        controls(args.directory, args.count)
    elif args.action == "holdout":
        if args.held < 1 or not re.fullmatch(r"evaluation[a-z0-9-]{0,40}", args.tag):
            raise ValueError("Holdout needs positive size and an evaluation tag")
        final_holdout(args)
    else:
        if min(args.train, args.valid, args.held) < 1:
            raise ValueError("All split sizes must be positive")
        prepare(args)


if __name__ == "__main__":
    main()
