"""Distinguish source lines returned to a worker from listings and prompt availability."""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import json
import re
import sys

from december import original, target, run
from score import events, NETWORK


def manifest(repo, rev):
    return {path: meta for meta, path in (
        item.split("\t", 1) for item in run.git(repo, "ls-tree", "-rz", rev).decode().rstrip("\0").split("\0")
    )}


def verify(root, output):
    repo = Path(__file__).resolve().parents[2]
    protocol = run.PROTOCOL
    task = protocol["tasks"]["periods"]
    source = manifest(repo, task["base"])
    source[target] = source.pop(original)
    paths = {p for p in source if run.treatment_file(p)}
    common = {p: meta for p, meta in source.items() if p not in paths}
    cases = json.loads((output/"assignments.private.json").read_text())
    assert len(cases) == 9 and {(c["condition"], c["replicate"]) for c in cases} == {
        (label, i) for label in "ABC" for i in range(1,4)}
    template = root/"source-periods"
    unique = defaultdict(set)
    for path in paths:
        for line in (template/path).read_text().splitlines():
            if len(line.strip()) >= 32:
                unique[line.strip()].add(path)
    seen = {}
    trees = defaultdict(set)
    for case in cases:
        name, label = case["trial"], case["condition"]
        work, result = root/name, output/name
        if not (result/"judge-input.json").exists():
            continue
        audit = json.loads((result/"audit.private.json").read_text())
        assert audit["completed"] and not audit["crossoverCommands"] and not audit["networkCommands"]
        assert not audit["externalPathMentions"]
        start = json.loads((result/"start.json").read_text())
        tracked = manifest(work, start["tree"])
        trees[label].add(start["tree"])
        assert {p:m for p,m in tracked.items() if p not in paths} == common
        eligible = paths if label == "A" else {"AGENTS.md", *(task["domain"] if label == "B" else [])}
        assert set(tracked) - set(common) == eligible
        for p in eligible:
            if label != "A" and p == "AGENTS.md":
                assert run.git(work, "show", start["tree"]+":"+p).decode() == protocol["minimalRoot"]
            else:
                assert source[p] == tracked[p]
        hits = defaultdict(set)
        commands = []
        for event in events(result/"transcript.jsonl"):
            if event["type"] != "item.completed":
                continue
            item = event["item"]
            if item["type"] == "file_change":
                assert all(Path(c["path"]).resolve().is_relative_to(work) for c in item["changes"])
                continue
            if item["type"] != "command_execution":
                assert item["type"] in {"agent_message","reasoning"}
                continue
            command = item["command"]
            commands.append(command)
            assert not NETWORK.search(command)
            for line in item.get("aggregated_output","").splitlines():
                stripped = re.sub(r"^\s*\d+[:\t]", "",line).strip()
                if stripped == protocol["minimalRoot"].strip().splitlines()[-1]:
                    hits["AGENTS.md"].add("body")
                if len(unique.get(stripped,())) == 1:
                    path = next(iter(unique[stripped]))
                    if path in eligible:
                        hits[path].add("search" if re.match(r"^\s*\d+:",line) else "body")
                for path in re.findall(r"^([^:]+):(?:\d+:)?",line):
                    if path in eligible:
                        hits[path].add("search")
        (result/"commands.private.json").write_text(json.dumps(commands,indent=2))
        packet = (result/"judge-input.json").read_text()
        assert not re.search(r'AGENTS\.md|SKILL\.md|/Users/|refs/heads/|^index [a-f0-9]|assignments.private',packet,re.M)
        seen[name] = {"returned":{p:sorted(v) for p,v in hits.items()},
                      "packet":sha256(packet.encode()).hexdigest(), "commands":len(commands)}
    assert all(len(values)==1 for values in trees.values())
    print(len(seen), "verified")
    if len(seen)==9:
        run.dump(output/"exposure.json",seen)


if __name__ == "__main__":
    verify(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
