"""Pack only the named, source-owned Kubernetes example files."""
import gzip
import hashlib
import io
from pathlib import Path
import tarfile

repo = Path(__file__).resolve().parents[1]
root = repo / "examples/kubernetes"
names = """README.md AGENT.md release.json fixture.json isolation.json images.txt
prepare.sh install.sh journey.mjs expire.sh bucket.mjs verifybucket recover.sh
roll.sh drain.sh fault.sh review.py app/Dockerfile app/package.json app/package-lock.json
app/astro.config.mjs app/src/pages/index.astro app/src/live.config.ts""".split()
files = {}
for name in sorted(names):
    path = root / name
    if path.resolve() != path or not path.is_file():
        raise ValueError(name)
    files[name] = path.read_bytes()
files["SHA256SUMS"] = "".join(
    f"{hashlib.sha256(data).hexdigest()}  {name}\n" for name, data in files.items()
).encode()
out = repo / "public/downloads/field-notes-v1.tgz"
out.parent.mkdir(exist_ok=True)
buf = io.BytesIO()
with tarfile.open(fileobj=buf, mode="w", format=tarfile.USTAR_FORMAT) as tar:
    for name, data in files.items():
        entry = tarfile.TarInfo("field-notes/" + name)
        entry.size = len(data)
        tar.addfile(entry, io.BytesIO(data))
out.write_bytes(gzip.compress(buf.getvalue(), mtime=0))
print(hashlib.sha256(out.read_bytes()).hexdigest(), out.name)
