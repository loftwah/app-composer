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
                self.assertIn("Leave unrelated details out", result["drafting_focus"])
        self.assertEqual(list(self.root.iterdir()), [])

    def test_personal_and_public_routes(self):
        draft = self.run_desk("article", *BRIEF, "--mode", "personal-draft").stdout
        self.assertIn("approved voice examples", draft)
        self.assertIn("Drafting focus ·", draft)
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

    def test_selected_evidence_is_the_only_context_in_the_draft(self):
        notes = ["--evidence", "The recipient keeps orchids", "--evidence", "Refresh the same address"]
        selection = json.loads(self.run_desk("email", *BRIEF, *notes, "--select-evidence", "--json").stdout)
        self.assertIn("2. The recipient keeps orchids", selection["context"])
        draft = json.loads(self.run_desk("email", *BRIEF, *notes, "--draft-from", "3", "1", "3", "--json").stdout)
        self.assertIn("Refresh the same address", draft["context"])
        self.assertEqual(draft["context"].count("Refresh the same address"), 1)
        self.assertIn("Visible control and observed result", draft["context"])
        self.assertNotIn("orchids", draft["context"])
        invalid = self.run_desk("email", *BRIEF, *notes, "--draft-from", "4", check=False)
        self.assertEqual(invalid.returncode, 2)
        self.assertIn("supplied --evidence", invalid.stderr)

    def test_incomplete_brief(self):
        result = self.run_desk("release", "--project", "Fictional project", check=False)
        self.assertEqual(result.returncode, 2)
        self.assertIn("--outcome", result.stderr)


if __name__ == "__main__":
    unittest.main()
