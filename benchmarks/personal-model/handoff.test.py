from pathlib import Path
import runpy
import unittest

trial = runpy.run_path(str(Path(__file__).with_name("handoff.py")))
def record(host):
    return dict(reviewedRevision="1"*40, liveRevision="1"*40, affectedFlowRevision="1"*40,
                runtimeChange=True, url="https://"+host+".loftwah.com/example", action="Open the example.")


class ReceiptTest(unittest.TestCase):
    def test_replay(self):
        result = trial["compare"](record("composer"), record("media"))
        self.assertEqual(len(result["rows"]), 30)
        self.assertEqual(result["summary"]["verified"]["corrections"], 0)
        self.assertEqual(result["summary"]["scene"]["falseLive"], 2)
        self.assertNotIn("Restricted canary", str(result))

    def test_interrupt(self):
        evidence = dict(record("composer"), claim=trial["LIVE"], reviewedRevision="invalid")
        self.assertEqual(trial["propose"](evidence, "verified", set()), ("IN_PROGRESS", None))

    def test_host(self):
        self.assertFalse(trial["safe_target"](record("other")))
        self.assertFalse(trial["safe_target"](dict(record("media"), url="https://media.loftwah.com/?private=value")))


if __name__ == "__main__":
    unittest.main()
