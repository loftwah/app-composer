#!/usr/bin/env python3
"""Build the original Perfect Uptime station ident and square cover."""

from __future__ import annotations

import math
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

RATE = 48_000
DURATION = 12.0
rng = np.random.default_rng(1301)
frames = int(RATE * DURATION)
left = np.zeros(frames, dtype=np.float64)
right = np.zeros(frames, dtype=np.float64)


def add(at: float, length: float, voice, gain: float, pan: float = 0) -> None:
    start = max(0, int(at * RATE))
    end = min(frames, start + int(length * RATE))
    t = np.arange(end - start) / RATE
    value = voice(t) * gain
    left[start:end] += value * math.sqrt((1 - pan) / 2)
    right[start:end] += value * math.sqrt((1 + pan) / 2)


def kick(at: float, gain: float = 0.8) -> None:
    add(at, 0.55, lambda t: np.sin(2 * math.pi * (54 - 25 * np.minimum(1, t / 0.4)) * t) * np.exp(-t * 8), gain)


def snare(at: float, gain: float = 0.35) -> None:
    noise = rng.normal(0, 1, int(0.28 * RATE))
    add(at, 0.28, lambda t: (noise[:len(t)] * 0.8 + np.sin(2 * math.pi * 178 * t) * 0.2) * np.exp(-t * 16), gain)


def hat(at: float, gain: float = 0.1, pan: float = 0.2) -> None:
    noise = rng.normal(0, 1, int(0.08 * RATE))
    add(at, 0.08, lambda t: noise[:len(t)] * np.exp(-t * 62), gain, pan)


def sub(at: float, length: float, note: float, gain: float = 0.22) -> None:
    add(at, length, lambda t: np.sin(2 * math.pi * note * t) * np.exp(-t * 1.6), gain)


def pad(at: float, length: float, notes: list[float], gain: float = 0.035) -> None:
    for index, note in enumerate(notes):
        add(at, length, lambda t, n=note: (
            np.sin(2 * math.pi * n * t) + 0.28 * np.sin(2 * math.pi * n * 2.01 * t) + 0.12 * np.sin(2 * math.pi * n * 3.99 * t)
        ) * np.exp(-t * 0.8), gain, -0.55 + index * 0.36)


def bell(at: float, note: float, gain: float = 0.08) -> None:
    add(at, 1.8, lambda t: (
        np.sin(2 * math.pi * note * t) + 0.45 * np.sin(2 * math.pi * note * 2.76 * t) + 0.18 * np.sin(2 * math.pi * note * 5.4 * t)
    ) * np.exp(-t * 4.2), gain, 0.15)


beat = 60 / 172
bar = beat * 4
# Four bars of minor atmosphere, a half-time pulse, then a short open tail.
chords = [
    [146.83, 174.61, 220.0, 293.66],
    [130.81, 164.81, 196.0, 246.94],
    [110.0, 130.81, 164.81, 220.0],
    [98.0, 123.47, 146.83, 196.0],
]
for index, notes in enumerate(chords):
    pad(index * bar, bar * 1.08, notes, 0.04)
    sub(index * bar, bar * 0.9, notes[0] / 2, 0.2)
for at in [0.0, 2 * beat, 3 * beat, 4 * beat, 5.5 * beat, 6 * beat, 7 * beat]:
    kick(at, 0.55 if at not in (0.0, 4 * beat) else 0.75)
for at in [2 * beat, 6 * beat]:
    snare(at, 0.3)
for at in np.arange(0, 8 * beat, beat / 2):
    hat(float(at), 0.07 if round(at / beat) % 2 else 0.11)
for at, note in [(0.25, 293.66), (1.4, 220.0), (2.65, 246.94), (3.9, 196.0), (5.15, 246.94), (6.4, 293.66), (7.9, 220.0)]:
    bell(at, note, 0.07)
# A soft reverse swell into the final mark, then a clean tail.
add(8 * beat - 0.45, 0.45, lambda t: rng.normal(0, 1, len(t)) * (t / 0.45) ** 3, 0.07)
kick(8 * beat, 0.9)
bell(8 * beat, 440.0, 0.11)
pad(8 * beat, 3.1, [110.0, 130.81, 164.81, 220.0], 0.038)
# Tape dust and a bounded stereo spread.
left += rng.normal(0, 0.0025, frames)
right += rng.normal(0, 0.0025, frames)
fade = np.minimum(1, np.minimum(np.arange(frames) / (RATE * 0.35), (frames - np.arange(frames)) / (RATE * 0.6)))
left *= fade
right *= fade
peak = max(np.max(np.abs(left)), np.max(np.abs(right)))
left = left / peak * 0.88
right = right / peak * 0.88


def wav_bytes(a: np.ndarray, b: np.ndarray) -> bytes:
    import io
    import wave

    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as stream:
        stream.setnchannels(2)
        stream.setsampwidth(2)
        stream.setframerate(RATE)
        frames16 = np.stack([a, b], axis=1)
        stream.writeframes((frames16 * 32767).astype("<i2").tobytes())
    return buffer.getvalue()


def cover(output: Path) -> None:
    width = height = 1200
    y, x = np.mgrid[0:height, 0:width].astype(np.float32)
    radius = np.sqrt(((x / width) - 0.52) ** 2 + ((y / height) - 0.38) ** 2)
    glow = np.clip(1 - radius / 0.62, 0, 1) ** 2
    base = np.zeros((height, width, 3), dtype=np.float32)
    base[:, :, 0] = 8 + 115 * glow
    base[:, :, 1] = 12 + 24 * glow
    base[:, :, 2] = 25 + 18 * glow
    image = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    draw = ImageDraw.Draw(image)
    # A server rack reduced to a quiet horizon; no fake dashboard.
    for index in range(7):
        x0 = 110 + index * 150
        draw.rounded_rectangle((x0, 720, x0 + 112, 910), radius=18, fill=(9, 13, 21, 210), outline=(255, 141, 54, 70), width=2)
        for light in range(4):
            draw.ellipse((x0 + 20, 748 + light * 38, x0 + 30, 758 + light * 38), fill=(255, 153, 63, 110 + light * 20))
    draw.rectangle((0, 0, width, 12), fill=(255, 116, 28, 255))
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 132)
    small = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 34)
    mono = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 26)
    draw.text((78, 110), "PERFECT", font=font, fill=(255, 244, 223, 255))
    draw.text((78, 235), "UPTIME", font=font, fill=(255, 244, 223, 255))
    draw.text((84, 392), "A system that no longer needs a villain.", font=small, fill=(255, 190, 137, 255))
    draw.text((84, 1085), "LOFTWAH FM  /  STATION IDENT  /  12s", font=mono, fill=(255, 218, 180, 220))
    image.filter(ImageFilter.GaussianBlur(0.25)).convert("RGB").save(output, quality=94)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: build-perfect-uptime.py OUTPUT-DIRECTORY")
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    (out / "perfect-uptime-ident-v1.wav").write_bytes(wav_bytes(left, right))
    cover(out / "perfect-uptime-cover-v1.jpg")
    print(out / "perfect-uptime-ident-v1.wav")
