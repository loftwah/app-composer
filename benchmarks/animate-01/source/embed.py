from base64 import b64encode
from pathlib import Path
import json

assets = {
    name: f"data:{mime};base64," + b64encode(Path(name).read_bytes()).decode()
    for name, mime in [("ready.png", "image/png"), ("hello.png", "image/png"),
                       ("SpaceGrotesk.ttf", "font/ttf")]
}
Path("embedded-assets.js").write_text("const mediaAssets = " + json.dumps(assets) + ";\n")

# A self-contained, offline picture proof. The lossless score stays separate.
proof = Path("index.html").read_text()
for script in ("embedded-assets.js", "scenes.js"):
    content = Path(script).read_text().replace("</script", "<\\/script")
    proof = proof.replace(f'<script src="{script}"></script>', f"<script>{content}</script>")
Path("picture.html").write_text(proof)
