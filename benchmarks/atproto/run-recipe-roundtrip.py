"""Replay the public-safe recipe schema on two disposable loopback PDSs."""

from os import environ
from pathlib import Path
from tempfile import TemporaryDirectory
from shutil import copyfile
from subprocess import check_output, run

source = Path(__file__).resolve().parent
node = Path(check_output(["node", "-p", "process.execPath"], text=True).strip())
environment = dict(environ, PATH=str(node.parent) + ":" + environ["PATH"])
runtime = check_output(["node", "-p", "process.versions.node"], text=True).strip()
if int(runtime.split(".")[0]) < 24:
    raise SystemExit("Select Node 24 or newer before running the PDS test.")

with TemporaryDirectory(prefix="maestro-atproto-") as temporary:
    workspace = Path(temporary)
    (workspace / "package.json").write_text(
        '{"private":true,"dependencies":{"@atproto/dev-env":"0.8.3","@atproto/lexicon":"0.7.23"}}'
    )
    run(["npm", "install", "--no-audit", "--no-fund"], cwd=workspace, env=environment, timeout=100, check=True)
    for name in ("recipe-roundtrip.mjs", "recipe.lexicon.json"):
        copyfile(source / name, workspace / name)
    run([node, "recipe-roundtrip.mjs"], cwd=workspace, env=environment, timeout=45, check=True)
