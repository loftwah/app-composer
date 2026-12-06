"""Replay the public-safe recipe schema on two disposable loopback PDSs."""

from os import environ
from pathlib import Path
from tempfile import TemporaryDirectory
from shutil import copyfile
from subprocess import check_output, run
from sys import argv

source = Path(__file__).resolve().parent
node = Path(check_output(["node", "-p", "process.execPath"], text=True).strip())
environment = dict(environ, PATH=str(node.parent) + ":" + environ["PATH"])
runtime = check_output(["node", "-p", "process.versions.node"], text=True).strip()
if int(runtime.split(".")[0]) < 24:
    raise SystemExit("Select Node 24 or newer before running the PDS test.")

hosted = len(argv) > 1
entry = "recipe-hosted.mjs" if hosted else "recipe-roundtrip.mjs"
dependencies = '"@atproto/oauth-client-node":"0.5.24","@atproto/lexicon":"0.7.23"'
if not hosted:
    dependencies += ',"@atproto/dev-env":"0.8.3"'

with TemporaryDirectory(prefix="maestro-atproto-") as temporary:
    workspace = Path(temporary)
    (workspace / "package.json").write_text(
        '{"private":true,"dependencies":{' + dependencies + '}}'
    )
    run(["npm", "install", "--no-audit", "--no-fund"], cwd=workspace, env=environment, timeout=100, check=True)
    files = ["recipe-hosted.mjs", "recipe-oauth.mjs", "recipe-record.mjs", "recipe.lexicon.json"]
    if not hosted:
        files.append(entry)
    for name in files:
        copyfile(source / name, workspace / name)
    command = [node, entry, *argv[1:]]
    if argv[1:] == ["check-oauth"]:
        copyfile(source / "recipe-oauth.test.mjs", workspace / "recipe-oauth.test.mjs")
        command = [node, "--test", "recipe-oauth.test.mjs"]
    try:
        status = run(command, cwd=workspace, env=environment, timeout=360 if hosted else 45).returncode
    except KeyboardInterrupt:
        status = 130

raise SystemExit(status)
