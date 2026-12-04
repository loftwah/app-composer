#!/usr/bin/env python3
"""Exercise every writing profile and the modes from an unrelated directory."""

import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


DESK = Path(__file__).with_name("writing-desk.py").resolve()
EVIDENCE_CHECKS = {
    "article": "observation",
    "tutorial": "commands",
    "reference": "schema",
    "interface": "screen",
    "accessibility": "purpose",
    "release": "live",
    "landing": "constraints",
    "case-study": "measured",
    "script": "footage",
    "podcast": "tape",
    "caption": "asset",
    "visual-brief": "identity",
    "social": "timely",
    "email": "recipient",
    "support": "recovery",
    "meeting": "transcript",
    "proposal": "decision",
    "game": "inputs",
    "music": "credits",
    "creative": "characters",
    "other": "source",
}
BRIEF = [
    "--project", "Fictional project", "--reader", "First-time reader",
    "--outcome", "Find the next step", "--evidence", "Visible control and observed result",
]


class WritingDeskTest(unittest.TestCase):
    def setUp(self):
        root = TemporaryDirectory(prefix="writing-desk-fixture-")
        self.addCleanup(root.cleanup)
        self.root = Path(root.name)

    def run_desk(self, *args, check=True):
        return subprocess.run(
            [sys.executable, str(DESK), *args], cwd=self.root, text=True, capture_output=True, check=check,
        )

    def test_each_profile(self):
        profiles = json.loads(self.run_desk("--list", "--json").stdout)
        self.assertEqual(set(profiles), set(EVIDENCE_CHECKS))
        for profile, marker in EVIDENCE_CHECKS.items():
            with self.subTest(profile=profile):
                result = json.loads(self.run_desk(profile, *BRIEF, "--json").stdout)
                self.assertIn(marker, result["source_to_open"].lower())
                self.assertTrue(result["shape"])
                self.assertTrue(result["checks"][0].endswith("?"))
                self.assertEqual(result["supplied_references"], ["Visible control and observed result"])
                self.assertEqual(result["patterns"], [])
        self.assertEqual(list(self.root.iterdir()), [])

    def test_personal_and_public_routes(self):
        draft = self.run_desk("article", *BRIEF, "--mode", "personal-draft").stdout
        self.assertIn("approved voice examples", draft)
        self.assertIn("first-person gaps", draft)
        self.assertIn("private profile local", draft)
        script = self.run_desk(
            "script", *BRIEF, "--mode", "author-excerpts", "--public",
            "--destination", "Creator Hub", "--length", "40 seconds",
        ).stdout
        self.assertIn("Destination · Creator Hub", script)
        self.assertIn("Length · 40 seconds", script)
        self.assertIn("voice-packet.py", script)
        self.assertIn("Verify the published revision", script)

    def test_incomplete_brief(self):
        result = self.run_desk("release", "--project", "Fictional project", check=False)
        self.assertEqual(result.returncode, 2)
        self.assertIn("--outcome", result.stderr)


if __name__ == "__main__":
    unittest.main()
