import csv
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from compare import compare


class ExportComparisonTests(unittest.TestCase):
    def setUp(self):
        workspace = tempfile.TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.root = Path(workspace.name)
        shutil.copytree(Path(__file__).parent / "fixtures", self.root, dirs_exist_ok=True)
        self.manifest = self.root / "comparison.json"

    def edit_csv(self, edit):
        path = self.root / "after.csv"
        with path.open(newline="") as stream:
            rows = list(csv.reader(stream))
        edit(rows)
        with path.open("w", newline="") as stream:
            csv.writer(stream).writerows(rows)

    def test_cli_and_weighted_results(self):
        run = subprocess.run([sys.executable, str(Path(__file__).with_name("compare.py")), str(self.manifest)],
                             capture_output=True, text=True, check=True)
        output = json.loads(run.stdout)
        self.assertEqual(output["source"], "synthetic")
        self.assertEqual(output["metrics"]["link_ctr_pct"],
                         {"before": "2.0000", "after": "2.5000", "change": "0.5000"})
        self.assertEqual(output["metrics"]["cost_per_link_click"]["change"], "-0.9000")
        self.assertEqual(output["metrics"]["cost_per_conversion"]["after"], "15.0000")
        self.assertNotIn("1001", run.stdout)

    def test_invalid_paths_dates_and_settings_do_not_echo_input(self):
        canary = "private-campaign-canary"
        original = self.manifest.read_text()
        before = (self.root / "after.csv").read_bytes()
        cli = [sys.executable, str(Path(__file__).with_name("compare.py")), str(self.manifest)]
        for field, expected in [("file", "readable"), ("timezone", "timezone"), ("date", "Row 2")]:
            with self.subTest(field=field):
                manifest = json.loads(original)
                (self.root / "after.csv").write_bytes(before)
                if field == "date":
                    self.edit_csv(lambda rows: rows[1].__setitem__(2, canary))
                else:
                    manifest["after"][field] = canary
                self.manifest.write_text(json.dumps(manifest))
                run = subprocess.run(cli, capture_output=True, text=True)
                self.assertEqual(run.returncode, 2)
                self.assertEqual(run.stdout, "")
                self.assertIn(expected, run.stderr)
                self.assertNotIn(canary, run.stderr)
                self.assertNotIn(str(self.root), run.stderr)

    def test_partial_metric_propagates_without_hiding_other_totals(self):
        self.edit_csv(lambda r: r[2].__setitem__(-1, "—"))
        metrics = compare(self.manifest)["metrics"]
        self.assertIsNone(metrics["conversions"]["after"])
        self.assertIsNone(metrics["cost_per_conversion"]["change"])
        self.assertEqual(metrics["link_clicks"]["after"], 75)

    def test_zero_is_preserved_and_zero_denominator_is_null(self):
        def zero(rows):
            for row in rows[1:]:
                row[-3:] = ["0", "0", "0"]
        self.edit_csv(zero)
        metrics = compare(self.manifest)["metrics"]
        self.assertEqual(metrics["link_clicks"]["after"], 0)
        for key in ("link_ctr_pct", "cost_per_link_click", "cost_per_conversion"):
            self.assertIsNone(metrics[key]["after"])

    def test_ambiguous_grain_and_invalid_cells_fail(self):
        def extra(rows):
            for row in rows:
                row.append("Age")
        edits = {
            "breakdown": extra,
            "duplicate": lambda r: r.append(r[-1]),
            "subtotal": lambda r: r[1].__setitem__(1, ""),
            "empty": lambda r: r.__delitem__(slice(1, None)),
            "malformed row": lambda r: r[1].pop(),
            "mixed date grain": lambda r: r[1].__setitem__(2, "2026-11-10"),
            "multiple accounts": lambda r: r[1].__setitem__(0, "12345"),
            "attribution missing": lambda r: r[1].__setitem__(4, "Multiple attribution settings"),
            "ambiguous number": lambda r: r[1].__setitem__(-1, "1,5"),
            "fractional impression count": lambda r: r[1].__setitem__(-3, "1.5"),
        }
        original = (self.root / "after.csv").read_bytes()
        for label, edit in edits.items():
            with self.subTest(label=label):
                (self.root / "after.csv").write_bytes(original)
                self.edit_csv(edit)
                with self.assertRaises(ValueError):
                    compare(self.manifest)

    def test_export_settings_must_align(self):
        base = (self.root / "after.csv").read_text()
        for old, new in [("7-day click", "1-day click"), ("(AUD)", "(USD)"), ("1000,", "999,"),
                         ("2026-11-15", "2026-11-16"), ("2026-11-09", "2026-11-08")]:
            with self.subTest(change=new):
                (self.root / "after.csv").write_text(base.replace(old, new))
                with self.assertRaises(ValueError):
                    compare(self.manifest)
        (self.root / "after.csv").write_text(base)
        manifest = self.manifest.read_text()
        for key, value in [("timezone", "UTC"), ("selection", "Active campaigns only"),
                           ("conversion_column", "Results"), ("conversion_column", "Website leads")]:
            with self.subTest(field=key):
                config = json.loads(manifest)
                config["after"][key] = value
                self.manifest.write_text(json.dumps(config))
                with self.assertRaises(ValueError):
                    compare(self.manifest)
