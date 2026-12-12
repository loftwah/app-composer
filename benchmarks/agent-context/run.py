#!/usr/bin/env python3
"""Run fresh local Codex trials. Keep artifacts and transcripts outside the checkouts."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import json
import os
import random
import shutil
import subprocess
import time
import uuid

PROTOCOL = json.loads(Path(__file__).with_name("protocol.json").read_text())
ROOT = "AGENTS.md"
GUIDANCE_DIRS = {".agents", ".claude", ".cursor", ".opencode", ".codex", "skills"}
PROSE = {".adoc", ".markdown", ".md", ".mdc", ".mdx", ".rst", ".txt"}
RUNTIME_DIRS = {"evidence", "fixtures", "history", "licenses", "public", "vendor"}
DIRECTIVES = {"agents.md", "agents.override.md", "claude.md", "gemini.md", ".cursorrules"}


def treatment_file(name):
    """Exclude published material and test data. Include nested agent directives."""
    path = Path(name.lower())
    if path.name in DIRECTIVES or path.name.endswith(".instructions.md"):
        return not RUNTIME_DIRS.intersection(path.parts[:-1])
    if GUIDANCE_DIRS.intersection(path.parts[:-1]):
        return path.suffix in PROSE or path.suffix == ".rules"
    if RUNTIME_DIRS.intersection(path.parts[:-1]):
        return False
    return path.suffix in PROSE and (
        len(path.parts) == 1 or path.parts[0] == "docs" or path.name == "skill.md"
    )


def run(args, cwd, **kwargs):
    return subprocess.run(args, cwd=cwd, check=True, **kwargs)


def git(cwd, *args):
    return subprocess.check_output(["git", *args], cwd=cwd)


def dump(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def archive(repo, base, dest):
    dest.mkdir()
    with subprocess.Popen(["git", "archive", base], cwd=repo, stdout=subprocess.PIPE) as source:
        run(["tar", "-xf", "-"], cwd=dest, stdin=source.stdout)
        if source.wait():
            raise RuntimeError(f"git archive failed for {base}")


def prepare(args):
    args.scratch.mkdir(parents=True, exist_ok=True)
    args.output.mkdir(parents=True, exist_ok=True)
    cases = []
    for task_id, task in PROTOCOL["tasks"].items():
        repo = args.repos / task["repo"]
        base = git(repo, "rev-parse", task["base"]).decode().strip()
        template = args.scratch / f"source-{task_id}"
        archive(repo, base, template)
        baseline = dict(
            (p, sha256((template / p).read_bytes()).hexdigest())
            for p in sorted(git(repo, "ls-tree", "-rz", "--name-only", base).decode().strip("\0").split("\0"))
            if treatment_file(p)
        )
        if ROOT not in baseline or set(task["domain"]) - baseline.keys():
            raise RuntimeError(f"Missing registered context in {task_id}")
        for condition in PROTOCOL["conditions"]:
            for replicate in range(1, PROTOCOL["replicatesPerCondition"] + 1):
                cases.append({
                    "trial": uuid.uuid4().hex[:12], "task": task_id, "condition": condition,
                    "replicate": replicate, "source": base, "context": baseline,
                })
    random.Random(20261205).shuffle(cases)
    dump(args.output / "assignments.private.json", cases)


def launch(args):
    executable = str(Path(shutil.which("codex")).resolve())
    node = str(Path(args.node).resolve())
    node_root = str(Path(node).parent.parent)
    resources = Path.home() / "Library/Caches/ms-playwright"
    rg = Path(shutil.which("rg")).resolve().parent
    path = os.pathsep.join([str(Path(node).parent), str(rg), "/opt/homebrew/bin", "/usr/bin", "/bin"])
    visible_roots = [node_root, str(rg), "/opt/homebrew", str(resources), str(Path(executable).parent)]
    version = subprocess.check_output([executable, "--version"], text=True).strip().split()[-1]
    if version != PROTOCOL["cli"]:
        raise RuntimeError(f"Expected Codex CLI {PROTOCOL['cli']}, got {version}")
    cases = json.loads((args.output / "assignments.private.json").read_text())
    if args.task:
        cases = [case for case in cases if case["task"] == args.task]

    def trial(case):
        task_id = case["task"]
        task = PROTOCOL["tasks"][task_id]
        condition = case["condition"]
        name = case["trial"]
        template = args.scratch / f"source-{task_id}"
        workspace = args.scratch / name
        result = args.output / name
        result.mkdir()
        # macOS clonefile is copy-on-write and provides independent editable files.
        run(["cp", "-cR", str(template), str(workspace)], cwd=args.scratch)
        retained = case["context"]
        if condition != "A":
            allowed = set(task["domain"] if condition == "B" else [])
            for file in retained.keys() - allowed:
                (workspace / file).unlink()
            (workspace / ROOT).write_text(PROTOCOL["minimalRoot"])
        context = {
            path: sha256((workspace / path).read_bytes()).hexdigest()
            for path in retained if (workspace / path).is_file()
        }
        home = args.auth / "homes" / name
        home.mkdir(parents=True)
        (home / "auth.json").symlink_to(args.auth / "auth.json")
        sandbox_config = [
            'default_permissions = "trials"', 'approval_policy = "never"', 'web_search = "disabled"',
            '', '[permissions.trials.filesystem]', '":minimal" = "read"', '":workspace_roots" = "write"',
            *(f'{json.dumps(directory)} = "read"' for directory in visible_roots),
            f'{json.dumps(str(args.auth.parent))} = "deny"',
            '', '[permissions.trials.network]', 'enabled = false',
        ]
        (home / "config.toml").write_text("\n".join(sandbox_config) + "\n")
        case_env = {
            "HOME": str(workspace), "PATH": path, "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_CONFIG_GLOBAL": os.devnull, "CODEX_HOME": str(home),
        }
        git_env = dict(case_env, GIT_AUTHOR_NAME="Benchmark", GIT_AUTHOR_EMAIL="benchmark@example.invalid",
                       GIT_COMMITTER_NAME="Benchmark", GIT_COMMITTER_EMAIL="benchmark@example.invalid",
                       GIT_AUTHOR_DATE="2026-12-05T00:00:00Z", GIT_COMMITTER_DATE="2026-12-05T00:00:00Z")
        for command in (["init", "-q"], ["add", "-f", "."], ["commit", "-qm", "Trial baseline"]):
            run(["git", "-c", "core.hooksPath=/dev/null", "-c", "core.compression=1", *command], cwd=workspace, env=git_env)
        sources = set(git(args.repos / task["repo"], "ls-tree", "-rz", "--name-only", case["source"]).decode().strip("\0").split("\0"))
        tracked = set(git(workspace, "ls-files", "-z").decode().strip("\0").split("\0"))
        if (sources ^ tracked) - retained.keys():
            raise RuntimeError(f"Non-treatment file set differs in {name}")
        if task_id == "paperwork":
            run(["cp", "-cR", str(args.repos / task["repo"] / "node_modules"),
                 str(workspace / "node_modules")], cwd=workspace)
        temporary = workspace / ".git" / "trial-tmp"
        temporary.mkdir()
        case_env["TMPDIR"] = str(temporary)
        baseline = git(workspace, "rev-parse", "HEAD^{tree}").decode().strip()
        dump(result / "start.json", {"tree": baseline,
                                    "cli": version, "context": context, "contextBytes": sum((workspace / p).stat().st_size for p in context)})
        command = [
            executable, "exec", "-C", str(workspace), "-m", PROTOCOL["worker"],
            "--ignore-rules", "--ephemeral", "--json",
            "-c", f'model_reasoning_effort="{PROTOCOL["reasoningEffort"]}"',
            task["prompt"],
        ]
        start = time.monotonic()
        with (result / "transcript.jsonl").open("w") as log, (result / "stderr.txt").open("w") as err:
            try:
                process = subprocess.run(command, env=case_env, cwd=workspace, stdin=subprocess.DEVNULL,
                                         stdout=log, stderr=err, timeout=PROTOCOL["timeoutSeconds"])
                status = process.returncode
            except subprocess.TimeoutExpired:
                status = "timeout"
        # Annotate local Git with new, non-ignored files so the patch is complete.
        run(["git", "add", "-N", "."], cwd=workspace, env=git_env)
        patch = git(workspace, "diff", "--no-ext-diff", "--no-color", "--no-renames", "--full-index", baseline).decode()
        (result / "patch.private.diff").write_text(patch)
        dump(result / "finish.json", {"status": status, "seconds": round(time.monotonic() - start, 3)})
        print(f"{name} finished ({status})", flush=True)

    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        list(pool.map(trial, cases))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=["prepare", "launch"])
    for name in ("scratch", "repos", "output", "auth"):
        parser.add_argument(f"--{name}", type=lambda p: Path(p).resolve(), required=True)
    parser.add_argument("--jobs", type=int, default=3)
    parser.add_argument("--node", default=shutil.which("node"))
    parser.add_argument("--task", choices=PROTOCOL["tasks"])
    args = parser.parse_args()
    {"prepare": prepare, "launch": launch}[args.phase](args)


if __name__ == "__main__":
    main()
