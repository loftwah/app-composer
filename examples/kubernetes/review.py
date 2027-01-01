"""Read a downloaded handoff without executing the app or parsing credentials."""
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parent
for line in (root / "SHA256SUMS").read_text().splitlines():
    digest, name = line.split("  ", 1)
    path = (root / name).resolve()
    if root not in path.parents or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Unrecognised file {name}")
release = json.loads((root / "release.json").read_text())
if release["schema"] != "composer.handoff/1" or release["providerQualified"] is not False:
    raise ValueError("Unrecognised release or unsupported provider claim")
resources = json.loads((root / "fixture.json").read_text())["items"]
deployments = {r["metadata"]["name"] for r in resources if r["kind"] == "Deployment"}
if deployments != set(release["adapter"]):
    raise ValueError("Missing or unexpected deployment")
for item in resources:
    if item["kind"] == "Service" and item["spec"].get("type", "ClusterIP") != "ClusterIP":
        raise ValueError("External service")
    if item["kind"] not in {"Service", "Deployment", "PersistentVolumeClaim"}:
        raise ValueError("Unexpected resource")
print(json.dumps(release, indent=2))
