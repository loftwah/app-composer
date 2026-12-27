import importlib.util
import json
import os
import pathlib
import sys
import tempfile
import unittest
import zipfile
from unittest import mock

source = pathlib.Path(__file__).with_name("storage_preflight.py")
spec = importlib.util.spec_from_file_location("storage_preflight", source)
storage = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = storage
spec.loader.exec_module(storage)

GIB = storage.GIB


def estimate(**kwargs):
    return storage.Estimate(**kwargs)


class PreflightTests(unittest.TestCase):
    def test_unknown_size_defers_before_writing(self):
        result = storage.preflight(pathlib.Path("/tmp/run"), estimate(extraction=None), free=200 * GIB)
        self.assertEqual(result["decision"], "defer")
        self.assertIn("unknown_size", result["reasons"])
        self.assertIsNone(result["peakBytes"])

    def test_low_space_defers(self):
        result = storage.preflight(pathlib.Path("/tmp/run"),
                                   estimate(extraction=2 * GIB, retained=1 * GIB),
                                   free=42 * GIB)
        self.assertEqual(result["decision"], "defer")
        self.assertIn("insufficient_headroom", result["reasons"])
        self.assertLess(result["headroomAfterPeakBytes"], storage.POLICY["minimum_free_after_peak"])

    def test_enough_space_proceeds(self):
        result = storage.preflight(pathlib.Path("/tmp/run"),
                                   estimate(extraction=1 * GIB, retained=1 * GIB),
                                   free=100 * GIB)
        self.assertEqual(result["decision"], "proceed")
        self.assertEqual(result["reasons"], [])
        self.assertEqual(result["peakBytes"], 2 * GIB)

    def test_scratch_over_policy_defers(self):
        result = storage.preflight(pathlib.Path("/tmp/run"),
                                   estimate(extraction=3 * GIB), free=100 * GIB)
        self.assertIn("scratch_over_policy", result["reasons"])

    def test_bounded_exception_allows_a_budget_overrun(self):
        result = storage.preflight(pathlib.Path("/tmp/run"),
                                   estimate(extraction=3 * GIB), free=100 * GIB,
                                   exception="one 3 GiB extraction, approved for this run")
        self.assertEqual(result["decision"], "proceed")
        self.assertEqual(result["exception"], "one 3 GiB extraction, approved for this run")
        self.assertIn("scratch_over_policy", storage.preflight(
            pathlib.Path("/tmp/run"), estimate(extraction=3 * GIB), free=100 * GIB)["reasons"])

    def test_exception_never_covers_a_floor_breach(self):
        result = storage.preflight(pathlib.Path("/tmp/run"),
                                   estimate(extraction=2 * GIB), free=41 * GIB,
                                   exception="approved")
        self.assertEqual(result["decision"], "defer")
        self.assertIn("insufficient_headroom", result["reasons"])

    def test_retained_over_programme_defers(self):
        result = storage.preflight(pathlib.Path("/tmp/run"),
                                   estimate(retained=3 * GIB, scratch=0), free=100 * GIB)
        self.assertIn("retained_over_programme", result["reasons"])

    def test_zero_cannot_bypass_headroom(self):
        result = storage.preflight(pathlib.Path("/tmp/run"), estimate(), free=39 * GIB)
        self.assertIn("insufficient_headroom", result["reasons"])

    def test_scratch_cannot_hide_checkpoint_writes(self):
        report = storage.preflight(pathlib.Path("/tmp/run"),
                                   estimate(checkpoints=3 * GIB, scratch=1), free=42 * GIB)
        self.assertEqual(report["peakBytes"], 3 * GIB)
        self.assertIn("scratch_over_policy", report["reasons"])
        self.assertIn("insufficient_headroom", report["reasons"])

    def test_negative_and_nonfinite_estimates_refused(self):
        for number in (-1, float("nan"), float("inf")):
            with self.assertRaises(ValueError):
                storage.to_bytes(number)
            with self.assertRaises(ValueError):
                estimate(downloads=number)

    def test_retained_budget_counts_earlier_runs(self):
        result = storage.preflight(pathlib.Path("/tmp/run"), estimate(retained=1),
                                   retained_before=2 * GIB, free=100 * GIB)
        self.assertIn("retained_over_programme", result["reasons"])

    def test_real_free_space_is_positive(self):
        self.assertGreater(storage.free_bytes(), 0)


class LockTests(unittest.TestCase):
    def test_one_heavy_run_at_a_time(self):
        with tempfile.TemporaryDirectory() as root:
            first = storage.HeavyRunLock(pathlib.Path(root), "run-a")
            first.__enter__()
            try:
                with self.assertRaises(storage.RunLocked):
                    storage.HeavyRunLock(pathlib.Path(root), "run-b").__enter__()
            finally:
                first.__exit__()
            with storage.HeavyRunLock(pathlib.Path(root), "run-c"):
                pass

    def test_lock_records_the_holder(self):
        with tempfile.TemporaryDirectory() as root:
            with storage.HeavyRunLock(pathlib.Path(root), "run-a"):
                held = json.loads((pathlib.Path(root) / ".heavy-run.lock").read_text())
                self.assertEqual(held["runId"], "run-a")
                self.assertIn("pid", held)


class ScratchTests(unittest.TestCase):
    def test_scratch_is_removed_on_success_and_failure(self):
        with tempfile.TemporaryDirectory() as root:
            run = pathlib.Path(root)
            with storage.Scratch(run, "one") as scratch:
                (scratch / "large.bin").write_bytes(b"x" * 1024)
                self.assertTrue(scratch.exists())
            self.assertFalse((run / ".scratch-one").exists())
            try:
                with storage.Scratch(run, "two") as scratch:
                    (scratch / "half.bin").write_bytes(b"x")
                    raise RuntimeError("boom")
            except RuntimeError:
                pass
            self.assertFalse((run / ".scratch-two").exists())

    def test_scratch_must_stay_inside_the_run(self):
        with self.assertRaises(ValueError):
            storage.Scratch(pathlib.Path("/tmp/run"), "../escape")


class RecorderTests(unittest.TestCase):
    def setUp(self):
        for name, value in (("free_bytes", 50 * GIB), ("cache_bytes", 0)):
            patch = mock.patch.object(storage, name, return_value=value)
            patch.start()
            self.addCleanup(patch.stop)

    def test_receipt_records_peak_free_and_cache_delta(self):
        with tempfile.TemporaryDirectory() as root:
            run = pathlib.Path(root)
            with storage.Recorder(run, "run-a") as recorder:
                (run / "output.bin").write_bytes(b"x" * 2048)
                recorder.checkpoint("after-write")
            receipt = json.loads((run / "storage-receipt.json").read_text())
            self.assertEqual(receipt["runId"], "run-a")
            self.assertEqual(receipt["outcome"], "completed")
            self.assertGreater(receipt["freeBytesBefore"], 0)
            self.assertGreater(receipt["peakWorkingBytes"], 0)
            self.assertIn("cacheDeltaBytes", receipt)
            self.assertEqual([s["label"] for s in receipt["samples"]][0], "start")

    def test_receipt_is_immutable(self):
        with tempfile.TemporaryDirectory() as root:
            run = pathlib.Path(root)
            with storage.Recorder(run, "run-a"):
                pass
            with self.assertRaises(FileExistsError):
                with storage.Recorder(run, "run-a"):
                    pass

    def test_failure_is_recorded_and_still_raises(self):
        with tempfile.TemporaryDirectory() as root:
            run = pathlib.Path(root)
            with self.assertRaises(RuntimeError):
                with storage.Recorder(run, "run-a"):
                    raise RuntimeError("boom")
            receipt = json.loads((run / "storage-receipt.json").read_text())
            self.assertEqual(receipt["outcome"], "failed")
            self.assertIn("boom", receipt["error"])

    def test_checkpoint_stops_below_the_floor(self):
        with tempfile.TemporaryDirectory() as root:
            run = pathlib.Path(root)
            recorder = storage.Recorder(run, "run-a",
                                        minimum_free_after_peak=storage.free_bytes() + 1)
            with self.assertRaises(storage.InsufficientSpace):
                recorder.__enter__()


class ScanTests(unittest.TestCase):
    def test_clean_private_tree_passes(self):
        with tempfile.TemporaryDirectory() as root:
            path = pathlib.Path(root)
            file = path / "summary.md"
            file.write_text("No personal detail here.\n")
            file.chmod(0o600)
            result = storage.scan(path)
            self.assertTrue(result["ok"], result)

    def test_loose_permissions_and_leaks_are_found_and_redacted(self):
        with tempfile.TemporaryDirectory() as root:
            path = pathlib.Path(root)
            leaked = path / "trace.json"
            leaked.write_text('{"email":"someone@example.com","canary":"CANARY-123"}')
            leaked.chmod(0o644)
            result = storage.scan(path, canary="CANARY-123")
            self.assertFalse(result["ok"])
            kinds = {f["kind"] for f in result["findings"]}
            self.assertIn("permissions", kinds)
            self.assertIn("email", kinds)
            self.assertIn("canary", kinds)
            self.assertNotIn("someone@example.com", json.dumps(result))
            self.assertNotIn("CANARY-123", json.dumps(result))


class VerifyTests(unittest.TestCase):
    def make_zip(self, root):
        path = pathlib.Path(root) / "result.zip"
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("manifest.json", json.dumps({"ok": True}))
            archive.writestr("rows.jsonl", '{"id":"one"}\n')
        return path

    def test_good_artifact_passes(self):
        with tempfile.TemporaryDirectory() as root:
            path = self.make_zip(root)
            result = storage.verify_artifact(path, storage.sha256_file(path), path.stat().st_size)
            self.assertTrue(result["ok"])
            self.assertEqual(result["readers"][0]["members"], 2)

    def test_hash_mismatch_fails(self):
        with tempfile.TemporaryDirectory() as root:
            path = self.make_zip(root)
            result = storage.verify_artifact(path, "0" * 64, path.stat().st_size)
            self.assertFalse(result["ok"])
            self.assertIn("sha256", [c["name"] for c in result["checks"] if not c["ok"]])

    def test_size_mismatch_fails(self):
        with tempfile.TemporaryDirectory() as root:
            path = self.make_zip(root)
            result = storage.verify_artifact(path, storage.sha256_file(path), 1)
            self.assertFalse(result["ok"])

    def test_corrupt_zip_fails(self):
        with tempfile.TemporaryDirectory() as root:
            path = pathlib.Path(root) / "bad.zip"
            path.write_bytes(b"PK\x03\x04" + b"\x00" * 40)
            result = storage.verify_artifact(path)
            self.assertFalse(result["ok"])

    def test_missing_file_fails(self):
        result = storage.verify_artifact(pathlib.Path("/nonexistent/file.zip"))
        self.assertFalse(result["ok"])
        self.assertEqual(result["error"], "missing")

    def test_restore_refuses_before_overwriting(self):
        with tempfile.TemporaryDirectory() as root:
            dest = pathlib.Path(root) / "exists.zip"
            dest.write_bytes(b"x")
            with self.assertRaises(FileExistsError):
                storage.restore_object("key", dest, "0" * 64)


if __name__ == "__main__":
    unittest.main()
