from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from reopen_routing import checked, controls, sha256_file


class ReopenTest(unittest.TestCase):
    def test_positions_balanced_for_every_question(self):
        rows = list(controls())
        self.assertEqual(len(rows), 24)
        for a, b in zip(rows[::2], rows[1::2]):
            self.assertEqual((a[0], b[0]), ("A", "B"))
            self.assertEqual(a[1][0]["content"].split("?")[0], b[1][0]["content"].split("?")[0])
            self.assertNotEqual(a[1], b[1])

    def test_source_substitution_and_tampering_refused(self):
        with TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            file = root / "sample"
            file.write_text("fixture")
            spec = {"sha256": sha256_file(file)}
            record = {"artifacts": {"sample": spec, "link": spec}}
            self.assertEqual(checked(root, record, "sample"), file)
            (root / "link").symlink_to(file)
            with self.assertRaises(ValueError):
                checked(root, record, "link")
            file.write_text("changed")
            with self.assertRaises(ValueError):
                checked(root, record, "sample")


if __name__ == "__main__":
    unittest.main()
