"""Index reviewed, uncompressed section ZIPs without duplicating large media.

Run from the repo root with the archive directory as argument. The directory
contains one ZIP per group and matching JSON metadata (R2 key, bytes, items
with name, bytes, offset, duration and dimensions). The original two-film ZIP
keeps its existing R2 key. This offline step never uploads files.
"""
import base64
import hashlib
import json
from pathlib import Path
import struct
import sys
import zipfile

directory = Path(sys.argv[1])
parts = []
footer = bytearray()
offset = count = 0
digest = hashlib.sha256()
for group in ["Loftwah-Shorts", "Midnight", "Music-videos", "Reactions", "After-Dark", "Beats", "Games", "Vertical", "Radio"]:
    path = directory / (group + ".zip")
    info = json.loads(path.with_suffix(".json").read_text()) if parts else dict(
        key="share/loftwah-shorts-v1/Loftwah-Shorts.zip", bytes=path.stat().st_size, items=[])
    with zipfile.ZipFile(path) as pack, path.open("rb") as f:
        if pack.testzip() or info["bytes"] != path.stat().st_size:
            raise ValueError(path)
        if parts and sorted(pack.namelist()) != sorted(group + "/" + i["name"] for i in info["items"]):
            raise ValueError("Unexpected archive members")
        info["body"] = pack.start_dir
        digest.update(f.read(pack.start_dir))
        for item in pack.infolist():
            header = bytearray(f.read(46))
            if header[:4] != b"PK\x01\x02" or item.compress_type != zipfile.ZIP_STORED:
                raise ValueError("Expected a stored ZIP32 member")
            struct.pack_into("<I", header, 42, item.header_offset + offset)
            footer.extend(header)
            footer.extend(f.read(sum(struct.unpack_from("<HHH", header, 28))))
            count += 1
        for item in info["items"]:
            f.seek(item["offset"])
            if f.read(item["bytes"]) != pack.read(group + "/" + item["name"]):
                raise ValueError(item["name"])
        offset += pack.start_dir
    parts.append({"group": group, **info})
footer.extend(struct.pack("<4s4H2IH", b"PK\x05\x06", 0, 0, count, count, len(footer), offset, 0))
digest.update(footer)
manifest = dict(parts=parts, footer=base64.b64encode(footer).decode(), count=count,
                bytes=offset + len(footer), sha256=digest.hexdigest())
Path("src/data/loftwah-tv.json").write_text(json.dumps(manifest, indent=2)+"\n")
