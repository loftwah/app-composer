"""Build a private review folder from short clips. Requires ffmpeg and ffprobe."""
import argparse
import array
import hashlib
import html
import json
import math
import os
import re
import subprocess
import sys
import wave
from pathlib import Path

RATE = 44100
MAX_DURATION = 15


def discover(directory):
    for root, _, names in os.walk(directory):
        for name in sorted(names):
            source = Path(root, name)
            if not source.is_symlink() and source.suffix.lower() in {
                '.wav', '.mp3', '.flac', '.aif', '.aiff', '.ogg', '.m4a'
            } and source.stat().st_size <= 24 * 1024**2:
                yield source


def db(amp):
    return round(20 * math.log10(max(1e-6, amp)), 2)


def analyse(source, destination, records, fingerprints, sources):
    metadata = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-protocol_whitelist', 'file', '-of', 'json',
        '-select_streams', 'a:0', '-show_entries',
        'stream=codec_name,sample_rate,channels:format=duration', str(source)
    ], timeout=10))
    if not 0 < float(metadata['format'].get('duration', 0)) <= MAX_DURATION:
        return
    with source.open('rb') as stream:
        hasher = hashlib.sha256()
        for block in iter(lambda: stream.read(65536), b''):
            hasher.update(block)
        digest = hasher.hexdigest()
    raw = subprocess.check_output([
        'ffmpeg', '-nostdin', '-v', 'error', '-threads', '1', '-protocol_whitelist',
        'file', '-i', str(source), '-t', str(MAX_DURATION), '-vn', '-ac', '1',
        '-ar', str(RATE), '-f', 'f32le', '-'
    ], timeout=20)
    samples = array.array('f', raw)
    if sys.byteorder != 'little':
        samples.byteswap()
    peak = max(map(abs, samples), default=0)
    if not .0001 < peak < 100 or not all(map(math.isfinite, samples)):
        return
    first = next(i for i, v in enumerate(samples) if abs(v) > peak * .04)
    last = next(i for i in range(len(samples)-1, -1, -1) if abs(samples[i]) > peak * .001)
    start = max(first - 44, 0)
    end = min(len(samples), last + 221)
    trimmed = samples[start:end]
    rms = math.sqrt(sum(s*s for s in trimmed) / len(trimmed))
    clips = sum(abs(x) >= .9999 for x in samples)
    # Positive similarity is a review lead only. Do not delete or auto-merge.
    anchor = samples[first:first + 8192:8]
    norm = math.sqrt(sum(s*s for s in anchor))
    fingerprint = [v / norm for v in anchor]
    near = []
    for other, previous in fingerprints.items():
        cosine = abs(sum(a*b for a, b in zip(previous, fingerprint)))
        if other != digest and cosine > .94:
            near.append([other, round(cosine, 4)])
    duplicate = digest in fingerprints
    fingerprints[digest] = fingerprint
    category = re.search(r'snare|kick|hi.?hat|hat|clap|perc|tom|bass|ride|crash', source.name, re.I)
    records.append(dict(
        name=source.name, source=sources.get(source.name, str(source)), sha256=digest,
        category=category[0].lower() if category else 'other', metadata=metadata,
        trimFrames=[start, end], peakDbfs=db(peak), rmsDbfs=db(rms), clipCandidates=clips,
        duplicate=duplicate, possibleMatches=near, licence='Unknown', redistribution='Held'
    ))
    if duplicate:
        return
    gain = min(.69/peak, .12/rms, 8)
    pcm = array.array('h', (
        round(x * gain * min(1, i/44, (len(trimmed)-1-i)/220) * 32767)
        for i, x in enumerate(trimmed)
    ))
    with wave.open(str(destination / (digest + '.wav')), 'wb') as out:
        out.setparams((1, 2, RATE, 0, 'NONE', 'NONE'))
        out.writeframes(pcm.tobytes())
    subprocess.run([
        'ffmpeg', '-v', 'error', '-nostdin', '-i', str(destination / (digest + '.wav')),
        '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', '128k', '-threads', '1',
        str(destination / (digest + '.mp3'))
    ], check=True, timeout=20)


def review(records):
    yield """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width">
    <title>SP-16 private audition</title>
    <style>body{max-width:58rem;margin:2rem auto;padding:0 1rem;background:#161b20;color:#f2f4f6;font:16px/1.5 system-ui}
    h1,a{color:#ffb065}article{border-top:1px solid #59636c;padding:1rem 0;overflow-wrap:anywhere}
    audio{vertical-align:middle;max-width:100%;margin:.6rem 1rem .6rem 0}
    input{padding:.8rem;font:inherit}small{color:#b2c8cf}</style>
    <h1>SP-16 &nbsp; Private audition</h1>
    <p>These clips came from sessions. Check who recorded each sound and what the licence permits before sharing.
    Drag a WAV into a pad to try it locally.</p>
    <input type=search placeholder="Find a clip or session" aria-label="Find a clip or session">
    <script>
    document.addEventListener('play',e=>{for(const a of document.querySelectorAll('audio'))if(a!==e.target)a.pause()},true)
    document.addEventListener('input',e=>{for(const a of document.querySelectorAll('article'))a.hidden=!a.textContent.toLowerCase().includes(e.target.value.toLowerCase())})
    </script>"""
    for r in records:
        digest = r['sha256']
        flag = 'Duplicate' if r['duplicate'] else 'Check similar clips' if r['possibleMatches'] else ''
        yield f"""<article><b>{html.escape(r['name'])}</b> &nbsp; {flag}
        <br><small>{html.escape(r['source'])}</small>
        <br><audio controls preload="none" src="{digest}.mp3"></audio>
        <a href="{digest}.wav" download="{digest}.wav">WAV</a>
        <br>Source peak {r['peakDbfs']} dBFS · RMS {r['rmsDbfs']} dBFS · {r['clipCandidates']} samples near full scale</article>"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('review', type=Path)
    parser.add_argument('--sources', type=Path, help='JSON map of filenames to source paths')
    parser.add_argument('--limit', type=int, default=40, choices=range(1, 201), metavar='1-200')
    args = parser.parse_args()
    if not args.directory.is_dir() or args.review.resolve().is_relative_to(args.directory.resolve()):
        parser.error('Choose an existing source directory and a separate new review folder.')
    sources = json.loads(args.sources.read_text()) if args.sources else {}
    args.review.mkdir(mode=0o700)
    records, fingerprints = [], {}
    for i, source in enumerate(discover(args.directory.resolve())):
        if i >= args.limit:
            break
        try:
            analyse(source, args.review, records, fingerprints, sources)
        except (subprocess.SubprocessError, ValueError, KeyError) as error:
            print('Skipped', source.name, str(error), file=sys.stderr)
    (args.review / 'manifest.json').write_text(json.dumps(records, indent=2))
    (args.review / 'index.html').write_text('\n'.join(review(records)))
    print(len(records), 'analysed,', len(fingerprints), 'distinct files')


if __name__ == '__main__':
    main()
