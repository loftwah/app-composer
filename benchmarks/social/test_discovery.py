import unittest
from discovery import compare


class Discovery(unittest.TestCase):
    def test_missing_audience_is_not_zero(self):
        sample = [
            dict(key="x", scores=[3, 2, 3, 2, 2]),
            dict(key="y", scores=[2, 2, 2, 1, 1], audience=0),
            dict(key="z", scores=[0]*5, audience=800),
        ]
        result = compare(sample, 1)
        self.assertEqual(result["overall"], ["x", "y", "z"])
        self.assertEqual(result["matched"], ["y", "z"])
        self.assertEqual(result["countOverlap"], dict(common=0, k=1))
        self.assertEqual(compare(sample)["countOverlap"], dict(common=2, k=2))

    def test_ties_and_independent_vote(self):
        sample = [dict(key="b", scores=[1]*5, novelty=1), dict(key="a", scores=[1]*5)]
        result = compare(sample, 1)
        self.assertEqual(result, compare(sample[::-1], 1))
        self.assertEqual(result["scores"]["b"], 5.5)
        self.assertEqual(result["voteOverlap"], dict(common=0, k=1))
        self.assertEqual(result["countOverlap"], dict(common=0, k=0))

    def test_reject_duplicates_and_invalid_values(self):
        row = dict(key="one", scores=[1]*5)
        for sample in ([row, row], [dict(row, scores=[3]*5)], [dict(row, novelty=True)],
                       [dict(row, audience=-1)], [dict(row, scores=[])]):
            with self.assertRaises(ValueError):
                compare(sample)
