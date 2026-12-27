import unittest
from choice_replay import evaluate


class Replay(unittest.TestCase):
    def setUp(self):
        self.rows = [dict(id=i, discipline="sample", kind="fixture", episode=i, impact=1, owner=label)
                     for i, label in enumerate(("A", "B", "N", "E", None))]
        self.votes = [dict(model=m, case=i, reversed=rev, raw=choice)
                      for m in ["one", "two"]
                      for rev, values in [(False, "AANEU"), (True, "BANEU")]
                      for i, choice in enumerate(values)]

    def test_blinded_order_and_unknown(self):
        report = evaluate(self.rows, self.votes)
        self.assertEqual(report["overall"]["consensus"]["coverage"], .75)
        self.assertEqual(report["overall"]["consensus"]["accuracy"], 1)
        self.assertEqual(report["deferred"], 2)
        self.assertEqual(report["order_changes"]["one"], 1)

    def test_missing_or_duplicate_is_not_a_vote(self):
        for votes in [self.votes[:-1], self.votes + self.votes[:1]]:
            with self.assertRaises(ValueError):
                evaluate(self.rows, votes)

    def test_disagreement_and_no_score(self):
        for row in self.votes:
            if row["model"] == "one":
                row["raw"] = "invalid"
        report = evaluate(self.rows, self.votes)
        self.assertIsNone(report["overall"]["consensus"]["accuracy"])
        self.assertEqual(report["disagreements"], 5)


if __name__ == "__main__":
    unittest.main()
