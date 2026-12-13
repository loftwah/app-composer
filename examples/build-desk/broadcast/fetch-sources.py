"""Fetch and verify the six pinned assets for the broadcast audition."""
from hashlib import sha256
import json
from pathlib import Path
import sys
from urllib.request import Request, urlopen

manifest = Path(__file__).with_name("sources.json")
output = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("sources")
output.mkdir(parents=True, exist_ok=True)
records = json.loads(manifest.read_text())["sources"]
for record in records:
    name = record["local"]
    if Path(name).name != name:
        raise ValueError("Source names must be plain filenames")
    path = output / name
    if path.exists() and sha256(path.read_bytes()).hexdigest() == record["sha256"]:
        print("Verified", name)
        continue
    request = Request(record["raw_url"], headers={"User-Agent": "Build-Desk-Source-Replay"})
    with urlopen(request, timeout=25) as response:
        data = response.read(record["bytes"] + 1)
    if len(data) != record["bytes"] or sha256(data).hexdigest() != record["sha256"]:
        raise ValueError(f"Source hash mismatch: {name}")
    scratch = path.with_suffix(path.suffix + ".part")
    scratch.write_bytes(data)
    scratch.replace(path)
    print("Fetched", name)
(output / "sources.json").write_bytes(manifest.read_bytes())
