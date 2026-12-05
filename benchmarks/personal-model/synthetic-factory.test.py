import importlib.util
import pathlib
import tempfile
import unittest

source = pathlib.Path(__file__).with_name("synthetic-factory.py")
spec = importlib.util.spec_from_file_location("synthetic_factory", source)
factory = importlib.util.module_from_spec(spec)
spec.loader.exec_module(factory)


class FactoryTests(unittest.TestCase):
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
