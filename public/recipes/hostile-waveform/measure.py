#!/usr/bin/env python3
"""Replay the Hostile example with Python 3 and FFmpeg.

Save the published recording identified by SOURCE_URL, then run:
python3 measure.py /path/to/hostile.mp3 > hostile-v1.json

The output stores RMS and peak as percentages of full scale in 200 ms windows.
It contains measurements of the recording, with no audio samples.
"""
from array import array
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys

SOURCE_URL = "https://fm.loftwah.com/api/radio/v1/media/symphony-and-loftwahfm/Hostile%20(S%26LFM).mp3"
SOURCE_ETAG = '"9d89682b6ca45de75353cc6e3b46afd0"'
SOURCE_SHA256 = "6d1b585b9c09bdc61995c96d5e272d748ea436b800ea27a878170a695eaa8314"
RATE = 48_000
CHANNELS = 2
WINDOW_MS = 200


def measure(path):
    checksum = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(131_072), b""):
            checksum.update(block)
    if checksum.hexdigest() != SOURCE_SHA256:
        raise SystemExit("The selected file does not match the published Hostile recording.")

    windows = []
    frame_bytes = CHANNELS * 4
    window_bytes = RATE * WINDOW_MS // 1000 * frame_bytes
    command = [
        "ffmpeg", "-nostdin", "-v", "error", "-i", str(path),
        "-map", "0:a:0", "-ac", str(CHANNELS), "-ar", str(RATE), "-f", "f32le", "-",
    ]
    with subprocess.Popen(command, stdout=subprocess.PIPE) as decoder:
        for block in iter(lambda: decoder.stdout.read(window_bytes), b""):
            samples = array("f", block)
            if sys.byteorder != "little":
                samples.byteswap()
            rms = math.sqrt(sum(value ** 2 for value in samples) / len(samples))
            peak = max(map(abs, samples))
            windows.append(tuple(round(min(1, value) * 100) for value in (rms, peak)))
        if decoder.wait() or not windows:
            raise SystemExit("FFmpeg could not decode the recording.")
    return windows


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 measure.py /path/to/hostile.mp3")
    windows = measure(Path(sys.argv[1]))
    metadata = {
        "version": 1,
        "url": SOURCE_URL,
        "etag": SOURCE_ETAG,
        "sha256": SOURCE_SHA256,
        "windowMs": WINDOW_MS,
    }
    print(json.dumps(metadata, indent=2)[:-2] + ',')
    print('  "windows": [')
    print(",\n".join(f"    [{rms}, {peak}]" for rms, peak in windows))
    print("  ]\n}")
