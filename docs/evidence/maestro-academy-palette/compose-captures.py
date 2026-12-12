"""Make the owner review images from the captured browser pixels."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

VARIANTS = ("oxblood-red", "ink-blue")
SCREENS = {"maestro": "Maestro Discover", "academy": "Maestro Academy"}


def encode_capture(rows, width, destination):
    with tempfile.TemporaryDirectory() as directory:
        output = Path(directory) / "result.webp"
        command = ["magick"]
        for row in rows:
            command.append("(")
            for source in row:
                command.extend(["(", str(source), "-crop", f"{width}x540+0+0", "+repage", ")"])
            if len(row) > 1:
                command.append("+append")
            command.append(")")
        if len(rows) > 1:
            command.append("-append")
        subprocess.run([*command, "-define", "webp:lossless=true", str(output)], check=True)
        content = output.read_bytes()
        digest = hashlib.sha256(content).hexdigest()
        (destination / f"{digest}.webp").write_bytes(content)
        return digest


def compose(inputs, repo):
    destination = repo / "src/data/decision-art/capture"
    registry = repo / "src/data/maestro-brand-captures.json"
    captures = {
        key: value for key, value in json.loads(registry.read_text()).items()
        if not key.startswith("palette-")
    }
    for variant in VARIANTS:
        captures[f"palette-{variant}"] = {
            "digest": encode_capture([[inputs / f"{variant}-maestro-390-light.png"]], 390, destination),
            "alt": f"Maestro Discover in light mode on a phone with the {variant.replace('-', ' ')} mark, sign-in action and search focus ring.",
        }
    for screen, title in SCREENS.items():
        for theme in ("light", "dark"):
            captures[f"palette-{screen}-phone-{theme}"] = {
                "digest": encode_capture([[inputs / f"{variant}-{screen}-390-{theme}.png" for variant in VARIANTS]], 390, destination),
                "alt": f"{title} in {theme} mode at 390 pixels. Oxblood red on the left and ink blue on the right.",
            }
        desktop_rows = [
            [inputs / f"{variant}-{screen}-1440-{theme}.png" for variant in VARIANTS]
            for theme in ("light", "dark")
        ]
        captures[f"palette-{screen}-desktop"] = {
            "digest": encode_capture(desktop_rows, 1440, destination),
            "alt": f"{title} at 1440 pixels. Light mode above dark mode, with oxblood red on the left and ink blue on the right.",
        }
    registry.write_text(json.dumps(captures, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("captures", type=Path)
    arguments = parser.parse_args()
    compose(arguments.captures, Path(__file__).resolve().parents[3])
