"""Embed the exact WAV masters in a portable rehearsal desk."""
import argparse
import base64
import json
from pathlib import Path

PAD_IDS = ("womp-womp", "radio-squelch", "relay-click", "key-taps", "station-ident", "scratch-stop")


def bundle(source, carts, destination):
    sounds = {}
    for number, pad_id in enumerate(PAD_IDS, 1):
        matches = list(carts.glob(f"{number:02d}-*.wav"))
        if len(matches) != 1:
            raise ValueError(f"Expected one WAV for pad {number:02d} in {carts}")
        sounds[pad_id] = base64.b64encode(matches[0].read_bytes()).decode("ascii")
    data = json.dumps(sounds, separators=(",", ":"))
    html = source.read_text()
    marker = '<script id="bundled-carts" type="application/json">'
    if "</head>" not in html or marker in html:
        raise ValueError("Expected an unpackaged desk source")
    destination.write_text(html.replace("</head>", marker + data + "</script></head>", 1))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("carts", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    bundle(args.source, args.carts, args.destination)
