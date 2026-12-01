from argparse import ArgumentParser
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

parser = ArgumentParser()
parser.add_argument("checkout", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--proof", type=Path, help="PNG of the live share-preview result")
args = parser.parse_args()

ink = "#101d2b"
paper = "#fff6e5"
cyan = "#78e6ff"
orange = "#ff7446"
font = TTFont(args.checkout / "public/space-latin-20261018.woff2")
font.flavor = None
font_buffer = BytesIO()
font.save(font_buffer)

width, height = 1200, 630
scale = 3
image = Image.new("RGB", (width * scale, height * scale), cyan)
draw = ImageDraw.Draw(image)

def coords(values):
    return tuple(round(value * scale) for value in values)

def box(bounds, radius, fill, outline=None, stroke=1):
    draw.rounded_rectangle(coords(bounds), radius * scale, fill, outline, stroke * scale)

def line(points, fill, stroke):
    draw.line([coords(point) for point in points], fill, stroke * scale)

def oval(bounds, fill, outline=None, stroke=1):
    draw.ellipse(coords(bounds), fill, outline, stroke * scale)

def text(value, xy, size, color, weight=700):
    face = ImageFont.truetype(BytesIO(font_buffer.getvalue()), size * scale)
    if any(axis["name"].startswith(b"Weight") for axis in face.get_variation_axes()):
        face.set_variation_by_axes([weight])
    draw.text(coords(xy), value, font=face, fill=color, anchor="lt")

if args.proof:
    image.paste(ink, (0, 0, width * scale, height * scale))
    text("Link Check", (93, 223), 101, paper)
    text("See what your", (99, 363), 45, cyan, 500)
    text("links share.", (99, 415), 45, cyan, 500)
    proof = Image.open(args.proof).convert("RGB")
    target_w = 446
    proof = proof.resize((target_w * scale, round(target_w * scale / proof.width * proof.height)), Image.Resampling.LANCZOS)
    image.paste(proof, coords((657, 54)))
else:
    # Compose the actual page, lens and bolt motifs from the Link Check mark
    # as a single high-contrast print. The cyan is deliberately uninterrupted.
    text("Link Check", (100, 218), 101, ink)
    text("See what your", (105, 361), 45, ink, 500)
    text("links share.", (105, 413), 45, ink, 500)
    box((662, 114, 961, 478), 28, ink)
    box((679, 131, 944, 461), 16, paper)
    line([(683, 195), (937, 195)], ink, 6)
    for x in (707, 728, 749):
        oval((x, 157, x + 11, 168), ink)
    box((707, 220, 915, 340), 10, orange)
    box((707, 371, 846, 382), 5, ink)
    box((707, 400, 811, 411), 5, ink)

    line([(929, 346), (1062, 481)], ink, 56)
    oval((1034, 452, 1090, 508), ink)
    line([(937, 354), (1062, 481)], paper, 24)
    oval((1050, 469, 1074, 493), paper)
    oval((791, 156, 1016, 381), cyan, ink, 17)
    oval((812, 177, 995, 360), paper, ink, 3)
    draw.polygon([coords(point) for point in (
        (900, 200), (861, 270), (900, 270), (881, 337),
        (949, 251), (907, 251), (924, 200)
    )], fill=orange)
    line([(900, 200), (861, 270), (900, 270), (881, 337), (949, 251),
          (907, 251), (924, 200), (900, 200)], ink, 5)

image.resize((width, height), Image.Resampling.LANCZOS).save(
    args.output, quality=90, subsampling=0, optimize=True,
)

