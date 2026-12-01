"""Make a silent launch cut from the actual fictional workbench recording."""
from io import BytesIO
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[2]
assets = root / "public/campaign/tinnitus-lab-20261201"
recording, destination = map(lambda value: Path(value).resolve(), sys.argv[1:3])
font_file = TTFont(root / "public/brand/space-latin-20261018.woff2")
font_file.flavor = None
font_bytes = BytesIO()
font_file.save(font_bytes)

def font(size, weight):
    face = ImageFont.truetype(BytesIO(font_bytes.getvalue()), size)
    face.set_variation_by_axes([weight])
    return face

def call(*args):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *map(str, args)], check=True)

steps = [
    ("Choose a\nfictional example.", "Three scenarios.\nDifferent questions."),
    ("Open a hearing\nreport.", "Read both ears,\nfrequencies and units."),
    ("Make a short\nappointment note.", "Leave a field out.\nDownload the example."),
    ("See the evidence.", "Read why each feature\nwas built or deferred."),
]

with TemporaryDirectory(prefix="tinnitus-cut-") as folder:
    scratch = Path(folder)
    for index, (title, body) in enumerate(steps):
        card = Image.new("RGBA", (1920, 1080))
        draw = ImageDraw.Draw(card)
        draw.rectangle((1440, 45, 1872, 1030), fill="#18382e", outline="#739081")
        draw.line((1470, 720, 1840, 720), fill="#739081", width=2)
        draw.text((1470, 110), "Tinnitus Lab", font=font(30, 650), fill="#c3ddaf")
        draw.multiline_text((1470, 247), title, font=font(41, 650), spacing=12, fill="#f8f4e5")
        draw.multiline_text((1470, 423), body, font=font(29, 500), spacing=10, fill="#f8f4e5")
        draw.text((1470, 768), "Fictional workbench", font=font(25, 620), fill="#ffad80")
        draw.text((1470, 950), "composer.loftwah.com", font=font(23, 560), fill="#c3ddaf")
        card.save(scratch / f"overlay-{index}.png")

    args = ["-i", recording]
    for index in range(len(steps)):
        args += ["-i", scratch / f"overlay-{index}.png"]
    cover = assets / "youtube-20261201.jpg"
    args += ["-loop", "1", "-framerate", "24", "-i", cover]
    starts = [0, 2.55, 6.45, 9.4]
    ranges = list(zip(starts, starts[1:] + [14.05]))
    filters = ["[0:v]trim=start=1.1:end=14.45,setpts=PTS-STARTPTS,scale=1368:912,setsar=1,fps=24,pad=1920:1080:48:84:0x112c25[base]"]
    for index, (start, end) in enumerate(ranges):
        prior = "base" if index == 0 else f"panel{index - 1}"
        filters.append(f"[{prior}][{index + 1}:v]overlay=enable='gte(t,{start})*lt(t,{end})'[panel{index}]")
    filters.extend([
        "[5:v]scale=1920:1080,setsar=1,format=yuv420p,split=2[open][end]",
        "[open]trim=duration=3.25,setpts=PTS-STARTPTS[intro]",
        "[end]trim=duration=5.4,setpts=PTS-STARTPTS[outro]",
        "[panel3]format=yuv420p[demo]",
        "[intro][demo][outro]concat=n=3:v=1:a=0[cut]",
    ])
    call(*args, "-filter_complex", ";".join(filters), "-map", "[cut]", "-an", "-c:v", "libx264",
         "-preset", "veryfast", "-crf", "19", "-movflags", "+faststart", destination)
