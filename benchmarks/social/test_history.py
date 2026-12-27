import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from history import analyse, render, save


def sample():
    posts = []
    for name, counts in (("large", [1000]*6), ("small", [5, 10, 15, 20, 25, 150])):
        for day, count in enumerate(counts, 1):
            key = f"{name}-{day}"
            posts.append(dict(platform="example", creator=name, id=key, metric="plays",
                              content=key, source="manual export", views=count, paid="unknown",
                              url="https://example.org/" + key,
                              published=f"2026-01-0{day}T00:00:00Z", captured="2026-01-20T00:00:00Z"))
    return dict(project="demo", revision="1", question="Which clip stands out?", coverage="All clips",
                start="2026-01-01T00:00:00Z", end="2026-01-08T00:00:00Z", selection="history",
                rights="Reference only", inspection="Metadata only", posts=posts)


class History(unittest.TestCase):
    def test_small_creator_outlier(self):
        report = analyse(sample())
        large, small = report["records"][5::6]
        self.assertEqual(large["lift"], 1)
        self.assertEqual(small["median"], 15)
        self.assertEqual(small["baseline"], [6, 7, 8, 9, 10])
        self.assertEqual(small["lift"], 10)
        self.assertIn("10.00×", render(report))

    def test_incompatible_or_missing(self):
        for changes in [dict(metric="impressions"), dict(platform="other"), dict(paid="paid"),
                        dict(views=None), dict(captured=None), dict(captured="2026-01-07T00:00:00Z"),
                        dict(content="small-1"), dict(revoked=True)]:
            with self.subTest(changes=changes):
                data = sample()
                data["posts"][-1].update(changes)
                self.assertFalse(any("lift" in r for r in analyse(data)["records"]
                                     if r["current"]["creator"] == "small"))

    def test_zero_and_selected(self):
        data = sample()
        for r in data["posts"][:5]:
            r["views"] = 0
        self.assertEqual(analyse(data)["records"][5]["reason"], "zero median")
        data["selection"] = "viral"
        self.assertTrue(all("lift" not in r for r in analyse(data)["records"]))

    def test_refresh_and_correction(self):
        data = sample()
        with TemporaryDirectory() as folder:
            before = save(data, Path(folder))
            self.assertEqual(before, save(data, Path(folder)))
            last = data["posts"][-1]
            data["posts"] += [last, dict(last, captured="2026-01-21T00:00:00Z", views=180)]
            after = save(data, Path(folder))
            self.assertNotEqual(before, after)
            for path, expected in [(before, 10), (after, 12)]:
                records = json.loads((path / "report.json").read_text())["records"]
                self.assertEqual(len(records), 12)
                self.assertEqual(records[-1]["lift"], expected)
            self.assertEqual(len(records[-1]["observations"]), 2)
            data["posts"].append(dict(last, views=9))
            with self.assertRaises(ValueError):
                analyse(data)

    def test_untrusted_sources(self):
        data = sample()
        data["coverage"] = '<img src=x>'
        self.assertNotIn("<img", render(analyse(data)))
        for changes in [dict(url="javascript:alert(1)"), dict(views=True),
                        dict(captured="2026-01-20"), dict(views=-1)]:
            with self.assertRaises(ValueError):
                analyse(dict(data, posts=[dict(data["posts"][0], **changes)]))
