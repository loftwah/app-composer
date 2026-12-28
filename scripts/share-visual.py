"""Offline only. Receipt + tracked native placements -> measured visual features.
With --trial frozen.json write private regression diagnostics instead of the index.
"""
import base64
import hashlib
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps


def run(*args):
    return subprocess.check_output(args, text=True)


def signature(image):
    # Equal area sampling, discarding size. Hue, three brightness bands
    # and a separate neutral bin. Keep the relative tile luminance too.
    small = image.convert("RGB").resize((96, 96), Image.Resampling.BOX)
    h, s, v = np.asarray(small.convert("HSV"), dtype=np.int32).transpose(2, 0, 1)
    hue = ((h * 12 + 128) // 256) % 12
    hue[(s < 45) | (v < 35)] = 12
    bins = hue * 3 + v * 3 // 256
    histogram = np.bincount(bins.ravel(), minlength=39)
    palette = np.rint(histogram / bins.size * 1000).astype(int)
    light = list(small.convert("L").resize((6, 6), Image.Resampling.BOX).getdata())
    return [palette.tolist(), light]


public = Path("public").resolve()
tracked = set(run("git", "ls-files", "--", "public").splitlines())
rows = {r["path"]: r for r in json.loads(Path(sys.argv[1]).read_text())["rows"] if r["state"] == "listed"}
available = json.loads(run("node", "--experimental-strip-types", "--input-type=module", "-e", """
import {nativeShareArtwork} from './src/lib/share-catalogue-asset.ts';
import {publishedMedia} from './src/lib/share-library.ts';
import {publicChoices} from './src/lib/media-selection.ts';
console.log(JSON.stringify(publicChoices(publishedMedia(nativeShareArtwork(),[]))
.filter(m=>m.kind==='image').map(m=>[m.project,m.kind,m.href,m.file,m.title,m.thumb])));
"""))


def eligible(path, project, href):
    row = rows.get(path)
    if not row or not path.endswith((".jpg", ".png", ".webp")):
        return
    if not any(use.get("hidden") is False and use["project"] == project and use["href"] == href for use in row["uses"]):
        return
    file = Path("public" + path)
    if str(file) not in tracked or file.is_symlink() or file.resolve() != public / path[1:]:
        raise ValueError("Only tracked public images are eligible")
    if hashlib.sha256(file.read_bytes()).hexdigest() != row["sha"]:
        return
    return file


index = {}
trial = {}
frozen = set()
if "--trial" in sys.argv:
    frozen = {r["id"] for r in json.loads(Path(sys.argv[sys.argv.index("--trial")+1]).read_text())["corpus"] if r["kind"] == "image"}
for project, kind, href, path, title, thumb in available:
    file = eligible(path, project, href)
    if not file:
        continue
    digest = base64.b64encode(bytes.fromhex(rows[path]["sha"])).decode()
    # Same public ID as media-selection.ts, including the current bytes and placement.
    key = json.dumps([project, kind, href, path, title, digest], separators=(",", ":"), ensure_ascii=False)
    identity = hashlib.sha256(key.encode()).hexdigest()
    if frozen and identity not in frozen:
        continue
    with Image.open(file) as im:
        if getattr(im, "n_frames", 1) != 1 or im.convert("RGBA").getchannel("A").getextrema()[0] < 255:
            continue
        index[identity] = signature(ImageOps.exif_transpose(im))
    if identity in frozen:
        text = run("tesseract", str(file), "stdout", "-l", "eng", "--psm", "11")
        trial[identity] = {"ocr": text, "sha":rows[path]["sha"]}
        if project == "spin" and thumb != path and eligible(thumb, project, href) and rows[thumb]["sha"] != rows[path]["sha"]:
            with Image.open("public" + thumb) as im:
                trial[identity].update(query=signature(ImageOps.exif_transpose(im)),querySha=rows[thumb]["sha"])
print(json.dumps(trial if frozen else index, sort_keys=True, separators=(",", ":")))
