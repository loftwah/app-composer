"""Reconcile one reviewed Ready Example drill against its existing issue, never open a ticket."""
import argparse
import fcntl
import hashlib
import json
from pathlib import Path
import subprocess


REPO = "loftwah/app-composer"
OWNER = "loftwah"
ISSUE = 1126
GOOD = ('fde388c829f7b346f577a65d808d42ebf9b07a9a', 'f53c28af8393b50f5b51839e374bb0626bb3e634c6ae25d53a6fff6644bcc5a9')
OLD = ('7cfb50818d7b851014e3d2bcccb9454fa9d80026', 'a2b523f98f4635af6c4f1996170602e7a0a48b107b7075d46fb38d7f75c4f424')


def render(report):
    if report.get("status") != "detected-and-recovered":
        raise ValueError("Check the final recovery result.")
    baseline, trial, recovery = report["runs"]
    for run, step, ready in [(baseline, "baseline", True), (trial, "trial", False), (recovery, "rollback", True)]:
        if run["step"] != step or run["ready"] is not ready:
            raise ValueError("Expected the controlled failure and checked rollback.")
        if run.get("recognisesWrangler") is not ready or (run["source"],run["sha256"]) != (GOOD if ready else OLD):
            raise ValueError("Expected the two packages pinned in ready-canary.mjs.")
        outcome = {item["id"]: item["state"] for item in run["checks"]}
        expected = dict.fromkeys(["agent", "github", "cloudflare", "https"], "verified")
        if not ready:
            expected["cloudflare"] = "action_required"
        if len(run["checks"]) != 4 or outcome != expected:
            raise ValueError("Unexpected check result.")
    if (baseline["sha256"] != recovery["sha256"] or baseline["source"] != recovery["source"]
            or trial["sha256"] == baseline["sha256"] or report["checksRun"] != 12
            or report["deployments"] != 0 or report["modelCalls"] != 0):
        raise ValueError("Recovery did not reproduce the original archive.")
    # Only fixed prose and validated identifiers can enter the issue.
    key = hashlib.sha256((trial["sha256"] + recovery["sha256"]).encode()).hexdigest()
    return (f"<!-- ready-drill-v1-{key} -->\n"
            "Controlled Cloudflare setup regression recovered · #19\n\n"
            f"The isolated package channel switched from {baseline['source']} to {trial['source']}. "
            "Agent, GitHub and live HTTPS checks still passed. Cloudflare setup failed. "
            f"Restoring archive `{recovery['sha256']}` and rerunning all four requirements passed. "
            "Twelve checks, no deployments or model calls. This is a package drill on the owned reference. "
            "Independent newcomer acceptance remains open.")


def reconcile(body, gh):
    if gh("api", "user", "--jq", ".login").strip() != OWNER:
        raise ValueError("Select the repository owner.")
    # A permanent inode shared by all local checkouts serialises the read/write.
    # A new process always checks the remote marker, even after interrupted delivery.
    lock = Path.home() / ".cache" / "loftwah-ready-example-1126.lock"
    lock.parent.mkdir(mode=0o700, exist_ok=True)
    with lock.open("a") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        issue = json.loads(gh("issue", "view", str(ISSUE), "-R", REPO, "--json", "state,comments"))
        for comment in issue["comments"]:
            if comment["author"]["login"] == OWNER and comment["body"].startswith(body.splitlines()[0]):
                return "Already recorded"
        if issue["state"] != "OPEN":
            raise ValueError("The owning issue is closed.")
        return gh("issue", "comment", str(ISSUE), "-R", REPO, "--body", body).strip()


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("receipt", type=Path)
    cli.add_argument("--post", action="store_true", help="Post the reviewed result to the existing owner issue")
    args = cli.parse_args()
    text = render(json.loads(args.receipt.read_text()))
    print(reconcile(text, lambda *cmd: subprocess.check_output(["gh", *cmd], text=True)) if args.post else text)
