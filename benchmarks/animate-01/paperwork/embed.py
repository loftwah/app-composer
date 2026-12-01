from base64 import b64encode
from pathlib import Path
import json

files = [
    ("sample.png", "image/png"),
    ("edit.png", "image/png"),
    ("finished-1.png", "image/png"),
    ("SpaceGrotesk.ttf", "font/ttf"),
]
assets = {
    name: f"data:{mime};base64," + b64encode(Path(name).read_bytes()).decode()
    for name, mime in files
}
Path("embedded-assets.js").write_text("const assets = " + json.dumps(assets) + ";\n")
