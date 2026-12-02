"""Drop the retired word from the live Spin artwork, preserving the existing type."""
from hashlib import sha256
from pathlib import Path
import json
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / 'public'
BRAND = ROOT / 'spin-brand'
CAMPAIGN = ROOT / 'campaign/spin'
BEFORE = '20261128'
NOW = '20261202'


def move_word(image, start, word, bounds):
    left, top, right, bottom = bounds
    composer = image.crop((word, top, right, bottom))
    background = (0, 0, 0, 0) if image.mode == 'RGBA' else image.getpixel((left, top))
    image.paste(background, (left, top, right, bottom))
    image.paste(composer, (start, top))


for theme in ('dark', 'light'):
    lockup = Image.open(BRAND / f'live/lockup-{theme}.png').convert('RGBA')
    move_word(lockup, 283, 376, (282, 134, 581, 186))
    lockup.crop((0, 0, 542, 194)).save(BRAND / f'live/lockup-{theme}-{NOW}.png', optimize=True)

link_preview = Image.open(BRAND / f'spin-put-it-on-the-wheel-{BEFORE}.jpg').convert('RGB')
move_word(link_preview, 256, 332, (255, 67, 506, 110))
link_preview.save(BRAND / f'spin-put-it-on-the-wheel-{NOW}.jpg', quality=94, optimize=True)

provenance_name = f'let-it-spin-provenance-{NOW}.json'
source_provenance = f'let-it-spin-provenance-{BEFORE}.json'
provenance = json.loads((CAMPAIGN / source_provenance).read_text())
provenance['credit'] = provenance['credit'].replace('App Composer', 'Composer')
provenance['revision'] = {'source': source_provenance, 'change': 'Public Composer attribution'}
word_positions = {
    'wide': (232, 295, (231, 55, 444, 93)),
    'square': (304, 393, (303, 74, 597, 122)),
    'portrait': (304, 393, (303, 74, 597, 122)),
    'story': (304, 393, (303, 249, 597, 299)),
}
for entry in provenance['artwork']:
    variant = entry['variant']
    artifact = Image.open(CAMPAIGN / entry['file']).convert('RGB')
    move_word(artifact, *word_positions[variant])
    filename = entry['file'].replace(BEFORE, NOW)
    artifact.save(CAMPAIGN / filename, quality=94, optimize=True)
    old_thumb = Image.open(CAMPAIGN / f'let-it-spin-{variant}-thumb-{BEFORE}.webp')
    thumbnail = artifact.resize(old_thumb.size, Image.Resampling.LANCZOS)
    thumbnail.save(CAMPAIGN / f'let-it-spin-{variant}-thumb-{NOW}.webp', quality=86)
    entry['file'] = filename
    entry['sha256'] = sha256((CAMPAIGN / filename).read_bytes()).hexdigest()
(CAMPAIGN / provenance_name).write_text(json.dumps(provenance, ensure_ascii=False, indent=2) + '\n')

with ZipFile(CAMPAIGN / f'spin-let-it-spin-kit-{BEFORE}.zip') as previous:
    with ZipFile(CAMPAIGN / f'spin-let-it-spin-kit-{NOW}.zip', 'w') as package:
        for filename in [*(entry['file'] for entry in provenance['artwork']), provenance_name]:
            package.writestr(ZipInfo(filename), (CAMPAIGN / filename).read_bytes(), ZIP_DEFLATED)
        package.writestr(ZipInfo('spin-app-qr.png'), previous.read('spin-app-qr.png'), ZIP_DEFLATED)
        post_text = previous.read('post-text.txt').replace(b'App Composer', b'Composer')
        package.writestr(ZipInfo('post-text.txt'), post_text, ZIP_DEFLATED)
