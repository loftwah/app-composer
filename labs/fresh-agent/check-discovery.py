"""Check the bootstrap and skill catalogue in isolated Codex or OpenCode input."""
import argparse
import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import shutil
import subprocess
import tempfile
from threading import Thread

ROOT = Path(__file__).resolve().parents[2]
SKILL = Path(".agents/skills/review-handoff/SKILL.md")
TASK = "Which project owns Spin?"


class Probe(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        size = int(self.headers.get("Content-Length", "0"))
        if self.path != "/v1/chat/completions" or not 0 < size <= 2_000_000:
            self.send_error(400)
            return
        self.server.inputs.append(self.rfile.read(size))
        # Stop before any inference. A separate title request can arrive first.
        self.send_response(400)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b'{"error":{"message":"probe complete"}}')


def capture(client, binary, enabled):
    with tempfile.TemporaryDirectory() as tmp:
        home = Path(tmp)
        repo = home / "fixture"
        repo.mkdir()
        env = dict(PATH=os.environ["PATH"], HOME=tmp, CODEX_HOME=str(home / ".codex"),
                   OPENCODE_DISABLE_AUTOUPDATE="true", OPENCODE_DISABLE_MODELS_FETCH="true",
                   OPENCODE_DISABLE_DEFAULT_PLUGINS="true", DO_NOT_TRACK="1")
        (home / ".codex").mkdir()
        for key in ("CONFIG", "CACHE", "STATE", "DATA"):
            env[f"XDG_{key}_HOME"] = str(home / key.lower())

        def run(*args, check=True):
            return subprocess.run(args, cwd=repo, env=env, capture_output=True,
                                  timeout=30, check=check)

        run("git", "init", "-q")
        if enabled:
            (repo / SKILL).parent.mkdir(parents=True)
            for path in (Path("AGENTS.md"), SKILL):
                shutil.copyfile(ROOT / path, repo / path)
        if client == "codex":
            return [run(binary, "debug", "prompt-input", TASK).stdout]

        with HTTPServer(("127.0.0.1", 0), Probe) as server:
            server.inputs = []
            config = {
                "enabled_providers": ["fixture"],
                "provider": {"fixture": {
                    "name": "fixture", "npm": "@ai-sdk/openai-compatible",
                    "options": {"baseURL": f"http://127.0.0.1:{server.server_port}/v1",
                                "apiKey": "fictional"},
                    "models": {"probe": {"name": "probe"}},
                }},
            }
            (repo / "opencode.json").write_text(json.dumps(config))
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                run(binary, "run", "--standalone", "--model", "fixture/probe",
                    "--format", "json", TASK, check=False)
            finally:
                server.shutdown()
                thread.join()
            return server.inputs


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("client", choices=("codex", "opencode"))
    parser.add_argument("--binary", help="Path to the installed client")
    args = parser.parse_args()
    binary = str(Path(args.binary).resolve()) if args.binary else args.client
    version = subprocess.check_output([binary, "--version"], text=True).strip()
    for enabled in (False, True):
        inputs = capture(args.client, binary, enabled)
        if not inputs:
            raise SystemExit("No input captured. Check the client version and local provider support.")
        body = max(inputs, key=len)
        result = {
            "version": version, "fixture": enabled, "bytes": len(body),
            "map": b"docs/project-map.md" in body,
            "spin": b"Spin is a maintained Maestro mini app" in body,
            "skill": b"review-handoff" in body and b"Resume an interrupted GitHub pull request" in body,
        }
        print(json.dumps(result))
        if TASK.encode() not in body or any(result[k] != enabled for k in ("map", "spin", "skill")):
            raise SystemExit("Unexpected model input. Check guidance, skill discovery and client support.")


if __name__ == "__main__":
    main()
