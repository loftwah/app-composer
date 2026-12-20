import json
from pathlib import Path
import tempfile
import unittest

from run_inventory import seal, sha256_file, withdrawal


class InventoryTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / "storage-receipt.json").write_text(json.dumps(dict(runId="run-a", outcome="completed")))
        self.plan = dict(runId="run-a", revision="a"*40, issue=2003, costMicroAUD=0, artifacts=[])
        for name, parents in [("source", []), ("model", []), ("split", ["source"]),
                              ("checkpoint", ["split", "model"]), ("result", ["checkpoint"]),
                              ("export", ["result"])]:
            path = self.root / name
            path.write_text(name)
            path.chmod(0o600)
            self.plan["artifacts"].append(dict(id=name, kind=name, parents=parents,
                version="v1", allowedUse="fixture", path=name, retention="local-only",
                sha256=sha256_file(path)))

    def test_impact_includes_all_descendants_without_changing_original(self):
        manifest = seal(self.root, self.plan)
        self.assertEqual(withdrawal(manifest, "source"),
                         ["source", "split", "checkpoint", "result", "export"])
        self.assertEqual((self.root / "source").read_text(), "source")
        self.assertEqual((self.root / "run-inventory.json").stat().st_mode & 0o777, 0o600)
        with self.assertRaises(FileExistsError):
            seal(self.root, self.plan)

    def test_changed_input_refuses(self):
        (self.root / "source").write_text("changed")
        with self.assertRaises(ValueError):
            seal(self.root, self.plan)

    def test_cycle_or_missing_source_refuses(self):
        self.plan["artifacts"][2]["parents"] = ["result"]
        with self.assertRaises(ValueError):
            withdrawal(self.plan, "source")

    def test_restore_requires_matching_digest(self):
        export = self.plan["artifacts"][-1]
        export.update(retention="archived", restore=dict(remote=True, ok=True, bucket="fixture",
            key="v1/fixture", verified=dict(ok=True, sha256="0"*64)))
        with self.assertRaises(ValueError):
            seal(self.root, self.plan)
        export["restore"]["verified"]["sha256"] = export["sha256"]
        seal(self.root, self.plan)

    def test_unrelated_version_not_affected(self):
        self.assertEqual(withdrawal(self.plan, "model"), ["model", "checkpoint", "result", "export"])
        with self.assertRaises(ValueError):
            withdrawal(self.plan, "unknown")


if __name__ == "__main__":
    unittest.main()
