"""Index a single committed tree, including files removed by the experiment."""
from collections import Counter
import csv
import json
from pathlib import Path
import re
import sys

from inventory import batch_blobs, git, included, scope

BASE = json.loads(Path(__file__).with_name("december.json").read_text())["tasks"]["periods"]["base"]
MECHANICAL = re.compile(
    r"\b(?:rejects?|accepts?|requires?|validates?|fails?|ensures?|allows?|returns?|refuses?|"
    r"throws?|denies|must|never|always|cannot|exactly|no more than|at least|no fewer|"
    r"asserts?|checks?|bounded|redact\w*|forbid\w*|unique|verify|"
    r"non[- ]empty|invalid|missing|duplicate|default[s]?|maximum|minimum|schema|"
    r"[0-9]+\s*(?:px|ms|kb|minutes|seconds|bytes))\b", re.I)
HUMAN = re.compile(
    r"\b(?:owner approval|authori[sz]ation|discretion|taste|appeal|reader|audience|"
    r"rights|permission to|owner decides|consider|rehearse|intent|prefer|worth|judg\w*)\b", re.I)
SPLIT = re.compile(r"(?<=[.!?;])\s+(?=[A-Z0-9`*\[])|\s+\|\s+(?=.{20})")
CODE = re.compile(r"^`{3,}|^~{3,}|^(?:pnpm|node|npm|git|python3)\s")
HEADERS = re.compile(r"^#{1,6}\s+")
REFERENCES = {
    "docs/agent-proposals.md": "tests/agent-proposals.test.mjs",
    "docs/agent-connect.md": "tests/agent-grants.test.mjs",
    "docs/workspace-access.md": "tests/workspace-access.test.mjs",
    "docs/engineering-baseline.md": "config/dependency-policy.json",
    "docs/source-maintenance.md": "scripts/creator-source.mjs",
    "docs/commit-identity.md": "scripts/commit-identity.mjs",
    "docs/appearance-skin-contract.md": "src/lib/appearance-skin.ts",
    "docs/node-runtime.md": "tests/node-runtime-policy.test.mjs",
    "docs/react-state-ownership.md": "scripts/state-ownership.mjs",
    "docs/delivery-channel.md": "scripts/delivery-channel.mjs",
    "docs/fast-delivery.md": "lib/delivery/release-timing.mjs",
    "docs/analytics-events.md": "lib/usage/index.mjs",
    ".agents/skills/promote-this-release/references/reporting.md": "benchmarks/agent-context/periods-probe.mjs",
}


def statements(source):
    block, fence, start = [], "", 0
    for n, line in enumerate(source.splitlines() + [""], 1):
        t = line.strip()
        marker = t[:3] if t.startswith(("```", "~~~")) else ""
        if fence:
            block.append(t)
            if marker == fence:
                yield start, n, " ".join(block)
                block, fence = [], ""
            continue
        if block and (not t or marker or re.match(r"^(?:#|[-*+] |\d+\. |\||---|\w+: )", t)):
            for part in SPLIT.split(" ".join(block)):
                if part.strip(" |-*"):
                    yield start, n-1, part
            block = []
        if not t or re.fullmatch(r"[ |:-]+", t):
            continue
        if HEADERS.match(t):
            yield n, n, t
            continue
        if not block:
            start = n
        block.append(t)
        fence = marker
    if block:
        yield start, n, " ".join(block)


def classify(text, paths, scripts, path):
    if path == "AGENTS.md" or path.startswith(".agents/"):
        if path.endswith("reporting.md"):
            if text.startswith(("The scope keys", "Each row", "It checks", "Its CTR", "The JSON command",
                                "The output", "A partially", "Run the pack")):
                return "restates", "comparison implementation"
            if text.startswith(("Use non-overlapping","Confirm currency","Convert Ads","Supply the earlier",
                                "Use one total","Use JSON","Pull two","Track qualified","A published link","```sh")):
                return "enforceable", "input or receipt invariant"
        if text.startswith(("Follow [the code comment", "For runtime work", "Repository-only work", "Keep exact release",
                            "Aim for three", "Give each verification", "Record the version", "For each variant",
                            "Record provider", "Save each private", "Apply Dean", "Verify the published",
                            "Scan the complete", "Record version", "Reopen the campaign", "Label scripted",
                            "Compare providers", "Verify actual keyboard", "Replay the changed", "For sharing",
                            "When moving a live", "Delegate only", "Recheck the account", "Confirm the model",
                            "Keep a private campaign", "Save a row", "For each reference", "Use source-unknown")):
            return "enforceable", "workflow, receipt or regression case"
        return "judgment", "authority, editorial, product or operational decision"

    refs = re.findall(r"`([^`\n]+)`", text)
    existing = [ref for ref in refs if ref in paths and not included(ref)]
    commands = [ref for ref in refs if ref.startswith("pnpm ") and ref.split()[1:2] and ref.split()[1] in scripts]
    if HUMAN.search(text):
        return "judgment", "editorial or authority decision"
    if MECHANICAL.search(text):
        return "enforceable", MECHANICAL.search(text).group()
    if existing or commands:
        return "restates", (existing + commands)[0]
    if CODE.search(text):
        return "enforceable", "example"
    if re.search(r"`[^\s`]+(?:\(\)|\.m?ts|\.m?js|\.json|\.astro|\.tsx)`", text):
        return "restates", "symbol or source reference"
    return "judgment", "rationale or unresolved prose"


def index(repo, revision, output):
    output.mkdir(exist_ok=True, parents=True)
    tree = git(repo, "ls-tree", "-lrz", revision).decode().rstrip("\0")
    paths, blobs = set(), []
    for record in tree.split("\0"):
        meta, path = record.split("\t", 1)
        _, kind, oid, size = meta.split()
        paths.add(path)
        if kind == "blob" and (included(path) or path.startswith((".agents/", ".cursor/"))):
            blobs.append((path, oid, int(size)))
    scripts = json.loads(git(repo, "show", revision + ":package.json"))["scripts"]
    counts = Counter()
    with (output/"files.tsv").open("w") as files, (output/"claims.tsv").open("w") as claims:
        table = csv.writer(files, delimiter="\t")
        detail = csv.writer(claims, delimiter="\t")
        table.writerow(["path","bytes","purpose","restates","enforceable","judgment","blob"])
        detail.writerow(["path","start","end","classification","signal","related source","text"])
        for path, oid, size, data in batch_blobs(repo, blobs):
            tally = Counter()
            if included(path):
                for first, last, text in statements(data.decode()):
                    category, basis = classify(text, paths, scripts, path)
                    detail.writerow([path,first,last,category,basis,REFERENCES.get(path,""),text])
                    tally[category] += 1
            table.writerow([path,size,("design brief" if path.startswith(".impeccable/") else scope(path)) if included(path) else "executable",tally["restates"],
                            tally["enforceable"],tally["judgment"],oid])
            counts.update(tally)
    print(revision, len(blobs), sum(row[2] for row in blobs), counts)


if __name__ == "__main__":
    index(Path(__file__).resolve().parents[2], sys.argv[2] if len(sys.argv)>2 else BASE, Path(sys.argv[1]))
