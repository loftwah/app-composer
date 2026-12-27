"""Fictional tests. No private DB or model required."""
import sqlite3
import unittest
import numpy as np
import scene_retrieval as study


class SceneTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.executescript("""
        CREATE TABLE scenes(id TEXT PRIMARY KEY);
        CREATE TABLE scene_excerpt(scene_id,excerpt_id);
        CREATE VIRTUAL TABLE scene_fts USING fts5(scene_id UNINDEXED, title);
        CREATE VIRTUAL TABLE excerpt_fts USING fts5(excerpt_id UNINDEXED, text);
        INSERT INTO scenes VALUES ('a'),('b'),('x');
        INSERT INTO scene_fts VALUES ('a','night train'),('b','day train'),('x','private train');
        INSERT INTO scene_excerpt VALUES ('a','01'),('a','02'),('b','03'),('x','04');
        INSERT INTO excerpt_fts VALUES ('01','train'),('02','train'),('03','train'),('04','train');
        """)
        self.docs = {"a": dict(summary="night train", last="2020-02-02", sources=["01","02"]),
                     "b": dict(summary="day train", last="2021-02-02", sources=["03"])}
        self.case = dict(id="item", kind="multi", use="discovery", cutoff="2020-12-31",
                         query="train", gold={"a": ["01","02"]})

    def rank(self, arm, encoder=lambda x: np.array([[1., 0.]])):
        return study.rank(self.db, self.case, "train", arm, self.docs, np.eye(2), encoder)

    def test_era_access_duplicate(self):
        for arm in study.ARMS:
            self.assertEqual(self.rank(arm), ["a"])

    def test_no_source_for_wrong_use(self):
        for use in ("public", "verified", "unknown"):
            self.case["use"] = use
            for arm in study.ARMS:
                self.assertEqual(self.rank(arm, lambda _: self.fail()), [])

    def test_reject_partial_source_group(self):
        self.case["gold"]["a"] = ["02"]
        with self.assertRaises(ValueError):
            study.labels(self.db, self.case, self.docs)

    def test_independent_complete_recall(self):
        self.case["gold"]["b"] = ["03"]
        row = study.measure(self.case, ["a"], self.docs, 5)
        self.assertEqual(row["recall"], .5)
        self.assertFalse(row["complete"])
        self.assertIsNone(row["wrongSpeaker"])
        self.assertEqual(study.measure(self.case, ["b"], self.docs, 1)["wrongEra"], 1)

    def test_abstention(self):
        self.case["gold"] = {}
        self.assertEqual(self.rank("reranked", lambda _: np.zeros((1,2))), [])
        result = study.aggregate([study.measure(self.case, [], self.docs, 2)])
        self.assertEqual(result["correctAbstentions"], 1)
        self.assertIsNone(result["recall"])

    def test_no_ranking_on_corrupt_score(self):
        with self.assertRaises(ValueError):
            self.rank("hybrid", lambda _: np.full((1,2), float("nan")))


    def test_dated_conflict_and_blocked_use(self):
        for d in self.docs.values():
            d["first"] = d["last"]
        relation = {"a": "b"}
        rows = study.packet(self.case, ["a", "b"], self.docs, relation)
        self.assertEqual(len(rows), 1)
        self.assertIsNone(rows[0]["superseded"])
        self.case["cutoff"] = "2022-01-01"
        rows = study.packet(self.case, ["a", "b"], self.docs, relation)
        self.assertEqual(rows[0]["superseded"], {"by": "b", "from": "2021-02-02"})
        self.case["use"] = "verified"
        self.assertEqual(study.packet(self.case, ["a"], self.docs), [])

    def test_graph_excludes_restricted_and_future_scenes(self):
        self.db.execute("CREATE TABLE scene_groups(scene_ids)")
        self.db.execute("""INSERT INTO scene_groups VALUES ('["a","x","b"]')""")
        self.assertEqual(study.related(self.db, self.docs, self.case, ["a"]), ["a"])

    def test_ambiguous_and_wrong_speaker(self):
        from scene_controls import resolve
        self.assertEqual(resolve(["W"], "quiet retreat", None), [])
        self.assertEqual(resolve(["W"], "quiet retreat", "Barack Obama"), [])
        self.assertEqual(resolve(["W"], "quiet retreat", "George Washington"), ["W"])


if __name__ == "__main__":
    unittest.main()
