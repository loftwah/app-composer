#!/usr/bin/env python3
"""Admission control and receipts for disk-heavy private runs.

The factory keeps a small retained result but can need much more than that while
it downloads weights, extracts inputs and stages checkpoints. This module makes
the programme's storage policy executable:

  * measure real free space on the data volume
  * estimate the peak, including downloads, extraction, indexing, checkpoints
    and retained outputs
  * defer before a large write when the estimate is unknown or the headroom is
    short
  * hold one heavy-run lock across the programme
  * record free space before and after, the observed peak, cache growth, and
    the scratch that was released
  * verify a retained artifact by hash, size and readable content

Limits are programme admission limits. This module has no authority to delete
anything outside the scratch directory it created for the current run.

  python3 storage-preflight.py preflight --dir /path/to/run --extraction-gib 2
  python3 storage-preflight.py verify --path result.zip --sha256 <hex>
  python3 storage-preflight.py restore --key derived/voice/run/result.zip \
      --file /tmp/result.zip --sha256 <hex>
"""
from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import zipfile
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

GIB = 1024 ** 3
MIB = 1024 ** 2
DATA_VOLUME = Path("/System/Volumes/Data")
PROGRAMME_ROOT = Path("/Users/deanlofts/Archives/personal-data-archive/observatory/synthetic-factory")
DEFAULT_BUCKET = "loftwah-personal-data-archive"
CACHE_PATHS = (Path.home() / ".ollama/models", Path.home() / ".cache/huggingface/hub")

POLICY = {
    "minimum_free_after_peak": 40 * GIB,
    "ordinary_scratch": 2 * GIB,
    "programme_retained": 2 * GIB,
    "maximum_concurrent_heavy_runs": 1,
}


class InsufficientSpace(RuntimeError):
    """Raised when a stage would cross the programme's free-space floor."""


class RunLocked(RuntimeError):
    """Raised when another heavy run holds the programme lock."""


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def free_bytes(path: Path = DATA_VOLUME) -> int:
    stat = os.statvfs(str(path))
    return stat.f_bavail * stat.f_frsize


def tree_bytes(path: Path) -> int:
    """Bytes in a directory tree, without following symlinks."""
    if not path.exists():
        return 0
    total = 0
    for root, dirs, files in os.walk(path, followlinks=False):
        for name in files:
            try:
                total += os.lstat(os.path.join(root, name)).st_size
            except OSError:
                continue
    return total


def cache_bytes(paths=CACHE_PATHS) -> int:
    return sum(tree_bytes(Path(p)) for p in paths)


@dataclass
class Estimate:
    """Everything the run expects to write. `None` means genuinely unknown."""
    downloads: Optional[int] = 0
    extraction: Optional[int] = 0
    indexing: Optional[int] = 0
    checkpoints: Optional[int] = 0
    retained: Optional[int] = 0
    scratch: Optional[int] = None
    note: str = ""

    def __post_init__(self):
        for key, value in self.as_dict().items():
            if key != "note" and value is not None and (type(value) is not int or value < 0):
                raise ValueError(f"Invalid byte estimate for {key}")

    def peak(self) -> Optional[int]:
        transient = self.transient()
        if transient is None:
            return None
        parts = [self.downloads, self.retained,
                 max(self.scratch or 0, transient)]
        if any(p is None for p in parts):
            return None
        return sum(parts)

    def transient(self) -> Optional[int]:
        parts = [self.extraction, self.indexing, self.checkpoints]
        if any(p is None for p in parts):
            return None
        return sum(parts)

    def as_dict(self):
        return {"downloads": self.downloads, "extraction": self.extraction,
                "indexing": self.indexing, "checkpoints": self.checkpoints,
                "retained": self.retained, "scratch": self.scratch, "note": self.note}


def preflight(directory: Path, estimate: Estimate, *, free: Optional[int] = None,
              policy: Optional[dict] = None, exception: str = "", retained_before: int = 0) -> dict:
    """Decide whether to proceed. Never writes to the run directory."""
    policy = {**POLICY, **(policy or {})}
    if retained_before < 0:
        raise ValueError("Retained bytes must be nonnegative")
    measured = free_bytes(DATA_VOLUME) if free is None else free
    peak = estimate.peak()
    reasons = []
    if peak is None:
        reasons.append("unknown_size")
    else:
        if measured - peak < policy["minimum_free_after_peak"]:
            reasons.append("insufficient_headroom")
        transient = max(estimate.transient(), estimate.scratch or 0)
        if transient is not None and transient > policy["ordinary_scratch"]:
            reasons.append("scratch_over_policy")
        if estimate.retained is not None and retained_before + estimate.retained > policy["programme_retained"]:
            reasons.append("retained_over_programme")
    # An explicit, bounded exception only covers the two budget overruns. It
    # never covers an unknown size or a floor breach.
    if exception:
        reasons = [r for r in reasons if r not in ("scratch_over_policy", "retained_over_programme")]
    decision = "proceed" if not reasons else "defer"
    return {
        "schema": "private-storage-preflight/v1",
        "measuredAt": now(),
        "directory": str(directory),
        "retainedBytesBefore": retained_before,
        "scratchOwner": Path(directory).name,
        "volume": str(DATA_VOLUME),
        "freeBytes": measured,
        "freeGiB": round(measured / GIB, 2),
        "estimate": estimate.as_dict(),
        "peakBytes": peak,
        "peakGiB": None if peak is None else round(peak / GIB, 3),
        "headroomAfterPeakBytes": None if peak is None else measured - peak,
        "headroomAfterPeakGiB": None if peak is None else round((measured - peak) / GIB, 2),
        "policy": policy,
        "exception": exception,
        "reasons": reasons,
        "decision": decision,
    }


class HeavyRunLock:
    """One heavy run at a time across the programme, not per directory."""

    def __init__(self, root: Path = PROGRAMME_ROOT, run_id: str = "unnamed"):
        self.root = Path(root)
        self.run_id = run_id
        self.path = self.root / ".heavy-run.lock"
        self.handle = None

    def __enter__(self):
        self.root.mkdir(parents=True, exist_ok=True)
        os.chmod(self.root, 0o700)
        self.handle = self.path.open("a+")
        try:
            fcntl.flock(self.handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            self.handle.seek(0)
            held = self.handle.read().strip() or "unknown holder"
            self.handle.close()
            self.handle = None
            raise RunLocked(f"another heavy run holds {self.path}: {held}")
        self.handle.seek(0)
        self.handle.truncate()
        self.handle.write(json.dumps({"runId": self.run_id, "pid": os.getpid(),
                                      "startedAt": now()}))
        self.handle.flush()
        os.fsync(self.handle.fileno())
        return self

    def __exit__(self, *exc):
        if self.handle:
            self.handle.seek(0)
            self.handle.truncate()
            self.handle.flush()
            fcntl.flock(self.handle, fcntl.LOCK_UN)
            self.handle.close()
            self.handle = None
        return False


class Scratch:
    """A private scratch directory this run owns and must remove itself."""

    def __init__(self, directory: Path, run_id: str):
        self.parent = Path(directory).resolve()
        self.path = self.parent / f".scratch-{run_id}"
        if self.path.parent != self.parent:
            raise ValueError("scratch must sit inside the run directory")

    def __enter__(self):
        self.path.mkdir(mode=0o700)
        return self.path

    def __exit__(self, *exc):
        if self.path.exists():
            shutil.rmtree(self.path, ignore_errors=True)
        return False


@dataclass
class Recorder:
    """Samples free space and writes one storage receipt per run."""
    directory: Path
    run_id: str
    minimum_free_after_peak: int = POLICY["minimum_free_after_peak"]
    samples: list = field(default_factory=list)
    free_before: Optional[int] = None
    cache_before: Optional[int] = None
    peak_working: int = 0
    receipts: dict = field(default_factory=dict)

    def __enter__(self):
        if (Path(self.directory) / "storage-receipt.json").exists():
            raise FileExistsError("Use a new run directory for the next version")
        self.free_before = free_bytes(DATA_VOLUME)
        self.cache_before = cache_bytes()
        self.checkpoint("start")
        return self

    def checkpoint(self, label: str):
        free = free_bytes(DATA_VOLUME)
        scratch = tree_bytes(Path(self.directory))
        self.samples.append({"label": label, "at": now(), "freeBytes": free,
                             "workingBytes": scratch})
        self.peak_working = max(self.peak_working, scratch)
        if free < self.minimum_free_after_peak:
            raise InsufficientSpace(
                f"{label}: {free / GIB:.2f} GiB free, below the {self.minimum_free_after_peak / GIB:.0f} GiB floor")
        return free

    def close(self, outcome: str, error: str = ""):
        free_after = free_bytes(DATA_VOLUME)
        cache_after = cache_bytes()
        receipt = {
            "schema": "private-storage-receipt/v1",
            "runId": self.run_id,
            "recordedAt": now(),
            "outcome": outcome,
            "error": error,
            "freeBytesBefore": self.free_before,
            "freeBytesAfter": free_after,
            "freeGiBBefore": round(self.free_before / GIB, 2),
            "freeGiBAfter": round(free_after / GIB, 2),
            "peakWorkingBytes": self.peak_working,
            "observedWorkingGiB": round(self.peak_working / GIB, 3),
            "cacheBytesBefore": self.cache_before,
            "cacheBytesAfter": cache_after,
            "cacheDeltaBytes": cache_after - self.cache_before,
            "samples": self.samples,
        }
        path = Path(self.directory) / "storage-receipt.json"
        with path.open("x", encoding="utf-8") as stream:
            json.dump(receipt, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
        return receipt

    def __exit__(self, exc_type, exc, tb):
        self.close("failed" if exc_type else "completed",
                   "" if exc_type is None else f"{exc_type.__name__}: {exc}")
        return False


def sha256_file(path: Path, chunk: int = 1024 * 1024) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for block in iter(lambda: stream.read(chunk), b""):
            digest.update(block)
    return digest.hexdigest()


def verify_artifact(path: Path, expected_sha256: Optional[str] = None,
                    expected_bytes: Optional[int] = None, sample: int = 32) -> dict:
    """Verify size, hash and that the content can actually be read."""
    path = Path(path)
    result = {"schema": "private-artifact-verify/v1", "path": str(path),
              "exists": path.is_file(), "checks": [], "ok": False}
    if not path.is_file():
        result["error"] = "missing"
        return result
    size = path.stat().st_size
    result["bytes"] = size
    if expected_bytes is not None:
        result["checks"].append({"name": "size", "ok": size == expected_bytes,
                                 "expected": expected_bytes, "actual": size})
    digest = sha256_file(path)
    result["sha256"] = digest
    if expected_sha256 is not None:
        result["checks"].append({"name": "sha256", "ok": digest == expected_sha256.lower(),
                                 "expected": expected_sha256.lower(), "actual": digest})
    readers = []
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as archive:
            bad = archive.testzip()
            names = archive.namelist()
            readers.append({"name": "zip", "ok": bad is None, "members": len(names),
                            "sample": names[:sample], "badMember": bad})
            if names:
                with archive.open(names[0]) as member:
                    readers[-1]["readBytes"] = len(member.read(4096))
    elif path.suffix == ".gz":
        import gzip
        with gzip.open(path, "rb") as stream:
            readers.append({"name": "gzip", "ok": True,
                            "readBytes": len(stream.read(4096))})
    elif path.suffix == ".sqlite3":
        import sqlite3
        with sqlite3.connect(f"file:{path}?mode=ro", uri=True) as db:
            ok = db.execute("pragma integrity_check").fetchone()[0] == "ok"
            readers.append({"name": "sqlite", "ok": ok})
    elif path.suffix == ".zip":
        readers.append({"name": "zip", "ok": False, "error": "not a readable zip"})
    else:
        with path.open("rb") as stream:
            readers.append({"name": "raw", "ok": True, "readBytes": len(stream.read(4096))})
    result["readers"] = readers
    checks = result["checks"] + readers
    result["ok"] = bool(checks) and all(c["ok"] for c in checks)
    return result


def restore_object(key: str, dest: Path, expected_sha256: str,
                   expected_bytes: Optional[int] = None, bucket: str = DEFAULT_BUCKET,
                   remote: bool = True) -> dict:
    """Fetch a retained object through the existing Wrangler route and verify it."""
    dest = Path(dest)
    if dest.exists():
        raise FileExistsError(f"{dest} already exists")
    dest.parent.mkdir(parents=True, exist_ok=True)
    command = ["npx", "--no-install", "wrangler", "r2", "object", "get",
               f"{bucket}/{key}", *(["--remote"] if remote else []), "--file", str(dest)]
    completed = subprocess.run(command, capture_output=True, text=True, timeout=1800)
    if completed.returncode != 0:
        return {"schema": "private-artifact-restore/v1", "ok": False, "key": key,
                "command": command[:6], "error": (completed.stderr or completed.stdout)[-400:]}
    os.chmod(dest, 0o600)
    verified = verify_artifact(dest, expected_sha256, expected_bytes)
    return {"schema": "private-artifact-restore/v1", "ok": verified["ok"],
            "bucket": bucket, "key": key, "restoredTo": str(dest),
            "verified": verified, "remote": remote}


SECRET_PATTERNS = (
    ("email", re.compile(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}", re.I)),
    ("phone", re.compile(r"(?<!\d)(?:\+61|0)[\s-]?\d(?:[\s-]?\d){7,9}(?!\d)")),
    ("api_key", re.compile(r"\b(?:sk-proj-|ghp_|xox[baprs]-)[A-Za-z0-9_-]{8,}")),
    ("private_name", re.compile(r"\b(?:kaylee|pippa|my daughter|my son|my wife|my partner)\b", re.I)),
)


def redact(value: str) -> str:
    return value[:3] + "…" + f"({len(value)} chars)" if len(value) > 3 else "…"


def scan(path: Path, canary: str = "", limit: int = 5000) -> dict:
    """Check an output tree, file or export for loose permissions and leaked marks.

    Matches are redacted. Text-like members inside a zip are scanned too.
    """
    path = Path(path)
    findings, scanned = [], 0
    text_suffixes = {".json", ".jsonl", ".md", ".txt", ".csv", ".log", ".py",
                     ".mjs", ".ts", ".html", ".yml", ".yaml"}
    limit_bytes = 2 * MIB

    def inspect(name: str, text: str):
        nonlocal scanned
        scanned += 1
        if canary and canary in text:
            findings.append({"path": name, "kind": "canary", "detail": redact(canary)})
        for kind, pattern in SECRET_PATTERNS:
            match = pattern.search(text)
            if match:
                findings.append({"path": name, "kind": kind, "detail": redact(match.group(0))})

    files = [path] if path.is_file() else []
    if not path.is_file():
        for root, dirs, names in os.walk(path):
            dirs[:] = [d for d in dirs if not d.startswith(".git")]
            files.extend(Path(root) / n for n in names)

    for file in files:
        name = file.name if path.is_file() else str(file.relative_to(path))
        try:
            stat = file.stat()
        except OSError:
            continue
        mode = stat.st_mode & 0o777
        if mode & 0o077:
            findings.append({"path": name, "kind": "permissions", "detail": oct(mode)})
        if name == "storage-receipt.json" or stat.st_size > 200 * MIB:
            continue
        if file.suffix.lower() == ".zip" and zipfile.is_zipfile(file):
            with zipfile.ZipFile(file) as archive:
                for member in archive.infolist():
                    if member.is_dir() or member.file_size > limit_bytes:
                        continue
                    suffix = Path(member.filename).suffix.lower()
                    if suffix not in text_suffixes:
                        continue
                    try:
                        inspect(f"{name}::{member.filename}",
                                archive.read(member).decode("utf-8"))
                    except (UnicodeDecodeError, KeyError):
                        continue
            continue
        if file.suffix.lower() not in text_suffixes or stat.st_size > limit_bytes:
            continue
        try:
            inspect(name, file.read_text(encoding="utf-8"))
        except (OSError, UnicodeDecodeError):
            continue
        if len(findings) >= limit:
            break
    return {"schema": "private-artifact-scan/v1", "path": str(path),
            "filesScanned": scanned, "findings": findings,
            "ok": not findings}


def to_bytes(value: Optional[float]) -> Optional[int]:
    """GiB as bytes, preserving None."""
    import math
    if value is None:
        return None
    if not math.isfinite(value * GIB) or value < 0:
        raise ValueError("Estimates must be finite and nonnegative")
    return math.ceil(value * GIB)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    pre = sub.add_parser("preflight", help="report headroom and decide")
    pre.add_argument("--dir", type=Path, required=True)
    pre.add_argument("--downloads-gib", type=float, default=0)
    pre.add_argument("--extraction-gib", type=float, default=0)
    pre.add_argument("--indexing-gib", type=float, default=0)
    pre.add_argument("--checkpoints-gib", type=float, default=0)
    pre.add_argument("--retained-gib", type=float, default=0)
    pre.add_argument("--scratch-gib", type=float, default=None,
                     help="minimum transient scratch; always count extraction, indexing and checkpoints")
    pre.add_argument("--unknown", action="append", default=[],
                     choices=["downloads", "extraction", "indexing", "checkpoints", "retained"],
                     help="mark a category as genuinely unknown")
    pre.add_argument("--exception", default="", help="bounded plan that permits a budget overrun")
    pre.add_argument("--out", type=Path)
    pre.add_argument("--json", action="store_true")

    scan_parser = sub.add_parser("scan", help="check an output tree for loose permissions and leaked marks")
    scan_parser.add_argument("--path", type=Path, required=True)
    scan_parser.add_argument("--canary", default="")
    scan_parser.add_argument("--json", action="store_true")

    ver = sub.add_parser("verify", help="verify a retained artifact")
    ver.add_argument("--path", type=Path, required=True)
    ver.add_argument("--sha256")
    ver.add_argument("--bytes", type=int)

    res = sub.add_parser("restore", help="fetch and verify a private object")
    res.add_argument("--key", required=True)
    res.add_argument("--file", type=Path, required=True)
    res.add_argument("--sha256", required=True)
    res.add_argument("--bytes", type=int)
    res.add_argument("--bucket", default=DEFAULT_BUCKET)
    res.add_argument("--local", action="store_true", help="read from the local R2 mirror")

    args = parser.parse_args()
    os.umask(0o077)
    if args.command == "preflight":
        values = {
            "downloads": to_bytes(args.downloads_gib), "extraction": to_bytes(args.extraction_gib),
            "indexing": to_bytes(args.indexing_gib), "checkpoints": to_bytes(args.checkpoints_gib),
            "retained": to_bytes(args.retained_gib),
            "scratch": to_bytes(args.scratch_gib) if args.scratch_gib is not None else None,
        }
        for name in args.unknown:
            values[name] = None
        result = preflight(args.dir, Estimate(**values), exception=args.exception)
        if args.out:
            with args.out.open("x", encoding="utf-8") as stream:
                json.dump(result, stream, indent=2)
                stream.write("\n")
        if args.json:
            print(json.dumps(result, indent=2))
        else:
            print(f"{result['decision'].upper()}  free {result['freeGiB']} GiB, "
                  f"peak {result['peakGiB']} GiB, after {result['headroomAfterPeakGiB']} GiB")
            for reason in result["reasons"]:
                print(f"  {reason}")
        raise SystemExit(0 if result["decision"] == "proceed" else 1)
    if args.command == "scan":
        result = scan(args.path, args.canary)
        print(json.dumps(result, indent=2))
        raise SystemExit(0 if result["ok"] else 1)
    if args.command == "verify":
        result = verify_artifact(args.path, args.sha256, args.bytes)
        print(json.dumps(result, indent=2))
        raise SystemExit(0 if result["ok"] else 1)
    result = restore_object(args.key, args.file, args.sha256, args.bytes,
                            bucket=args.bucket, remote=not args.local)
    print(json.dumps(result, indent=2))
    raise SystemExit(0 if result["ok"] else 1)


if __name__ == "__main__":
    main()
