"""Inspect listed, committed raster previews offline. Pass the private release receipt.
Output contains only public image digests, sizes and measured transparency.
Privately review the OCR diagnostic before updating the independent transcription.
"""
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys
from PIL import Image

def run(*args):
    return subprocess.check_output(args, text=True)

public = Path("public").resolve()
tracked = set(run("git", "ls-files", "--", "public").splitlines())
available = json.loads(run("node", "--experimental-strip-types", "--input-type=module", "-e", """
import {nativeShareArtwork} from './src/lib/share-catalogue-asset.ts';
import {publishedMedia} from './src/lib/share-library.ts';
import {publicChoices} from './src/lib/media-selection.ts';
console.log(JSON.stringify(publicChoices(publishedMedia(nativeShareArtwork(),[]))
.filter(m=>m.kind==='image').map(m=>[m.project,m.href,m.file])));
"""))
confirmed = {tuple(row) for row in available}
facts = {}
for row in json.loads(Path(sys.argv[1]).read_text())["rows"]:
    path = row["path"]
    if row["state"] != "listed" or not path.endswith((".jpg",".png",".webp")):
        continue
    if not any(use.get("hidden") is False and (use["project"],use["href"],path) in confirmed for use in row["uses"]):
        continue
    file = Path("public"+path)
    if str(file) not in tracked or file.is_symlink() or file.resolve()!=public / path[1:]:
        raise ValueError("Only committed public images are eligible")
    digest=hashlib.sha256(file.read_bytes())
    if digest.hexdigest()!=row["sha"]:
        continue
    with Image.open(file) as im:
        if getattr(im,"n_frames",1)!=1:
            continue
        alpha=im.convert("RGBA").getchannel("A").getextrema()[0]
        facts[base64.b64encode(digest.digest()).decode()] = [*im.size,alpha]
    if "--ocr" in sys.argv and ("/spin/" in path or "/loftwah-pro-bodyboarding/" in path):
        print(path,run("tesseract",str(file),"stdout","--psm","11"),file=sys.stderr)
print(json.dumps(facts,sort_keys=True,indent=2))
