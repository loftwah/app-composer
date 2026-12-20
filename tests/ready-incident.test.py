import json
import runpy
import unittest
from pathlib import Path

mod = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/ready-incident.py"))


def drill():
    def sample(step, ok):
        return dict(step=step, ready=ok, recognisesWrangler=ok,
                    source=mod["GOOD" if ok else "OLD"][0], sha256=mod["GOOD" if ok else "OLD"][1],
                    checks=[dict(id=name, state="verified" if name!="cloudflare" or ok else "action_required")
                            for name in ["agent","github","cloudflare","https"]])
    return dict(status="detected-and-recovered",runs=[sample("baseline", True), sample("trial", False), sample("rollback", True)],
                checksRun=12, deployments=0, modelCalls=0, details="private canary")


class Routing(unittest.TestCase):
    def test_authenticated_replay(self):
        text = mod["render"](drill())
        self.assertNotIn("private canary", text)
        posted = []
        def gh(*args):
            if args[0]=="api":
                return "loftwah"
            if args[1]=="view":
                return json.dumps(dict(state="OPEN",comments=posted))
            self.assertEqual(args[:5], ("issue","comment","1126","-R","loftwah/app-composer"))
            posted.append(dict(author=dict(login="loftwah"),body=args[-1]))
            return "recorded"
        for _ in range(3):
            mod["reconcile"](text, gh)
        self.assertEqual(len(posted),1)
        with self.assertRaises(ValueError):
            mod["reconcile"](text, lambda *args:"another-account")

    def test_unverified_recovery(self):
        for change in [dict(sha256="d"*64),dict(source="text"),dict(checks=[]),dict(recognisesWrangler=False),dict(ready=False)]:
            receipt=drill()
            receipt["runs"][2].update(change)
            with self.assertRaises(ValueError):
                mod["render"](receipt)


if __name__=="__main__":
    unittest.main()
