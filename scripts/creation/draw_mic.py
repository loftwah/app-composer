#!/usr/bin/env python3
"""Draw the deterministic microphone still and exact-caption layers."""

from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920
S = 2
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"


def gradient(size: tuple[int, int], stops: list[tuple[float, tuple[int, int, int]]]) -> Image.Image:
    width, height = size
    y = np.linspace(0, 1, height, dtype=np.float32)[:, None]
    out = np.zeros((height, width, 3), dtype=np.float32)
    for index, (position, colour) in enumerate(stops):
        if index == 0:
            continue
        previous, before = stops[index - 1]
        weight = np.clip((y - previous) / max(position - previous, 1e-6), 0, 1)
        for channel in range(3):
            out[:, :, channel] = np.where(
                y >= position,
                colour[channel],
                out[:, :, channel] * (1 - weight) + colour[channel] * weight,
            )
        if index == 1:
            for channel in range(3):
                out[:, :, channel] = np.where(
                    y < position,
                    before[channel] * (1 - y / max(position, 1e-6)) + colour[channel] * (y / max(position, 1e-6)),
                    out[:, :, channel],
                )
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")


def radial_glow(size: tuple[int, int], centre: tuple[float, float], radius: float, colour: tuple[int, int, int], strength: float) -> Image.Image:
    width, height = size
    yy, xx = np.mgrid[0:height, 0:width].astype(np.float32)
    distance = np.sqrt(((xx / width) - centre[0]) ** 2 + ((yy / height) - centre[1]) ** 2)
    alpha = np.clip(1 - distance / radius, 0, 1) ** 2 * strength
    layer = np.zeros((height, width, 4), dtype=np.uint8)
    layer[:, :, :3] = colour
    layer[:, :, 3] = (alpha * 255).astype(np.uint8)
    return Image.fromarray(layer, "RGBA")


def rounded_line(draw: ImageDraw.ImageDraw, points: list[tuple[int, int]], fill, width: int) -> None:
    draw.line(points, fill=fill, width=width, joint="curve")
    for x, y in (points[0], points[-1]):
        draw.ellipse((x - width // 2, y - width // 2, x + width // 2, y + width // 2), fill=fill)


def draw_still(output: Path) -> None:
    width, height = W * S, H * S
    background = gradient((width, height), [
        (0.0, (8, 8, 8)),
        (0.16, (28, 17, 15)),
        (0.42, (38, 19, 16)),
        (0.74, (14, 12, 12)),
        (1.0, (5, 5, 5)),
    ])
    background = Image.alpha_composite(background.convert("RGBA"), radial_glow((width, height), (0.73, 0.19), 0.55, (255, 101, 11), 0.45))
    background = Image.alpha_composite(background, radial_glow((width, height), (0.16, 0.78), 0.45, (255, 142, 35), 0.12))

    # Stick first: the hand and candy sit in front of it.
    stick = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stick)
    x = int(540 * S)
    sd.rounded_rectangle((x - 24 * S, 921 * S, x + 24 * S, 1615 * S), radius=24 * S, fill=(103, 58, 29, 255))
    sd.rounded_rectangle((x - 15 * S, 930 * S, x + 1 * S, 1610 * S), radius=9 * S, fill=(218, 154, 92, 255))
    sd.rounded_rectangle((x + 2 * S, 940 * S, x + 9 * S, 1600 * S), radius=4 * S, fill=(245, 195, 139, 120))
    background = Image.alpha_composite(background, stick.filter(ImageFilter.GaussianBlur(0.4)))

    # Candy shell: amber translucent disc with sugar speckles and a wet highlight.
    candy = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    cd = ImageDraw.Draw(candy)
    cx, cy, radius = int(540 * S), int(660 * S), int(306 * S)
    for step in range(radius, 0, -1):
        ratio = step / radius
        r = int(255 - 70 * ratio)
        g = int(202 - 110 * ratio)
        b = int(101 - 65 * ratio)
        a = int(150 + 55 * (1 - ratio))
        cd.ellipse((cx - step, cy - step, cx + step, cy + step), fill=(r, g, b, a))
    rng = np.random.default_rng(2268)
    for _ in range(460):
        angle = rng.uniform(0, math.tau)
        distance = radius * math.sqrt(rng.uniform(0.02, 0.98))
        px = cx + math.cos(angle) * distance
        py = cy + math.sin(angle) * distance
        size = rng.uniform(0.7, 2.7) * S
        cd.ellipse((px - size, py - size, px + size, py + size), fill=(255, 240, 190, int(rng.uniform(90, 225))))
    # Broad, imperfect studio highlights.
    highlight = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    hd = ImageDraw.Draw(highlight)
    hd.ellipse((cx - 245 * S, cy - 250 * S, cx + 105 * S, cy - 35 * S), fill=(255, 253, 230, 105))
    hd.ellipse((cx + 95 * S, cy - 245 * S, cx + 240 * S, cy - 105 * S), fill=(255, 248, 204, 80))
    hd.arc((cx - 285 * S, cy - 285 * S, cx + 285 * S, cy + 285 * S), 186, 312, fill=(255, 235, 171, 175), width=8 * S)
    highlight = highlight.filter(ImageFilter.GaussianBlur(14 * S))
    candy = Image.alpha_composite(candy, highlight)

    # Broadcast microphone grille. The mesh is deliberately explicit.
    grille = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grille)
    gr = int(236 * S)
    for step in range(gr, 0, -1):
        ratio = step / gr
        shade = int(38 + 160 * (1 - ratio) ** 2)
        gd.ellipse((cx - step, cy - step, cx + step, cy + step), fill=(shade, shade + 5, shade + 8, 255))
    gd.ellipse((cx - gr, cy - gr, cx + gr, cy + gr), outline=(247, 243, 225, 220), width=7 * S)
    gd.ellipse((cx - gr + 11 * S, cy - gr + 11 * S, cx + gr - 11 * S, cy + gr - 11 * S), outline=(11, 17, 21, 235), width=18 * S)
    # Clip a rotated metal mesh into the grille.
    mesh = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    md = ImageDraw.Draw(mesh)
    spacing = 34 * S
    for offset in range(-900 * S, 900 * S, spacing):
        md.line((cx - 900 * S, cy + offset, cx + 900 * S, cy + offset - 900 * S), fill=(228, 238, 242, 120), width=2 * S)
        md.line((cx - 900 * S, cy + offset, cx + 900 * S, cy + offset + 900 * S), fill=(228, 238, 242, 92), width=2 * S)
    for gx in range(-220 * S, 221 * S, 52 * S):
        for gy in range(-220 * S, 221 * S, 52 * S):
            if gx * gx + gy * gy < (gr - 17 * S) ** 2:
                md.ellipse((cx + gx - 3 * S, cy + gy - 3 * S, cx + gx + 3 * S, cy + gy + 3 * S), fill=(255, 255, 255, 110))
    mask = Image.new("L", (width, height), 0)
    ImageDraw.Draw(mask).ellipse((cx - gr + 12 * S, cy - gr + 12 * S, cx + gr - 12 * S, cy + gr - 12 * S), fill=255)
    mesh.putalpha(Image.composite(mesh.getchannel("A"), Image.new("L", (width, height), 0), mask))
    grille = Image.alpha_composite(grille, mesh)
    # Inner concentric ribs and a confident chrome glint.
    gd = ImageDraw.Draw(grille)
    gd.ellipse((cx - 156 * S, cy - 156 * S, cx + 156 * S, cy + 156 * S), outline=(236, 243, 246, 125), width=7 * S)
    gd.arc((cx - 208 * S, cy - 208 * S, cx + 208 * S, cy + 208 * S), 198, 286, fill=(255, 255, 248, 220), width=10 * S)
    glint = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    ImageDraw.Draw(glint).ellipse((cx - 185 * S, cy - 205 * S, cx - 15 * S, cy - 90 * S), fill=(255, 255, 250, 80))
    grille = Image.alpha_composite(grille, glint.filter(ImageFilter.GaussianBlur(18 * S)))
    candy = Image.alpha_composite(candy, grille)

    # Candy collar and stick join.
    collar = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    kd = ImageDraw.Draw(collar)
    kd.rounded_rectangle((470 * S, 900 * S, 610 * S, 1015 * S), radius=44 * S, fill=(174, 76, 14, 245))
    kd.ellipse((477 * S, 903 * S, 603 * S, 970 * S), fill=(237, 143, 40, 245))
    kd.arc((480 * S, 906 * S, 600 * S, 980 * S), 196, 342, fill=(255, 230, 143, 200), width=8 * S)
    candy = Image.alpha_composite(candy, collar)
    background = Image.alpha_composite(background, candy)

    # Hand, held below the face. Slightly awkward grip is intentional.
    hand = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hand)
    hd.ellipse((420 * S, 1470 * S, 690 * S, 1710 * S), fill=(183, 105, 75, 255))
    hd.polygon([(435 * S, 1535 * S), (498 * S, 1450 * S), (554 * S, 1482 * S), (509 * S, 1588 * S)], fill=(224, 148, 109, 255))
    hd.polygon([(525 * S, 1510 * S), (577 * S, 1441 * S), (630 * S, 1476 * S), (583 * S, 1582 * S)], fill=(235, 164, 124, 255))
    hd.polygon([(603 * S, 1525 * S), (650 * S, 1476 * S), (696 * S, 1520 * S), (646 * S, 1596 * S)], fill=(204, 122, 89, 255))
    hd.ellipse((470 * S, 1525 * S, 540 * S, 1695 * S), fill=(243, 177, 137, 255))
    hd.ellipse((530 * S, 1510 * S, 598 * S, 1692 * S), fill=(232, 157, 118, 255))
    hd.ellipse((592 * S, 1528 * S, 650 * S, 1678 * S), fill=(211, 128, 94, 255))
    # Thumb crossing the stick; fingertips and creases.
    hd.ellipse((485 * S, 1472 * S, 612 * S, 1585 * S), fill=(247, 184, 145, 255))
    hd.arc((486 * S, 1510 * S, 640 * S, 1640 * S), 278, 102, fill=(122, 58, 44, 180), width=5 * S)
    hd.arc((524 * S, 1560 * S, 672 * S, 1650 * S), 280, 95, fill=(139, 68, 50, 155), width=4 * S)
    hd.arc((565 * S, 1574 * S, 706 * S, 1670 * S), 280, 95, fill=(116, 54, 43, 160), width=4 * S)
    hand = hand.filter(ImageFilter.GaussianBlur(0.7 * S))
    background = Image.alpha_composite(background, hand)

    # Film grain and a restrained vignette.
    grain = np.random.default_rng(913).normal(0, 7, (height, width, 1))
    pixels = np.asarray(background.convert("RGB")).astype(np.float32) + grain
    vignette = np.clip(1 - 0.45 * (((np.mgrid[0:height, 0:width][1] / width) - 0.5) ** 2 + ((np.mgrid[0:height, 0:width][0] / height) - 0.5) ** 2), 0.62, 1)
    pixels *= vignette[:, :, None]
    final = Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8), "RGB").resize((W, H), Image.Resampling.LANCZOS)
    final.save(output, quality=96)


def draw_caption(output: Path, text: str) -> None:
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    font = ImageFont.truetype(FONT, 68)
    bbox = draw.textbbox((0, 0), text, font=font, stroke_width=9)
    x = (W - (bbox[2] - bbox[0])) / 2 - bbox[0]
    y = 1660
    draw.text((x, y), text, font=font, fill=(255, 244, 223, 255), stroke_width=9, stroke_fill=(18, 18, 18, 220))
    layer.save(output)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: draw_mic.py OUTPUT-DIRECTORY")
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    draw_still(out / "mic-still-local-v1.png")
    draw_caption(out / "forbidden-lollipop-strong-v1.png", "mmmmm forbidden lollipop")
    draw_caption(out / "forbidden-lollipop-weak-v1.png", "mmmmm forbidden lollipop")
