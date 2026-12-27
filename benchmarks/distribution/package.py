"""Build a private Dock Drop HTML5 review ZIP from a pinned local Git checkout.

python3 package.py PATH_TO_CHECKOUT EMPTY_PRIVATE_DIRECTORY
No deployment, credentials, account access or store calls.
"""
from hashlib import sha256
from pathlib import Path
import json
import re
import subprocess
import sys
import zipfile

REVISION = "c09bc7e7d7faa1f69acad820eefce3b8246bb3f2"
LANDING = "https://composer-dock-drop.loftwah.workers.dev/"


def package(root, output):
    output.mkdir(mode=0o700, parents=True, exist_ok=True)
    files = {}

    def read(name):
        raw = subprocess.check_output(["git", "-C", str(root), "show", REVISION + ":public/" + name])
        files[name] = sha256(raw).hexdigest()
        return raw.decode()

    html = read("index.html")
    css = read("game.css")
    engine = read("engine.js")
    art = read("art.js")
    game = read("game.js")
    # This adapter is intentionally tied to the reviewed source revision.
    # Inline module dependencies so that opening the file needs no HTTP server.
    game = 'const preset = null;\n' + game[game.index('const $ ='):]
    game = game.replace("new URL(location.pathname, location.origin)", f'new URL("{LANDING}")')
    script = engine + "\n" + art + "\n" + game
    if "</script" in script.lower() or "</style" in css.lower():
        raise ValueError("Recheck inline boundaries")
    html = re.sub(r'    <meta property="og:title".*?</head>', '<style>' + css + '\n#apps{display:none}\n</style></head>', html, flags=re.S)
    html = html.replace('href="https://composer.loftwah.com/games"', 'style="pointer-events:none"')
    html = html.replace('aria-label="Back to Maestro games"', 'aria-label="Maestro"')
    html = re.sub(r'<p>\s+To install,.*?>View the source</a\s*>', '<p>Open this file locally to play offline. Challenge links open the online game.</p>', html, flags=re.S)
    html = html[:html.index('    <script type="module"')] + '<script type="module">\n' + script + '\n</script></body></html>\n'
    if re.search(r'(?:src|href)="', html):
        raise ValueError("Unexpected external asset")
    content = html.encode()
    target = output / "dock-drop.zip"
    entry = zipfile.ZipInfo("index.html", (1980, 1, 1, 0, 0, 0))
    entry.create_system = 3
    entry.external_attr = 0o100644 << 16
    with zipfile.ZipFile(target, "x") as archive:
        archive.writestr(entry, content)
    report = dict(revision=REVISION, source=files, html=sha256(content).hexdigest(),
                  archive=sha256(target.read_bytes()).hexdigest(), size=target.stat().st_size)
    with (output / "receipt.json").open("x") as f:
        json.dump(report, f, indent=2)
    return report


if __name__ == "__main__":
    print(package(Path(sys.argv[1]), Path(sys.argv[2])))
