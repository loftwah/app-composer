"""Package the published Broadcast Kit rehearsals from pinned inputs."""
import base64
import hashlib
import json
from math import gcd
from pathlib import Path
import re
import shutil
import sys
import wave

import numpy as np
from scipy import signal
from scipy.io import wavfile

RATE = 48000
MASTER_SHA = "7011fc1c1e4aa807f4332a0ce3de9c8cc48fbe63351c2d16d636f32c5c764b61"
BACK_CUE_SHA = "638e415e29cfec76e19a50905f9f25e42867f10fd59e65b6c53f89a8f3739bbb"
LOCK_TO_FRAME_SHA = "b1d20843f1abfdc27c43f812413df62ebc40191ee8e1db1ec3da043827e8b5c1"
DRY_SHA = "f7c68aead240fc4a44031206f9643e2861d0bcf12dac1e962b35a807f7c6002f"
TALKBACK_SHA = "a73d0476ab24d7054088554c2181322d6730e4109e7be405182efda32ffddc3f"
RUNDOWN_SHA = "c6624fb38c06366576aaefa3ebdd2398ee3ea6c055ca7f0dcc33b18d68a13f48"
SOURCE_REVISION = "b3476b1892462bfa07d690c824b6b002a054cd72"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read(path):
    rate, audio = wavfile.read(path)
    if audio.dtype.kind == "i":
        audio = audio.astype(np.float64) / -np.iinfo(audio.dtype).min
    if audio.ndim == 2:
        audio = audio.mean(axis=1)
    divisor = gcd(rate, RATE)
    return signal.resample_poly(audio, RATE // divisor, rate // divisor)


def match_peak(audio, decibels):
    return audio * ((10 ** (decibels / 20)) / np.max(np.abs(audio)))


def put(track, audio, seconds):
    offset = round(seconds * RATE)
    track[offset:offset + len(audio)] += audio


def write(path, audio):
    samples = np.rint(audio * 8388607).astype("<i4").view(np.uint8)
    with wave.open(str(path), "wb") as wav:
        wav.setparams((1, 3, RATE, 0, "NONE", "not compressed"))
        wav.writeframes(samples.reshape(-1, 4)[:, :3].tobytes())


WOMP_STOCK = (
    'const stock=[preset("broadcast-womp","Womp womp rehearsal",'
    '["Faster at what, exactly?","Leave a beat before the next line."],'
    '{0:"Listen for the two brass hits."},{0:"womp-womp"})];'
)


def build_desk(source, master, destination, stock, pad, storage):
    desk = source.read_text()
    desk, count = re.subn(r'const stock=\[.*?\];\n', lambda _: stock + "\n", desk,
                         count=1, flags=re.S)
    if count != 1 or "\n<script>\n" not in desk:
        raise ValueError("Pinned Build Desk template does not match")
    if "decodeAudioData(bytes.buffer)" not in desk or f'"{master.stem}":"{pad}"' not in desk:
        raise ValueError("Pinned Build Desk must support the bundled cart and file picker")
    desk = desk.replace("--paper:#f3f4f5", "--paper:#ffffff")
    # The delivered rehearsal has its own saved rundown so it cannot replace another show.
    desk = desk.replace("buildDesk.rundowns.v1", f"buildDesk.{storage}.rundowns.v1")
    embedded = json.dumps({pad: base64.b64encode(master.read_bytes()).decode("ascii")})
    desk = desk.replace("\n<script>\n", f'\n<script type="application/json" id="bundled-carts">{embedded}</script>\n<script>\n', 1)
    destination.write_text(desk)


def comparison_bed(marker):
    bed = np.zeros(3 * RATE)
    tick = match_peak(read(marker), -24)[:round(0.15 * RATE)]
    fade = np.linspace(1, 0, round(0.012 * RATE))
    tick[-len(fade):] *= fade
    put(bed, tick, 0.3)
    put(bed, tick, 2.5)
    return bed


def main(source, brass, synth, marker, output, manifest):
    if sha(brass) != MASTER_SHA:
        raise ValueError("Rendered Womp Womp master has a different digest")
    output.mkdir(parents=True, exist_ok=True)
    master = output / "01-womp-womp.wav"
    shutil.copyfile(brass, master)
    bed = comparison_bed(marker)
    for name, cue in (("brass", brass), ("synth", synth), ("dry", None)):
        take = bed.copy()
        if cue is not None:
            put(take, match_peak(read(cue), -12), 0.85)
        write(output / f"compare-{name}.wav", take)
    build_desk(source, master, output / "build-desk-womp.html", WOMP_STOCK, "womp-womp", "broadcastWomp")
    origin = "/creation/broadcast-kit/"
    payload = {
        "id": "broadcast-kit-womp-womp",
        "revision": 1,
        "title": "Womp womp",
        "share": "/share/broadcast-kit#womp-womp",
        "master": f"{origin}{master.name}",
        "sha256": MASTER_SHA,
        "durationSeconds": 0.948396,
        "format": "48 kHz, 24-bit mono WAV",
        "licence": "CC0-1.0 source",
        "sourceRevision": SOURCE_REVISION,
        "sourceManifest": f"https://github.com/loftwah/app-composer/blob/{SOURCE_REVISION}/examples/build-desk/broadcast/sources.json",
        "renderRecipe": "https://github.com/loftwah/app-composer/blob/main/examples/build-desk/package-broadcast-womp.py",
        "buildDesk": f"{origin}build-desk-womp.html",
        "pad": "womp-womp",
        "compare": [
            {"label": "Brass", "path": f"{origin}compare-brass.wav"},
            {"label": "Synth", "path": f"{origin}compare-synth.wav"},
            {"label": "Dry", "path": f"{origin}compare-dry.wav"},
        ],
        "comparisonSettings": {"durationSeconds": 3, "markerSeconds": [0.3, 2.5], "cueSeconds": 0.85, "cuePeakDbfs": -12, "markerPeakDbfs": -24},
    }
    for name in ("Brass", "Synth", "Dry"):
        path = output / f"compare-{name.lower()}.wav"
        next(take for take in payload["compare"] if take["label"] == name)["sha256"] = sha(path)
    manifest.write_text(json.dumps(payload, indent=2) + "\n")


def package_talkback(source, cue, rundown, output, manifest):
    if sha(cue) != TALKBACK_SHA or sha(rundown) != RUNDOWN_SHA:
        raise ValueError("Talkback cart and rundown must match their pinned digests")
    output.mkdir(parents=True, exist_ok=True)
    master = output / "02-radio-squelch.wav"
    shipped_rundown = output / "LoftwahFM-Rundown.json"
    shutil.copyfile(cue, master)
    shutil.copyfile(rundown, shipped_rundown)
    script_object = json.dumps(json.loads(rundown.read_bytes()), ensure_ascii=True)
    stock = "const stock=[" + script_object.replace("<", "\\u003c") + "];"
    build_desk(source, master, output / "build-desk-loftwahfm.html", stock, "radio-squelch", "broadcastLoftwahFM")
    origin = "/creation/broadcast-kit/"
    payload = {
        "id": "broadcast-kit-talkback-out",
        "revision": 1,
        "title": "Talkback Out",
        "share": "/share/broadcast-kit#talkback-out",
        "master": f"{origin}{master.name}",
        "sha256": TALKBACK_SHA,
        "durationSeconds": 0.235833,
        "format": "48 kHz, 24-bit mono WAV",
        "licence": "CC0-1.0 sources",
        "sourceRevision": SOURCE_REVISION,
        "sourceManifest": f"https://github.com/loftwah/app-composer/blob/{SOURCE_REVISION}/examples/build-desk/broadcast/sources.json",
        "renderRecipe": "https://github.com/loftwah/app-composer/blob/main/examples/build-desk/package-broadcast-womp.py",
        "buildDesk": f"{origin}build-desk-loftwahfm.html",
        "rundown": f"{origin}{shipped_rundown.name}",
        "rundownSha256": RUNDOWN_SHA,
        "pad": "radio-squelch",
        "cueAfterLine": "fm-01",
    }
    manifest.write_text(json.dumps(payload, indent=2) + "\n")


def package_back_cue(source, cue, marker, output, manifest):
    if sha(cue) != BACK_CUE_SHA:
        raise ValueError("Back Cue cart must match its pinned digest")
    output.mkdir(parents=True, exist_ok=True)
    master = output / "06-scratch-stop.wav"
    shutil.copyfile(cue, master)
    take = comparison_bed(marker)
    put(take, match_peak(read(cue), -12), 0.85)
    timed = output / "compare-back-cue.wav"
    write(timed, take)
    stock = (
        'const stock=[preset("broadcast-back-cue","Back Cue rehearsal",'
        '["Which run executes bundle install again?","Leave a beat before the answer."],'
        '{0:"Hold after the question."},{0:"scratch-stop"})];'
    )
    build_desk(source, master, output / "build-desk-back-cue.html", stock, "scratch-stop", "broadcastBackCue")
    origin = "/creation/broadcast-kit/"
    payload = {
        "id": "broadcast-kit-back-cue",
        "revision": 1,
        "title": "Back Cue",
        "share": "/share/broadcast-kit#back-cue",
        "master": f"{origin}{master.name}",
        "sha256": BACK_CUE_SHA,
        "durationSeconds": 0.603,
        "format": "48 kHz, 24-bit mono WAV",
        "licence": "CC0-1.0 source",
        "sourceRevision": SOURCE_REVISION,
        "sourceManifest": f"https://github.com/loftwah/app-composer/blob/{SOURCE_REVISION}/examples/build-desk/broadcast/sources.json",
        "renderRecipe": "https://github.com/loftwah/app-composer/blob/main/examples/build-desk/package-broadcast-womp.py",
        "buildDesk": f"{origin}build-desk-back-cue.html",
        "pad": "scratch-stop",
        "cueAfterLine": "broadcast-back-cue-01",
        "compare": [
            {"label": "Scratch stop", "path": f"{origin}{timed.name}", "sha256": sha(timed)},
            {"label": "Dry", "path": f"{origin}compare-dry.wav", "sha256": DRY_SHA},
        ],
        "comparisonSettings": {"durationSeconds": 3, "markerSeconds": [0.3, 2.5], "cueSeconds": 0.85, "cuePeakDbfs": -12, "markerPeakDbfs": -24},
    }
    manifest.write_text(json.dumps(payload, indent=2) + "\n")


def package_lock_to_frame(source, cue, output, manifest):
    if sha(cue) != LOCK_TO_FRAME_SHA:
        raise ValueError("Lock to Frame cart must match its pinned digest")
    output.mkdir(parents=True, exist_ok=True)
    master = output / "03-relay-click.wav"
    shutil.copyfile(cue, master)
    stock = (
        'const stock=[preset("broadcast-lock-to-frame","Lock to Frame rehearsal",'
        '["Run the workflow only when its files change.","Fern ran twice. Moss ran once."],'
        '{},{0:"relay-click"})];'
    )
    build_desk(source, master, output / "build-desk-lock-to-frame.html", stock, "relay-click", "broadcastLockToFrame")
    origin = "/creation/broadcast-kit/"
    payload = {
        "id": "broadcast-kit-lock-to-frame",
        "revision": 1,
        "title": "Lock to Frame",
        "share": "/share/broadcast-kit#lock-to-frame",
        "master": f"{origin}{master.name}",
        "sha256": LOCK_TO_FRAME_SHA,
        "durationSeconds": 0.408917,
        "format": "48 kHz, 24-bit mono WAV",
        "licence": "CC0-1.0 sources",
        "sourceRevision": SOURCE_REVISION,
        "sourceManifest": f"https://github.com/loftwah/app-composer/blob/{SOURCE_REVISION}/examples/build-desk/broadcast/sources.json",
        "masterRecipe": f"https://github.com/loftwah/app-composer/blob/{SOURCE_REVISION}/examples/build-desk/broadcast/render-carts.py",
        "renderRecipe": "https://github.com/loftwah/app-composer/blob/main/examples/build-desk/package-broadcast-womp.py",
        "buildDesk": f"{origin}build-desk-lock-to-frame.html",
        "exercise": "/diagrams/event-trays/recipe.json",
        "pad": "relay-click",
        "cueAfterLine": "broadcast-lock-to-frame-01",
    }
    manifest.write_text(json.dumps(payload, indent=2) + "\n")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[0] == "--talkback":
        package_talkback(*(Path(value) for value in args[1:]))
    elif args[0] == "--back-cue":
        package_back_cue(*(Path(value) for value in args[1:]))
    elif args[0] == "--lock-to-frame":
        package_lock_to_frame(*(Path(value) for value in args[1:]))
    else:
        main(*(Path(value) for value in args))
