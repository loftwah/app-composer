import importlib.util
import pathlib
import tempfile
import unittest

source = pathlib.Path(__file__).with_name("synthetic-factory.py")
spec = importlib.util.spec_from_file_location("synthetic_factory", source)
factory = importlib.util.module_from_spec(spec)
spec.loader.exec_module(factory)
release_spec = importlib.util.spec_from_file_location(
    "release_evidence", source.with_name("release-evidence.py"))
release = importlib.util.module_from_spec(release_spec)
release_spec.loader.exec_module(release)


class FactoryTests(unittest.TestCase):
    def test_release_controls_match_their_independent_labels(self):
        with tempfile.TemporaryDirectory() as root:
            factory.controls(pathlib.Path(root), 480)
            rows = factory.read_rows(pathlib.Path(root) / "grounded-controls.jsonl")
        delivered = [row for row in rows if row["domain"] == "delivery"]
        self.assertEqual(len(delivered), 160)
        for row in delivered:
            stage = release.release_stage(row["evidence"])
            self.assertEqual(stage, row["chosen"], row["id"])
            self.assertNotEqual(stage, row["rejected"], row["id"])

    def test_release_readback_and_affected_flow_must_match_the_reviewed_revision(self):
        current, previous = "a" * 40, "b" * 40
        passed = {"reviewedRevision": current, "runtimeChange": True,
                  "liveRevision": current, "affectedFlowRevision": current}
        self.assertEqual(release.release_stage(passed), "PRODUCTION_VERIFIED")
        for field in ("liveRevision", "affectedFlowRevision"):
            self.assertEqual(release.release_stage({**passed, field: previous}), "MERGED_TO_MAIN")
            self.assertEqual(release.release_stage({**passed, field: None}), "MERGED_TO_MAIN")
        self.assertEqual(release.release_stage({**passed, "reviewedRevision": None}), "IN_PROGRESS")
        self.assertEqual(release.release_stage({"reviewedRevision": current, "runtimeChange": False,
                                               "focusedCheckRevision": previous}), "MERGED_TO_MAIN")

    def test_timing_and_cutoff_controls_match_their_frozen_labels(self):
        with tempfile.TemporaryDirectory() as root:
            factory.controls(pathlib.Path(root), 480)
            rows = factory.read_rows(pathlib.Path(root) / "grounded-controls.jsonl")
        counts = {"ci_timing": 0, "historical_replay": 0}
        for row in rows:
            if row["domain"] == "ci_timing":
                phases = release.ci_timing(row["evidence"])
                result = (f"Queue {phases['queueSeconds']} seconds. "
                          f"Execution {phases['executionSeconds']} seconds. Total {phases['totalSeconds']} seconds.")
            elif row["domain"] == "historical_replay":
                result, = release.eligible_history(row["evidence"])["eligibleIds"]
            else:
                continue
            counts[row["domain"]] += 1
            self.assertEqual(result, row["chosen"], row["id"])
            self.assertNotEqual(result, row["rejected"], row["id"])
        self.assertEqual(counts, {"ci_timing": 160, "historical_replay": 160})

    def test_timing_requires_monotonic_order_and_preserves_zero_length_phases(self):
        self.assertEqual(release.ci_timing({"queuedAt": 4, "startedAt": 4, "finishedAt": 4}),
                         {"queueSeconds": 0, "executionSeconds": 0, "totalSeconds": 0})
        for queued, started, finished in [(8, 4, 20), (4, 20, 8), (False, 8, 20)]:
            with self.assertRaises(ValueError):
                release.ci_timing({"queuedAt": queued, "startedAt": started, "finishedAt": finished})

    def test_historical_cutoff_excludes_equal_instants_and_held_out_sources(self):
        candidates = [
            {"id": "earlier", "group": "prior", "source": "published",
             "availableAt": "2026-12-06T23:59:59Z"},
            {"id": "equal", "group": "prior", "source": "published",
             "availableAt": "2026-12-07T11:00:00+11:00"},
            {"id": "same-source", "group": "prior", "source": "held",
             "availableAt": "2026-12-06T23:59:59Z"},
        ]
        facts = {"cutoff": "2026-12-07T00:00:00Z", "heldOutGroups": ["test"], "heldOutSources": ["held"],
                 "candidates": candidates}
        self.assertEqual(release.eligible_history(facts), {"eligibleIds": ["earlier"]})
        with self.assertRaises(ValueError):
            release.eligible_history({**facts, "cutoff": "2026-12-07T00:00:00"})

    def test_attribution_checks_one_changed_field_at_a_time(self):
        qualifier = "in the rehearsal"
        quote = "The recorder started at zero in the rehearsal."
        before = "Archive note · "
        source_record = {
            "id": "fictional-sound-check", "revision": "cut-2",
            "speaker": "Test engineer", "spokenAt": "2026-12-01T00:00:00Z",
            "text": before + quote + " The public release was checked separately.",
            "start": len(before), "end": len(before + quote), "qualifier": qualifier,
        }
        claim = {
            "kind": "exact-quote", "sourceId": source_record["id"],
            **{field: source_record[field] for field in
               ("revision", "speaker", "spokenAt", "start", "end", "qualifier")},
            "quote": quote,
        }
        data = {"claim": claim, "source": source_record,
                "sourceSha256": release.source_digest(source_record)}
        self.assertEqual(release.exact_attribution(data), {"verdict": "supported", "mismatches": []})
        equivalent_date = {**claim, "spokenAt": "2026-12-01T11:00:00+11:00"}
        self.assertEqual(release.exact_attribution({**data, "claim": equivalent_date})["verdict"],
                         "supported")
        changes = (
            ("speaker", "Owner", "speaker"),
            ("spokenAt", "2026-12-02T00:00:00Z", "spokenAt"),
            ("spokenAt", "2026-12-01T00:00:00", "spokenAt"),
            ("revision", "cut-1", "revision"),
            ("qualifier", None, "qualifier"),
            ("end", claim["end"] - 1, "span"),
            ("quote", quote.removesuffix("."), "quote"),
        )
        for field, value, mismatch in changes:
            with self.subTest(field=field, value=value):
                verdict = release.exact_attribution({**data, "claim": {**claim, field: value}})
                self.assertEqual(verdict, {"verdict": "unsupported", "mismatches": [mismatch]})

    def test_attribution_abstains_on_interpretation_or_unavailable_evidence(self):
        quote = "The fictional rehearsal passed on the spare laptop."
        source_record = {
            "id": "fictional-note", "revision": "v2", "text": quote, "start": 0, "end": len(quote),
            "speaker": "Observer", "spokenAt": "2026-12-02T01:00:00Z",
            "qualifier": "on the spare laptop",
        }
        claim = {"kind": "exact-quote", "sourceId": source_record["id"]}
        digest = release.source_digest(source_record)
        data = {"claim": claim, "source": source_record, "sourceSha256": digest}
        unavailable = (
            ({"claim": {**claim, "kind": "paraphrase"}}, "requires-interpretation"),
            ({}, "source-unavailable"),
            ({**data, "claim": {**claim, "sourceId": "different-source"}}, "source-unavailable"),
            ({**data, "source": {**source_record, "speaker": "Someone else"}}, "source-digest-mismatch"),
        )
        for obj, reason in unavailable:
            receipt = obj or {"claim": claim}
            self.assertEqual(release.exact_attribution(receipt), {"verdict": "abstain", "reason": reason})
        for field, value, reason in (
            ("speaker", "", "source-provenance-incomplete"),
            ("start", True, "source-span-unavailable"),
            ("qualifier", "in production", "source-qualifier-unavailable"),
            ("spokenAt", "yesterday", "source-time-unavailable"),
        ):
            source_variant = {**source_record, field: value}
            receipt = {**data, "source": source_variant, "sourceSha256": release.source_digest(source_variant)}
            self.assertEqual(release.exact_attribution(receipt), {"verdict": "abstain", "reason": reason})

    def test_refuses_exact_and_lightly_modified_holdout_examples(self):
        example = "The test had to open the original record and retain the date before the user took the file home."
        index = factory.Overlap()
        index.add(example)
        self.assertTrue(index.near(example))
        self.assertTrue(index.near(example.replace("took", "carried")))
        self.assertFalse(index.near("The check should retry safely and preserve the workspace identity for later requests."))

    def test_personal_claims_and_repetition_do_not_pass(self):
        index = factory.Overlap()
        personal = "I remember when I started making records with my father and we stayed up testing those drums."
        self.assertIn("personal_or_contact_claim", factory.candidate_issues(personal, index))
        repeated = "build " * 24
        self.assertIn("repetition", factory.candidate_issues(repeated, index))
        useful = "Use a scratch folder for the restore. Verify the file hash, then open the output before handing it over."
        self.assertEqual(factory.candidate_issues(useful, index), [])

    def test_version_files_are_immutable_by_default(self):
        with tempfile.TemporaryDirectory() as root:
            path = pathlib.Path(root) / "set.jsonl"
            factory.put_rows(path, [{"id": "one"}])
            with self.assertRaises(FileExistsError):
                factory.put_rows(path, [{"id": "two"}])
            self.assertEqual(factory.read_rows(path), [{"id": "one"}])

    def test_refuses_output_inside_a_repository(self):
        with tempfile.TemporaryDirectory() as root:
            parent = pathlib.Path(root)
            (parent / ".git").mkdir()
            target = parent / "private"
            target.mkdir(mode=0o700)
            with self.assertRaisesRegex(ValueError, "version-controlled"):
                factory.private_directory(target)


if __name__ == "__main__":
    unittest.main()
