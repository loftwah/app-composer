"""Compare installed local CLIs on generated data. Write one JSON report to stdout."""

import hashlib
import json
import os
import platform
import re
import shutil
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

linux = platform.system() == "Linux"
if not linux and (platform.system(), platform.machine()) != ("Darwin", "arm64"):
    raise SystemExit("Use Linux or Apple silicon macOS.")
timer = shutil.which("time") if linux else "/usr/bin/time"
if not timer:
    raise SystemExit("Install GNU time for Linux.")
timing = [timer, "-f", "%e real %M maximum resident set size"] if linux else [timer, "-l"]
tools = ["bfd", "fd", "bgrep", "rg", "bjq", "jq", "bawk", "awk", "bdu", "du"]

paths = {t: os.path.abspath(p) if (p := shutil.which(t)) else None for t in tools}
report = {
    "os": platform.platform() if linux else platform.mac_ver()[0],
    "architecture": platform.machine(),
    "missing": [t for t, p in paths.items() if not p],
    "versions": {},
    "cases": {},
    "scope": "Local tool process only. No model or Oyster invocation. First timed run follows correctness checks. OS caches retained.",
}
if report["missing"]:
    raise SystemExit("Missing local tools: " + ", ".join(report["missing"]))
env = {"PATH": os.environ["PATH"], "LC_ALL": "C", "BLOCKSIZE": "1024"}
if linux and os.environ.get("LD_LIBRARY_PATH"):
    env["LD_LIBRARY_PATH"] = os.environ["LD_LIBRARY_PATH"]
for t, p in paths.items():
    if p:
        ver = (
            platform.mac_ver()[0]
            if t == "du" and not linux
            else subprocess.run(
                [p, "--version"], env=env, capture_output=True, text=True
            ).stdout.splitlines()
        )
        report["versions"][t] = {
            "version": ver,
            "binarySha256": hashlib.sha256(Path(p).read_bytes()).hexdigest(),
        }
with tempfile.TemporaryDirectory() as wd:
    os.chdir(wd)
    media = Path("media")
    wanted = []
    for group in ["Café live", "東京", "Room 01"]:
        d = media / group / "audio takes"
        d.mkdir(parents=True)
        for j in range(48):
            path = d / f"{j:03}.wav"
            path.write_bytes(bytes([j]) * (4097 + j))
            wanted.append(str(path))
        (d / "notes.txt").write_text("skip")
    for hidden in [".hidden", "ignored"]:
        d = media / hidden
        d.mkdir()
        (d / "skip.wav").write_bytes(b"x")
    (media / ".ignore").write_text("ignored/\n")
    ids = []
    with open("jobs.ndjson", "w") as f:
        for j in range(32768):
            bad = j % 37 == 0
            row = {
                "id": f"job-{j:05}",
                "status": "failed" if bad else "ok",
                "project": "Café 東京",
            }
            if bad:
                ids.append(row["id"])
            print(json.dumps(row, ensure_ascii=False, separators=(",", ":")), file=f)
    Path("malformed.ndjson").write_text('{"id":"job-0","status":"failed"}\n{broken}\n')
    allpaths = [media, *media.rglob("*")]
    allocated = (sum(x.stat().st_blocks for x in allpaths) + 1) // 2
    apparent = (sum((x.stat().st_size + 511) // 512 for x in allpaths) + 1) // 2
    if linux:
        # GNU coreutils 9.7 sums regular files on this tree.
        apparent = (sum(x.stat().st_size for x in allpaths if x.is_file()) + 1023) // 1024
    queues = {}
    report["fixture"] = {
        "jobs": 32768,
        "failed": len(ids),
        "files": len(wanted),
        "physicalKiB": allocated,
        "apparentKiB": apparent,
        "sha256": hashlib.sha256(Path("jobs.ndjson").read_bytes()).hexdigest(),
    }

    def check(case, args, normalize, expected, status=0, timed=True):
        name = args[0] + "-" + case
        if not paths[args[0]]:
            return

        def run():
            start = time.perf_counter_ns()
            p = subprocess.run(
                [*timing, paths[args[0]], *args[1:]],
                capture_output=True,
                env=env,
                timeout=30,
            )
            ms = (time.perf_counter_ns() - start) / 1e6
            raw = p.stdout.decode()
            err = p.stderr.decode()
            try:
                ok = normalize(raw) == expected
            except Exception:
                ok = False
            if p.returncode != status or not ok:
                raise ValueError(
                    {
                        "actualExit": p.returncode,
                        "output": raw[:120],
                        "diagnostic": err.split(" real")[0][:120],
                        "expected": str(expected)[:120],
                    }
                )
            return {
                "elapsedMs": round(ms, 3),
                "toolWallS": float(re.search(r"([\d.]+) real", err)[1]),
                "rssBytes": int(re.search(r"(\d+) +maximum resident set size", err)[1]) * (1024 if linux else 1),
            }

        item = {"argv": args, "expectedExit": status, "correct": True}
        report["cases"][name] = item
        try:
            item["validationProcess"] = run()
        except ValueError as exc:
            item.update(correct=False, failure=exc.args[0])
            return
        if timed:
            queues[name] = run

    def lines(s):
        return s.splitlines()

    def rows(s):
        return [json.loads(x)["id"] for x in lines(s)]

    for t in ["rg", "bgrep"]:
        check("failed", [t, "-F", '"status":"failed"', "jobs.ndjson"], rows, ids)
        check(
            "empty", [t, "-F", '"status":"absent"', "jobs.ndjson"], lines, [], 1, False
        )
        check(
            "literal-malformed",
            [t, "-F", '"status":"failed"', "malformed.ndjson"],
            rows,
            ["job-0"],
            0,
            False,
        )
    for t in ["jq", "bjq"]:
        for query, case, expect, code in [
            ("failed", "failed", ids, 0),
            ("absent", "empty", [], 0),
            ("failed", "malformed", ["job-0"], 5),
        ]:
            check(
                case,
                [
                    t,
                    "-r",
                    f'select(.status=="{query}")|.id',
                    "malformed.ndjson" if case == "malformed" else "jobs.ndjson",
                ],
                lines,
                expect,
                code,
                case == "failed",
            )
    for t in ["awk", "bawk"]:
        for query, case, expect in [
            ("failed", "failed", ids),
            ("absent", "empty", []),
            ("failed", "literal-malformed", ["job-0"]),
        ]:
            check(
                case,
                [
                    t,
                    "-F",
                    '"',
                    f'$8=="{query}" {{print $4}}',
                    "malformed.ndjson" if "malformed" in case else "jobs.ndjson",
                ],
                lines,
                expect,
                0,
                case == "failed",
            )
    for t in ["fd", "bfd"]:
        check(
            "tree",
            [t, "-t", "f", "-e", "wav", ".", "media"],
            lambda x: sorted(lines(x)),
            sorted(wanted),
        )
    check(
        "tree",
        ["rg", "--files", "-g", "*.wav", "media"],
        lambda x: sorted(lines(x)),
        sorted(wanted),
    )
    for t in ["du", "bdu"]:
        check("allocated", [t, "-sk", "media"], lambda x: int(x.split()[0]), allocated)
        if t == "bdu":
            # Darwin bdu charges files. macOS du -A charges rounded sizes of all inodes.
            apparent_files = sum(x.stat().st_size for x in allpaths if x.is_file())
            check(
                "file-bytes",
                [t, "-sb", "media"],
                lambda x: int(x.split()[0]),
                apparent_files,
                0,
                False,
            )
            check(
                "file-KiB",
                [t, "-ask", "media"],
                lambda x: int(x.split()[0]),
                (apparent_files + 1023) // 1024,
                0,
                False,
            )
            report["fixture"].update(
                fileBytes=apparent_files,
                inodeBytes=sum(x.stat().st_size for x in allpaths),
            )
            Path("tiny/sub").mkdir(parents=True)
            Path("tiny/sub/three").write_bytes(b"abc")
            check("tiny", [t, "-ask", "tiny"], lambda x: int(x.split()[0]), 1, 0, False)
            tiny = [Path("tiny"), *Path("tiny").rglob("*")]
            expected = (sum(x.stat().st_size for x in tiny) + 1023) // 1024
            check(
                "tiny", ["du", "--apparent-size" if linux else "-A", "-sk", "tiny"],
                lambda x: int(x.split()[0]), 1 if linux else 2, 0, False
            )
        if t == "du":
            check(
                "apparent",
                [t, "--apparent-size" if linux else "-A", "-sk", "media"],
                lambda x: int(x.split()[0]),
                apparent,
                0,
                False,
            )
    if any(not case["correct"] for case in report["cases"].values()):
        print(json.dumps(report, indent=2))
        sys.exit("Answer check failed before timing. Inspect the report.")
    samples = {name: [] for name in queues}
    for i in range(8):
        for name in list(queues)[:: 1 if i % 2 == 0 else -1]:
            samples[name].append(queues[name]())
    for name, runs in samples.items():
        warm = [s["elapsedMs"] for s in runs[1:]]
        report["cases"][name].update(
            first=runs[0],
            warm=runs[1:],
            warmMedianMs=statistics.median(warm),
            warmSpreadMs=[min(warm), max(warm)],
        )
print(json.dumps(report, indent=2))
