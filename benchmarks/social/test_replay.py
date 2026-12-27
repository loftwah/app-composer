import unittest
from replay import run


class Replay(unittest.TestCase):
    def setUp(self):
        self.plan = dict(id="demo", mode="pilot", primary="replies", unit="post", lift=1, pairs=2, hours=72)
        self.rows = [dict(id=f"{b}-{a}", block=str(b), arm=a, status="observed", hours=72,
                          receipt=f"fixture-{b}-{a}", campaign="trial", audience="developers", revision="abc",
                          impressions=100, replies=3 if a == "test" else 2)
                     for b in (1, 2) for a in ("reference", "test")]

    def report(self):
        return run([self.plan], {"demo": self.rows})["demo"]

    def test_review(self):
        report = self.report()
        self.assertEqual(report["status"], "review for repeat")
        self.assertEqual(report["test"]["replies"]["per_1000"], 30)
        self.assertIsNone(report["test"]["conversions"]["median"])
        self.plan["mode"] = "historical"
        self.assertEqual(self.report()["status"], "descriptive")

    def test_unmeasured(self):
        for key, value in (("receipt", ""), ("hours", 24), ("status", "draft"), ("replies", None)):
            with self.subTest(key=key):
                self.setUp()
                self.rows[-1][key] = value
                result = self.report()
                self.assertEqual(result["status"], "insufficient")
                self.assertEqual(result["pairs"], 1)
                self.assertEqual(result["excluded"]["unpaired"], 1)

    def test_pair_boundaries(self):
        for key, value in (("campaign", "other"), ("receipt", "fixture-1-reference"), ("audience", "other")):
            with self.subTest(key=key):
                self.setUp()
                self.rows[1][key] = value
                with self.assertRaises(ValueError):
                    self.report()

    def test_conflicts(self):
        self.rows.append(self.rows[0])
        with self.assertRaises(ValueError):
            self.report()
        self.rows = []
        self.assertIsNone(self.report()["median_difference"])

    def test_negative(self):
        for row in self.rows:
            row["impressions"] = 0
            if row["arm"] == "test":
                row["replies"] = 0
        self.assertEqual(self.report()["status"], "stop")
        self.assertIsNone(self.report()["test"]["replies"]["per_1000"])


if __name__ == "__main__":
    unittest.main()
