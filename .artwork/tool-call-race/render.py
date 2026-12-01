"""Render the Tool Call Race cover directions. Uses Pillow and local macOS fonts."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "public/articles/tool-call-race"
FONTS = Path("/System/Library/Fonts")
SIZE = (1200, 630)
INK = "#151621"
ORANGE = "#fc5b05"
PAPER = "#f8f6ed"
BLUE = "#4945ff"
LIME = "#d8ff50"

def face(name, size):
    return ImageFont.truetype(str(FONTS / name), size)

def display(size):
    return face("Supplemental/DIN Condensed Bold.ttf", size)

def mono(size):
    return face("Menlo.ttc", size)

def brand(im, x=54, y=40, colour=PAPER):
    mark = Image.open(ROOT / "public/brand/composer-icon-20261022b-96.png").convert("RGBA").resize((38, 38), Image.Resampling.LANCZOS)
    im.paste(mark, (x, y), mark)
    ImageDraw.Draw(im).text((x + 52, y + 4), "APP COMPOSER", font=mono(22), fill=colour, anchor="lt")

def title(im, x, y, words, size, leading, colour):
    for i, word in enumerate(words):
        ImageDraw.Draw(im).text((x, y + leading * i), word, font=display(size), fill=colour, anchor="lt", stroke_width=0)

def arcade():
    im = Image.new("RGB", SIZE, ORANGE)
    d = ImageDraw.Draw(im)
    # Screen-printed racetrack arcs. Every lane shares the same vanishing point.
    for lane in range(5):
        left, top = 638 + lane * 35, 82 + lane * 35
        d.arc((left, top, 1592 - lane * 35, 1166 - lane * 35), 179, 358, fill=INK, width=19)
        d.rectangle((left, 622, left + 18, 635), fill=INK)
    for row in range(2):
        for col in range(30):
            if (row + col) % 2 == 0:
                d.rectangle((col * 40, 569 + row * 31, col * 40 + 39, 599 + row * 31), fill=INK)
    brand(im, colour=INK)
    title(im, 46, 137, ["TOOL CALL", "RACE"], 200, 177, INK)
    return im

def logbook():
    im = Image.new("RGB", SIZE, INK)
    d = ImageDraw.Draw(im)
    brand(im)
    title(im, 51, 135, ["TOOL", "CALL", "RACE"], 151, 135, PAPER)
    d.rectangle((586, 0, 1200, 630), fill="#222838")
    d.text((628, 72), "DIRECT  /  RECORDED READS", font=mono(20), fill="#a4b6cb", anchor="lt")
    # Offsets from the first recorded direct run, relative to harness launch.
    for i, (time, path) in enumerate([("09.666", "manifest.json"), ("22.839", "qa.md"), ("22.842", "programmer.md"), ("22.843", "architect.md")]):
        y = 159 + i * 101
        d.line((628, y-17, 1145, y-17), fill="#536072", width=2)
        d.text((628, y), time + "s", font=mono(22), fill=ORANGE, anchor="lt")
        d.text((744, y), path, font=mono(32), fill=PAPER, anchor="lt")
    return im

def transit():
    im = Image.new("RGB", SIZE, "#26219a")
    d = ImageDraw.Draw(im)
    brand(im)
    title(im, 51, 117, ["ONE CALL, TWO READS"], 139, 0, PAPER)
    d.line([(0, 399), (419,399), (525,317), (1200,317)], fill=LIME, width=24, joint="curve")
    d.line([(0, 399), (419,399), (549,504), (1200,504)], fill="#ff915d", width=24, joint="curve")
    for x,y in [(263,399), (862,317), (862,504)]:
        d.ellipse((x-19,y-19,x+19,y+19), fill=INK, outline=PAPER, width=7)
    for x,y,s in [(149,446,"manifest.json"), (729,358,"qa.md"), (728,546,"programmer.md")]:
        d.text((x,y),s,fill=PAPER,font=mono(37),anchor="lt")
    return im

ASSETS.mkdir(parents=True, exist_ok=True)
versions = [arcade(), logbook(), transit()]
sheet = Image.new("RGB", (1110,233), INK)
for i, im in enumerate(versions):
    thumb=im.resize((350,184),Image.Resampling.LANCZOS)
    sheet.paste(thumb,(12+368*i,10))
    ImageDraw.Draw(sheet).text((14+368*i,202),["Speedway","Read log","Catalogue map"][i],fill=PAPER,font=mono(17),anchor="lt")
sheet.save(ASSETS / "directions.webp",quality=91)
versions[2].save(ASSETS / "cover.jpg",quality=92,subsampling=0,optimize=True)
