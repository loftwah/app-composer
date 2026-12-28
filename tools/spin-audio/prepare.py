#!/usr/bin/env python3
"""Prepare Spin's generated drum samples and live-kit metadata.

Reads:
  tools/spin-audio/sources.json  — licence, creator and URL registry
  tools/spin-audio/library.json  — kit/pad recipes
  tools/spin-audio/legacy-src/   — retained Clipabay source MP3s
Writes:
  public/spin-brand/sounds/<id>.mp3
  src/lib/spin-live-kits.json
  tools/spin-audio/generated.json (manifest for pruning stale generated files)
  tools/spin-audio/source-hashes.json (resolved source hashes)

Requires Python 3.9+, numpy and FFmpeg on PATH. The PhaseForge CC0 archive is
read from SPIN_PHASEFORGE_ZIP, ~/Music/LoftwahFM/Spin One-Shots/
PhaseForge_Free_CC0_Collection.zip, or tools/spin-audio/.cache/. GitHub CC0
sources are cached under tools/spin-audio/.cache/ after first download.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
TOOLS = ROOT / 'tools' / 'spin-audio'
CACHE = TOOLS / '.cache'
PUBLIC = ROOT / 'public' / 'spin-brand' / 'sounds'
RATE = 44100
DEFAULT_ZIP = Path.home() / 'Music' / 'LoftwahFM' / 'Spin One-Shots' / 'PhaseForge_Free_CC0_Collection.zip'
ZIP_PATH = Path(os.environ.get('SPIN_PHASEFORGE_ZIP', DEFAULT_ZIP))

sources = json.loads((TOOLS / 'sources.json').read_text())
library = json.loads((TOOLS / 'library.json').read_text())
legacy_meta = json.loads((ROOT / 'src' / 'lib' / 'spin-samples.json').read_text())
legacy = {p['id']: p for bank in ('Boom Bap', 'Trap') for p in legacy_meta[bank]}
pf = {r['id']: r for r in sources['phaseforge']['recordings']}
repos = sources['repositories']
REPO_PREFIX = {'vd': 'virtuosity', 'body': 'body'}
DEFAULTS = library['defaults']
TARGETS = DEFAULTS['targetsDb']

mem: dict[str, np.ndarray] = {}
source_hashes: dict[str, dict] = {}


def die(message: str) -> None:
    raise SystemExit('prepare.py: ' + message)


def run(cmd: list[str], **kwargs):
    return subprocess.run(cmd, check=True, **kwargs)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def ensure_phaseforge() -> None:
    folder = CACHE / 'phaseforge'
    marker = folder / '.ready'
    if marker.exists():
        for rec in sources['phaseforge']['recordings']:
            path = folder / rec['file']
            if path.exists():
                data = path.read_bytes()
                if sha256_bytes(data) != rec['sha256']:
                    die(f'Cached PhaseForge WAV hash mismatch for {rec["file"]}')
                source_hashes[rec['id']] = {'sha256': rec['sha256'], 'bytes': len(data)}
        return
    if not ZIP_PATH.exists():
        die(f'Missing PhaseForge archive {ZIP_PATH}. Set SPIN_PHASEFORGE_ZIP or place the CC0 zip there.')
    archive_hash = sha256_file(ZIP_PATH)
    expected = sources['phaseforge']['archiveSha256']
    if archive_hash != expected:
        die(f'PhaseForge archive SHA-256 mismatch: {archive_hash} != {expected}')
    folder.mkdir(parents=True, exist_ok=True)
    wanted = {r['file']: r for r in sources['phaseforge']['recordings']}
    with zipfile.ZipFile(ZIP_PATH) as z:
        members = {Path(n).name: n for n in z.namelist() if n.lower().endswith('.wav')}
        for filename, rec in wanted.items():
            if filename not in members:
                die(f'PhaseForge archive is missing {filename}')
            data = z.read(members[filename])
            actual = sha256_bytes(data)
            if actual != rec['sha256']:
                die(f'PhaseForge WAV hash mismatch for {filename}: {actual} != {rec["sha256"]}')
            (folder / filename).write_bytes(data)
            source_hashes[rec['id']] = {'sha256': actual, 'bytes': len(data)}
    marker.write_text('ok\n')


def remote_path(ref: str) -> tuple[Path, str]:
    kind = ref.split(':', 1)[0]
    repo_id = REPO_PREFIX[kind]
    repo = repos[repo_id]
    rel = ref.split(':', 1)[1]
    dest = CACHE / kind / rel
    url = repo['rawBase'] + rel
    return dest, url


def fetch_ref(ref: str) -> None:
    if ref.startswith('pf-'):
        return
    if ref.startswith('legacy:'):
        ident = ref.split(':', 1)[1]
        path = TOOLS / 'legacy-src' / (ident + '.mp3')
        if not path.exists():
            die(f'Missing legacy source {path}')
        source_hashes[ref] = {'sha256': sha256_file(path), 'bytes': path.stat().st_size}
        return
    if not ref.startswith(('vd:', 'body:')):
        die(f'Unknown source reference {ref}')
    dest, url = remote_path(ref)
    if not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        import urllib.request
        req = urllib.request.Request(url, headers={'User-Agent': 'spin-audio-prep/1.0'})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
        except Exception as exc:  # noqa: BLE001 - report the failed source url
            die(f'Could not download {url}: {exc}')
        dest.write_bytes(data)
    source_hashes[ref] = {'sha256': sha256_file(dest), 'bytes': dest.stat().st_size}


def collect_refs(spec) -> set[str]:
    out: set[str] = set()
    if isinstance(spec, str):
        out.add(spec)
    elif isinstance(spec, dict):
        if 'stack' in spec:
            for c in spec['stack']:
                out |= collect_refs(c['source'])
        elif 'source' in spec:
            out.add(spec['source'])
        for k in ('layers', 'rr'):
            for item in spec.get(k, []):
                out |= collect_refs(item)
    return out


def source_path(ref: str) -> Path:
    if ref.startswith('pf-'):
        return CACHE / 'phaseforge' / pf[ref]['file']
    if ref.startswith('legacy:'):
        return TOOLS / 'legacy-src' / (ref.split(':', 1)[1] + '.mp3')
    dest, _ = remote_path(ref)
    return dest


def decode(ref: str) -> np.ndarray:
    if ref in mem:
        return mem[ref]
    path = source_path(ref)
    if not path.exists():
        die(f'Source not cached: {ref} ({path})')
    r = run(
        ['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-'],
        stdout=subprocess.PIPE,
    )
    arr = np.frombuffer(r.stdout, dtype=np.float32).astype(np.float64).copy()
    mem[ref] = arr
    return arr


def source_meta(ref: str) -> dict:
    if ref.startswith('pf-'):
        rec = pf[ref]
        return {
            'name': rec['file'],
            'by': rec['by'],
            'license': 'CC0',
            'url': rec['url'],
            'source': ref,
        }
    if ref.startswith('legacy:'):
        ident = ref.split(':', 1)[1]
        rec = legacy[ident]
        return {
            'name': rec['name'],
            'by': rec['by'],
            'license': rec['license'],
            'url': rec['url'],
            'source': ref,
        }
    kind, rel = ref.split(':', 1)
    repo_id = REPO_PREFIX[kind]
    repo = repos[repo_id]
    return {
        'name': Path(rel).name,
        'by': repo['by'],
        'license': repo['license'],
        'url': f"{repo['url']}/blob/{repo['commit']}/Samples/{rel}",
        'source': ref,
    }


def combined_meta(spec: dict, audio_sources: list[str]) -> dict:
    if len(audio_sources) == 1:
        meta = source_meta(audio_sources[0])
    else:
        metas = [source_meta(r) for r in audio_sources]
        creators: list[str] = []
        for m in metas:
            shortest = m['by'].split(' / ')[0] if m['by'] else ''
            if shortest and shortest not in creators:
                creators.append(shortest)
        suffix = ' / PhaseForge' if all('PhaseForge' in m['by'] for m in metas) else ''
        meta = {
            'name': ' + '.join(m['name'] for m in metas),
            'by': ' + '.join(creators) + suffix,
            'license': metas[0]['license'] if len({m['license'] for m in metas}) == 1 else ' / '.join(dict.fromkeys(m['license'] for m in metas)),
            'url': metas[0]['url'],
            'source': audio_sources,
            'credits': metas,
        }
    for key in ('name', 'by', 'license', 'url', 'source'):
        if key in spec:
            meta[key] = spec[key]
    return meta


def trim_and_cap(audio: np.ndarray, max_ms: float, trim_floor: float, preroll_ms: float,
                 trim: bool = True) -> tuple[np.ndarray, bool]:
    x = np.asarray(audio, dtype=np.float64)
    if not len(x):
        die('Empty audio')
    if trim:
        peak = float(np.max(np.abs(x)))
        if peak <= 1e-9:
            die('Silent source audio')
        onset = int(np.argmax(np.abs(x) > peak * trim_floor))
        start = max(0, onset - int(round(preroll_ms * RATE / 1000)))
        last = int(len(x) - 1 - np.argmax(np.abs(x[::-1]) > peak * 0.0007))
        x = x[start:last + 1]
    truncated = False
    cap = int(round(max_ms * RATE / 1000))
    if len(x) > cap:
        x = x[:cap].copy()
        truncated = True
    return x, truncated


def apply_fades(x: np.ndarray, fade_in_ms: float, fade_out_ms: float, truncated: bool) -> np.ndarray:
    y = x.copy()
    n = len(y)
    fi = min(n // 2, max(0, int(round(fade_in_ms * RATE / 1000))))
    if fi > 0:
        y[:fi] *= np.linspace(0.0, 1.0, fi, endpoint=False)
    fo_ms = max(fade_out_ms, 30.0 if truncated else fade_out_ms)
    fo = min(n // 2, max(0, int(round(fo_ms * RATE / 1000))))
    if fo > 0:
        # cosine tail reads smoother than a linear cut at the end of a cymbal.
        curve = 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, fo, endpoint=True)))
        y[-fo:] *= curve
    return y


def pitch_shift(x: np.ndarray, semitones: float) -> np.ndarray:
    if not semitones:
        return x
    ratio = 2.0 ** (semitones / 12.0)
    n = max(1, int(round(len(x) / ratio)))
    old = np.arange(len(x))
    new = np.arange(n) * ratio
    return np.interp(new, old, x)


def active_rms(x: np.ndarray) -> float:
    block = int(round(0.050 * RATE))
    if len(x) < block:
        return float(np.sqrt(np.mean(x * x)))
    sq = x * x
    # Non-overlapping 50 ms RMS blocks, matching the loft-mp-16 level method.
    count = len(x) // block
    blocks = np.sqrt(sq[:count * block].reshape(count, block).mean(axis=1))
    strongest = float(blocks.max())
    active = blocks[blocks >= strongest * 0.1]
    return float(np.sqrt(np.mean(active ** 2)))


def build_audio(spec: dict, defaults: dict, category: str) -> tuple[np.ndarray, dict]:
    max_ms = spec.get('maxMs', defaults['maxMs'])
    trim_floor = spec.get('trimFloor', defaults['trimFloor'])
    preroll_ms = spec.get('prerollMs', defaults['prerollMs'])
    fade_in = spec.get('fadeInMs', defaults['fadeInMs'])
    fade_out = spec.get('fadeOutMs', defaults['fadeOutMs'])
    used_sources: list[str] = []
    if 'stack' in spec:
        timeline = None
        for comp in spec['stack']:
            ref = comp['source']
            used_sources.append(ref)
            a = decode(ref)
            a, _ = trim_and_cap(a, comp.get('maxMs', max_ms), trim_floor, preroll_ms, comp.get('trim', True))
            if comp.get('pitch'):
                a = pitch_shift(a, comp['pitch'])
            offset = int(round(comp.get('offsetMs', 0) * RATE / 1000))
            g = 10.0 ** (comp.get('gainDb', 0.0) / 20.0)
            end = offset + len(a)
            if timeline is None:
                timeline = np.zeros(end, dtype=np.float64)
            elif end > len(timeline):
                timeline = np.pad(timeline, (0, end - len(timeline)))
            timeline[offset:end] += a * g
        x = timeline if timeline is not None else np.zeros(1, dtype=np.float64)
        cap = int(round(max_ms * RATE / 1000))
        truncated = len(x) > cap
        if truncated:
            x = x[:cap].copy()
    else:
        ref = spec['source']
        used_sources.append(ref)
        x = decode(ref)
        x, truncated = trim_and_cap(x, max_ms, trim_floor, preroll_ms, spec.get('trim', True))
        if spec.get('pitch'):
            x = pitch_shift(x, spec['pitch'])
        if len(x) > int(round(max_ms * RATE / 1000)):
            x = x[:int(round(max_ms * RATE / 1000))]
            truncated = True
    x = x - float(np.mean(x))  # remove DC without touching the sub band
    x = apply_fades(x, fade_in, fade_out, truncated)
    target = spec.get('targetDb', TARGETS[category])
    target_lin = 10.0 ** (target / 20.0)
    level = active_rms(x)
    if level > 1e-9:
        x = x * (target_lin / level)
    peak_limit = spec.get('peakLimit', defaults['peakLimit'])
    peak = float(np.max(np.abs(x)))
    if peak > peak_limit:
        x = x * (peak_limit / peak)
    meta = combined_meta(spec, used_sources)
    return x.astype(np.float32), meta


def encode_mp3(x: np.ndarray, out_path: Path, bitrate: str) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    raw = x.astype('<f4').tobytes()
    run(
        ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', 'pipe:0',
         '-codec:a', 'libmp3lame', '-b:a', bitrate, '-map_metadata', '-1', str(out_path)],
        input=raw,
    )


def decode_mp3(path: Path) -> np.ndarray:
    r = run(
        ['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-'],
        stdout=subprocess.PIPE,
    )
    return np.frombuffer(r.stdout, dtype=np.float32).astype(np.float64).copy()


def peaks_hex(audio: np.ndarray) -> str:
    n = len(audio)
    if not n:
        return '0' * 24
    a = np.abs(audio)
    peak = float(a.max())
    if peak <= 1e-12:
        return '0' * 24
    out = []
    for i in range(24):
        lo = int(round(i * n / 24))
        hi = max(lo + 1, int(round((i + 1) * n / 24)))
        v = float(a[lo:min(hi, n)].max()) / peak
        out.append(format(min(15, max(0, int(round(v * 15)))), 'x'))
    return ''.join(out)


def generated_descriptor(pad_id: str, audio: np.ndarray, meta: dict, spec: dict, category: str) -> dict:
    desc = {
        'id': pad_id,
        'name': meta['name'],
        'by': meta['by'],
        'license': meta['license'],
        'url': meta['url'],
        'ms': int(round(len(audio) / RATE * 1000)),
        'peaks': peaks_hex(audio),
        'category': category,
    }
    if 'source' in meta:
        desc['source'] = meta['source']
    if 'credits' in meta:
        desc['credits'] = meta['credits']
    for key in ('max', 'title', 'choke', 'gain', 'pan', 'tune', 'velocityCurve', 'filter', 'drive', 'start', 'end'):
        if key in spec:
            desc[key] = spec[key]
    return desc


def process_pad(pad: dict, defaults: dict, bitrate_default: str) -> tuple[dict, list[tuple[str, bytes]]]:
    category = pad.get('category', 'perc')
    if 'kit' in pad and 'source' not in pad and 'stack' not in pad:
        out = {'id': pad['id'], 'title': pad['title'], 'kit': pad['kit'], 'drum': pad['drum'], 'ms': pad['ms'], 'category': category}
        for key in ('choke', 'gain', 'pan', 'tune', 'velocityCurve', 'filter', 'drive'):
            if key in pad:
                out[key] = pad[key]
        return out, []
    bitrate = pad.get('bitrate', bitrate_default)
    p_spec = {k: v for k, v in pad.items() if k not in ('layers', 'rr', 'id', 'title')}
    p_spec['id'] = pad['id']
    x, meta = build_audio(p_spec, defaults, category)
    # encode in memory via temp path? write file directly in worker later; for thread safety use temp file
    tmp = CACHE / 'tmp'
    tmp.mkdir(parents=True, exist_ok=True)
    tmp_path = tmp / f"{pad['id']}.mp3"
    encode_mp3(x, tmp_path, bitrate)
    decoded = decode_mp3(tmp_path)
    desc = generated_descriptor(pad['id'], decoded, meta, p_spec, category)
    desc['title'] = pad['title']
    if 'source' in desc and isinstance(desc['source'], list) and len(desc['source']) == 1:
        desc['source'] = desc['source'][0]
    files = [(pad['id'] + '.mp3', tmp_path.read_bytes())]
    # velocity layers (soft descriptors)
    layers = []
    for li, layer in enumerate(pad.get('layers', [])):
        ls = dict(layer) if isinstance(layer, dict) else {'source': layer}
        suffix = '-soft' if li == 0 else f'-soft{li + 1}'
        lid = pad['id'] + suffix
        lspec = dict(ls)
        lspec['id'] = lid
        lx, lmeta = build_audio(lspec, defaults, category)
        ltmp = tmp / f'{lid}.mp3'
        encode_mp3(lx, ltmp, bitrate)
        ldec = decode_mp3(ltmp)
        ldesc = generated_descriptor(lid, ldec, lmeta, lspec, category)
        layers.append(ldesc)
        files.append((lid + '.mp3', ltmp.read_bytes()))
    if layers:
        desc['layers'] = layers
    # round robin variants
    rrs = []
    for ri, rr in enumerate(pad.get('rr', [])):
        rs = dict(rr) if isinstance(rr, dict) else {'source': rr}
        rid = pad['id'] + f'-rr{ri + 2}'
        rspec = dict(rs)
        rspec['id'] = rid
        if 'stack' in rspec:
            rspec.pop('source', None)
        rx, rmeta = build_audio(rspec, defaults, category)
        rtmp = tmp / f'{rid}.mp3'
        encode_mp3(rx, rtmp, bitrate)
        rdec = decode_mp3(rtmp)
        rdesc = generated_descriptor(rid, rdec, rmeta, rspec, category)
        rrs.append(rdesc)
        files.append((rid + '.mp3', rtmp.read_bytes()))
    if rrs:
        desc['rr'] = rrs
    return desc, files


def main() -> None:
    try:
        import numpy  # noqa: F401
    except ImportError:
        die('numpy is required (python3 -m pip install numpy)')
    if not shutil.which('ffmpeg'):
        die('ffmpeg is required on PATH')
    CACHE.mkdir(parents=True, exist_ok=True)
    ensure_phaseforge()
    all_refs: set[str] = set()
    for kit in library['kits'].values():
        for pad in kit['pads']:
            if 'kit' in pad and 'source' not in pad and 'stack' not in pad:
                continue
            all_refs |= collect_refs(pad)
    refs = sorted(all_refs)
    print(f'Resolving {len(refs)} CC0 source recordings…')
    with ThreadPoolExecutor(max_workers=8) as ex:
        list(ex.map(fetch_ref, refs))
    # process pads in parallel, each produces its encoded bytes
    jobs = []
    for kit_name, kit in library['kits'].items():
        for pad in kit['pads']:
            jobs.append((kit_name, pad))
    def work(arg):
        kit_name, pad = arg
        desc, files = process_pad(pad, DEFAULTS, DEFAULTS['bitrate'])
        return kit_name, desc, files
    # decode cache uses shared dict; pre-decode required sources in main thread to keep numpy safe
    for ref in refs:
        decode(ref)
    live = {}
    for kit_name, kit in library['kits'].items():
        live[kit_name] = [None] * len(kit['pads'])
    generated = []
    with ThreadPoolExecutor(max_workers=6) as ex:
        results = list(ex.map(work, jobs))
    for kit_name, desc, files in results:
        idx = next(i for i, p in enumerate(library['kits'][kit_name]['pads']) if p['id'] == desc['id'])
        live[kit_name][idx] = desc
        for filename, data in files:
            PUBLIC.mkdir(parents=True, exist_ok=True)
            (PUBLIC / filename).write_bytes(data)
            generated.append(filename)
    # Integrity: every pad populated
    for kit_name, pads in live.items():
        if None in pads:
            die(f'Missing pad in {kit_name}')
        live[kit_name] = pads
    # prune stale files from previous generated manifest (never touch soundboard/effect files)
    manifest_path = TOOLS / 'generated.json'
    old_files = set(json.loads(manifest_path.read_text()).get('files', [])) if manifest_path.exists() else set()
    new_files = set(generated)
    removed = []
    for name in sorted(old_files - new_files):
        p = PUBLIC / name
        if p.exists():
            p.unlink()
            removed.append(name)
    manifest_path.write_text(json.dumps({
        'generatedBy': 'tools/spin-audio/prepare.py',
        'files': sorted(new_files),
        'count': len(new_files),
    }, indent=2) + '\n')
    out_path = ROOT / 'src' / 'lib' / 'spin-live-kits.json'
    tmp_out = out_path.with_suffix('.json.tmp')
    tmp_out.write_text(json.dumps(live, indent=2, ensure_ascii=False) + '\n')
    tmp_out.replace(out_path)
    (TOOLS / 'source-hashes.json').write_text(json.dumps({
        'generatedBy': 'tools/spin-audio/prepare.py',
        'sources': {k: source_hashes[k] for k in sorted(source_hashes)},
    }, indent=2) + '\n')
    # cleanup temp renders
    shutil.rmtree(CACHE / 'tmp', ignore_errors=True)
    total_bytes = sum((PUBLIC / n).stat().st_size for n in new_files)
    print(f"Wrote {len(new_files)} MP3 files ({total_bytes / 1024:.0f} KiB) and {len(live)} live kits.")
    if removed:
        print(f'Removed {len(removed)} stale generated files.')


if __name__ == '__main__':
    main()
