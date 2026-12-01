from base64 import b64encode
from pathlib import Path
import json

assets = {
    name: f"data:{mime};base64," + b64encode(Path(name).read_bytes()).decode()
    for name, mime in [("ready.png", "image/png"), ("hello.png", "image/png"),
                       ("SpaceGrotesk.ttf", "font/ttf")]
}
Path("embedded-assets.js").write_text("const mediaAssets = " + json.dumps(assets) + ";\n")
