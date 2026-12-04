#!/usr/bin/env python3
"""Inventory tracked text without materializing repositories or sending prose to a model."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import csv
import io
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import urlsplit

from run import DIRECTIVES, GUIDANCE_DIRS, treatment_file

EXTENSIONS = {".adoc", ".markdown", ".md", ".mdc", ".mdx", ".org", ".rst", ".txt", ".rules"}
ENFORCEABLE = re.compile(
    r"\b(?:schema|types?|test[s]?|lint|validate|reject|compile|check|require|assert|must|"
    r"never|forbid|fail|idempotent|bounded|before|only|maximum|minimum)\b", re.I
)
SOURCE = re.compile(
    r"`(?:[\w.-]+/)+[\w.-]+(?:#[\w.-]+)?`|"
    r"`(?:pnpm|npm|node|bun|cargo|make|git|python3?|wrangler) [^`]+`"
)
JUDGMENT = re.compile(
    r"\b(?:owner|autho[rz](?:e|ed|ation)|authority|approval|taste|evidence|"
    r"consider|prefer|proportionate|worth|judge|why|meaningful|human|intent|"
    r"historical|observed|measured|rights|rehearse|audience)\b", re.I
)


def git(cwd, *args):
    return subprocess.check_output(
        ["git", "-C", str(cwd), *args], stderr=subprocess.PIPE, timeout=180
    )


def scope(name):
    path = Path(name.lower())
    parent = path.parts[:-1]
    if any(part in parent for part in ("fixtures", "examples", "vendor", "third_party", "licenses")):
        return "fixture-or-vendored"
    if any(part in parent for part in ("history", "evidence", "research", "archive")):
        return "record"
    if path.name in DIRECTIVES or set(parent) & GUIDANCE_DIRS or path.suffix in {".mdc", ".rules"}:
        return "agent-guidance"
    if path.name in {"llms.txt", "llms-full.txt"} or path.parts[:4] == ("public", "roles", "v1", "prompts"):
        return "public-agent-reference"
    if treatment_file(name) or set(parent) & {"docs", "spec", "specs", "architecture", "design"}:
        return "reference"
    return "reader-or-runtime"


def included(name):
    path = Path(name.lower())
    return (
        path.suffix in EXTENSIONS
        or path.name in DIRECTIVES
        or path.name in {"llms.txt", "llms-full.txt"}
        or bool(set(path.parts[:-1]) & GUIDANCE_DIRS and path.suffix in {".txt", ".rules"})
    )


def units(source):
    """Yield heading context and numbered review units, preserving tables and fenced examples."""
    heading, start, lines, fence = "", 0, [], ""
    for number, line in enumerate(source.splitlines(), 1):
        text = line.strip()
        if not fence and (not text or re.match(r"^(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|\|)", text)):
            if lines:
                yield start, number - 1, heading, " ".join(lines)
                lines = []
            if re.match(r"^#{1,6}\s", text):
                heading = text.lstrip("# ")
                continue
        if not text and not fence:
            continue
        if not lines:
            start = number
        lines.append(text)
        if text.startswith(("```", "~~~")):
            if not fence:
                fence = text[:3]
            elif text == fence:
                fence = ""
                yield start, number, heading, " ".join(lines)
                lines = []
    if lines:
        yield start, number, heading, " ".join(lines)


def classify(text, file_scope):
    if file_scope in {"record", "fixture-or-vendored", "reader-or-runtime", "public-agent-reference"}:
        return "judgment", "Protected purpose. Review against its owning reader, runtime, fixture or evidence contract."
    if ENFORCEABLE.search(text) and not JUDGMENT.search(text):
        return "enforceable", "Candidate invariant. Find its executable entry point and negative case."
    if SOURCE.search(text) and not JUDGMENT.search(text):
        return "restates", "Candidate source duplication. Check the named implementation before deleting."
    return "judgment", "Candidate intent, rationale or mixed claim. Confirm and split during review."


def batch_blobs(repo, entries):
    if not entries:
        return
    ids = "\n".join(item[1] for item in entries).encode() + b"\n"
    data = io.BytesIO(
        subprocess.run(["git", "cat-file", "--batch"], cwd=repo, input=ids, check=True,
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=180).stdout
    )
    for name, oid, size in entries:
        header = data.readline().split()
        if header != [oid.encode(), b"blob", str(size).encode()]:
            raise ValueError(f"Unexpected blob header for {name}")
        source = data.read(size)
        if data.read(1) != b"\n":
            raise ValueError(f"Unexpected blob boundary for {name}")
        yield name, oid, size, source


def scan(name, route, github, local, scratch):
    meta = github.get(name, {})
    branch = (meta.get("defaultBranchRef") or {}).get("name", "main")
    remote = f"https://github.com/loftwah/{name}.git"
    record = {"repo": name, "scopeSource": route, "branch": branch,
              "archived": bool(meta.get("isArchived")), "private": bool(meta.get("isPrivate"))}
    try:
        repo = local.get(name) or (scratch / name if (scratch / name).is_dir() else None)
        head = git(scratch, "ls-remote", "--exit-code", remote, f"refs/heads/{branch}").decode().split()[0]
        if repo:
            try:
                git(repo, "cat-file", "-e", f"{head}^{{tree}}")
            except subprocess.CalledProcessError:
                repo = None
        if not repo:
            repo = scratch / name
            git(scratch, "clone", "--quiet", "--depth=1", "--no-checkout", "--branch", branch, remote, str(repo))
        if git(repo, "rev-parse", f"{head}^{{commit}}").decode().strip() != head:
            raise ValueError("Snapshot SHA differs from the observed default branch")
        tree = git(repo, "ls-tree", "-lrz", head).decode()
        entries = []
        for item in tree.strip("\0").split("\0"):
            if not item:
                continue
            details, path = item.split("\t", 1)
            mode, kind, oid, size = details.split()
            if kind == "blob" and included(path):
                entries.append((path, oid, int(size)))
        files, claims = [], []
        for path, oid, size, blob in batch_blobs(repo, entries):
            file_scope = scope(path)
            files.append((name, head, path, size, file_scope, oid))
            for first, last, heading, claim in units(blob.decode("utf-8", errors="replace")):
                category, reason = classify(claim, file_scope)
                claims.append((name, path, first, last, heading, category, "triage", reason, claim))
        record.update(sha=head, files=len(files), bytes=sum(row[3] for row in files), units=len(claims))
        return record, files, claims
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired, ValueError) as error:
        record["error"] = f"{type(error).__name__}: {getattr(error, 'cmd', str(error))}"
        return record, [], []


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for param in ("repos", "github", "scratch", "output"):
        parser.add_argument(f"--{param}", type=Path, required=True)
    parser.add_argument("--projects", type=Path, default=Path(__file__).with_name("repos.json"))
    args = parser.parse_args()
    projects = json.loads(args.projects.read_text())
    github = {entry["name"]: entry for entry in json.loads(args.github.read_text())}
    local = {}
    for path in sorted(args.repos.iterdir()):
        if (path / ".git").exists():
            try:
                url = git(path, "remote", "get-url", "origin").decode().strip()
            except subprocess.CalledProcessError:
                continue
            name = Path(urlsplit(url).path).name.removesuffix(".git")
            if name in projects and ("github.com/loftwah/" in url or "github.com:loftwah/" in url):
                local.setdefault(name, path)
    args.scratch.mkdir(parents=True, exist_ok=True)
    args.output.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=6) as pool:
        jobs = [pool.submit(scan, name, route, github, local, args.scratch) for name, route in projects.items()]
    records = []
    with (args.output / "files.private.tsv").open("w", newline="") as file, \
         (args.output / "claims.private.tsv").open("w", newline="") as claim:
        file_rows, claim_rows = csv.writer(file, delimiter="\t"), csv.writer(claim, delimiter="\t")
        file_rows.writerow(("repo", "commit", "path", "bytes", "scope", "blob"))
        claim_rows.writerow(("repo", "path", "start", "end", "heading", "classification", "review", "basis", "text"))
        for job in jobs:
            record, files, claims = job.result()
            records.append(record)
            file_rows.writerows(files)
            claim_rows.writerows(claims)
    (args.output / "repositories.private.json").write_text(json.dumps(records, indent=2) + "\n")


if __name__ == "__main__":
    main()
