"""Re-letter the active Composer campaign and export the naming announcement."""
from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
BRAND = ROOT / "public/brand"
CAMPAIGN = BRAND / "campaign"
FONT = TTFont(BRAND / "space-latin-20261018.woff2")
FONT.flavor = None
FONT_BYTES = BytesIO()
FONT.save(FONT_BYTES)


def face(size, weight=700):
    font = ImageFont.truetype(BytesIO(FONT_BYTES.getvalue()), size)
    font.set_variation_by_axes([weight])
    return font


def letter(source, destination, box, name, size, colour):
    image = Image.open(CAMPAIGN / source).convert("RGB")
    left, top, right, bottom = box
    # Sample above and below the old type so the photoreal panels retain their
    # original background lighting around the lockup.
    above = image.crop((left, top - 1, right, top))
    below = image.crop((left, bottom, right, bottom + 1))
    height = bottom - top
    for row in range(height):
        image.paste(Image.blend(above, below, (row + 1) / (height + 1)), (left, top + row))
    font = face(size)
    _, offset, _, _ = font.getbbox(name)
    ImageDraw.Draw(image).text((left + 4, top + 5 - offset), name, font=font, fill=colour)
    image.save(CAMPAIGN / destination, quality=92, optimize=True)
    return image


letter("composer-make-an-app-20261128.png", "composer-make-an-app-20261202.png",
       (133, 62, 394, 105), "Composer", 35, "#18191b")
letter("share-find-artwork-20261128.png", "share-find-artwork-20261202.png",
       (133, 62, 500, 105), "Composer Share", 35, "#18191b")
letter("ready-og-20261117.jpg", "ready-og-20261202.jpg",
       (165, 40, 461, 86), "Composer", 38, "#fffaf5")
letter("init-og-20261117.jpg", "init-og-20261202.jpg",
       (141, 56, 449, 102), "Composer", 39, "#fffaf5")
letter("first-app-og-20261117.jpg", "first-app-og-20261202.jpg",
       (167, 45, 454, 88), "Composer", 36, "#fffaf5")
press = letter("build-it-keep-it-running-1728-20261128.webp", "build-it-keep-it-running-1728-20261202.webp",
               (221, 83, 629, 145), "Composer", 56, "#fffaf5")
press.resize((864, 455), Image.Resampling.LANCZOS).save(
    CAMPAIGN / "build-it-keep-it-running-864-20261202.webp", quality=89)

# An original type-led announcement with the current mark and campaign line.
card = Image.new("RGB", (1200, 630), "#fc5b05")
draw = ImageDraw.Draw(card)
ink = "#18191b"
mark = Image.open(BRAND / "composer-icon-20261022b-512.png").convert("RGBA")
mark = mark.resize((61, 61), Image.Resampling.LANCZOS)
card.paste(mark, (63, 45), mark)
draw.text((138, 57), "Composer", font=face(37), fill=ink)
draw.text((64, 133), "Drop the App.", font=face(121), fill=ink)
draw.text((65, 280), "It’s cleaner that way.", font=face(91), fill=ink)
draw.line((66, 485, 1134, 485), width=2, fill=ink)
draw.text((66, 525), "Build the world you want.", font=face(35), fill=ink)
draw.text((1134, 529), "composer.loftwah.com", anchor="ra", font=face(28, 600), fill=ink)
card.save(CAMPAIGN / "drop-the-app-20261202.png", optimize=True)
