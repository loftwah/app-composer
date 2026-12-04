import gzip
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "private-writing-corpus.py"


class CodexWritingExportTest(unittest.TestCase):
    def test_keeps_user_messages_and_excludes_agent_input(self):
        with tempfile.TemporaryDirectory() as name:
            private = Path(name)
            sessions = private / "sessions"
            sessions.mkdir()
            output = private / "archive"
            text = {"type": "input_text", "text": "Please preserve this\nexactly."}
            wrapper = {"type": "input_text", "text": "<environment_context>Fictional detail</environment_context>"}

            def record(role, parts):
                return {
                    "type": "response_item", "timestamp": "2026-12-01T00:01:00Z",
                    "payload": {"type": "message", "role": role, "content": parts},
                }

            def session(name, source, records):
                path = sessions / f"rollout-{name}.jsonl"
                metadata = {"type": "session_meta", "payload": {"id": f"fixture-{name}", "source": source}}
                path.write_text("".join(json.dumps(row) + "\n" for row in [metadata, *records]))
                return path

            original = record("user", [text, wrapper])
            second = record("user", [text])
            main = session("main", "vscode", [original, record("assistant", [text]), second, second])
            session("child", {"subagent": {"forked": "fixture-main"}}, [record("user", [text])])

            def run(*args):
                return json.loads(subprocess.check_output(
                    [sys.executable, str(SCRIPT), "codex", str(sessions), str(output), *args], text=True,
                ))

            result = run()
            self.assertEqual(result["records"], 3)
            self.assertEqual(result["sourceCounts"]["subagent-excluded"], 1)
            self.assertEqual(result["classes"], {"attribution-unverified": 2, "wrapper-or-mixed": 1})
            version = output / result["version"]
            self.assertEqual(run("--version", version.name), result)
            manifest = json.loads((version / "manifest.json").read_text())
            shard, = manifest["shards"]
            self.assertEqual(shard["member"], main.name)
            self.assertEqual(shard["memberSha256"], hashlib.sha256(main.read_bytes()).hexdigest())
            with gzip.open(version / shard["file"], "rt", encoding="utf-8") as stream:
                records = [json.loads(line) for line in stream]
            self.assertEqual(records[0]["message"], original["payload"])
            self.assertEqual([row["ordinal"] for row in records], [2, 4, 5])
            self.assertEqual(run("--version", version.name, "--find", "preserve this")["matches"], 3)
            self.assertFalse(list(output.glob(".writing-codex-*")))


if __name__ == "__main__":
    unittest.main()
