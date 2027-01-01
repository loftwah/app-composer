"""Bake the CC0 Dusty 12 drum bank into the native build in Spin role order."""
from pathlib import Path
from zipfile import ZipFile
from hashlib import sha256
from io import BytesIO
import struct
import sys
import numpy as np
import soundfile as sf

archive, destination = map(Path, sys.argv[1:])
if sha256(archive.read_bytes()).hexdigest() != "87bb5e5a8d8396f95dbec20c10c4ad534bd1f139a58ff213b81fa46552bd2aee":
    raise ValueError("Expected the verified PhaseForge Free CC0 Collection")
with ZipFile(archive) as z, destination.open("ab") as out:
    paths = {Path(path).name: path for path in z.namelist()}
    for row in Path(__file__).with_name("credits.tsv").read_text().splitlines():
        name, credit, digest, tune, target = row.split("\t")
        folder = paths[name].rsplit("/", 1)[0]
        source = z.read(folder + "/SOURCES.txt").decode().split(name + "\n", 1)
        url = credit.split("](", 1)[1].removesuffix(")")
        if len(source) != 2 or url not in source[1].splitlines()[0] or "(CC0-1.0)" not in source[1].splitlines()[0]:
            raise ValueError("Check the source and licence for " + name)
        data = z.read(paths[name])
        if sha256(data).hexdigest() != digest:
            raise ValueError(name)
        pcm, rate = sf.read(BytesIO(data), always_2d=True)
        a = pcm.mean(axis=1)
        active = a[np.abs(a) > abs(a).max() * 0.01]
        a *= min(0.95 / abs(a).max(), 10 ** (int(target) / 20) / np.std(active))
        a = np.repeat(np.round(a[::2] * 4096) / 4096, 2)
        b = np.interp(np.arange(0, len(a), rate / 48000 * 2 ** (int(tune) / 12)), np.arange(len(a)), a)
        out.write(struct.pack("<I", len(b)))
        out.write(b.astype("<f4").tobytes())
        print(name, digest, len(b))
