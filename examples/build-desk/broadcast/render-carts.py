"""Render original broadcasts edits from the credited source recordings."""
from pathlib import Path
import numpy as np
from scipy import signal
import subprocess, hashlib, json
import argparse
parser = argparse.ArgumentParser(description='Render four audition candidates from the pinned source bank.')
parser.add_argument('source', type=Path)
parser.add_argument('output', type=Path)
args = parser.parse_args()
source, out = (args.source, args.output)
out.mkdir(parents=True, exist_ok=True)
SR = 48000

def read(name):
    return np.frombuffer(subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(source / name), '-ac', '1', '-ar', str(SR), '-f', 'f32le', 'pipe:1']), '<f4').astype('d')

def eq(x, hz, kind):
    return signal.sosfilt(signal.butter(2, hz, btype=kind, fs=SR, output='sos'), x)

def speed(x, m):
    return signal.resample_poly(x, 1000, round(1000 * m))

def envelope(x, attack, release):
    x = x.copy()
    a = min(len(x) // 2, int(attack * SR))
    r = min(len(x) // 2, int(release * SR))
    if a:
        x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if r:
        x[-r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    x[[0, -1]] = 0
    return x

def mix(*parts):
    y = np.zeros(max((int(t * SR) + len(x) for t, x in parts)))
    for t, x in parts:
        i = int(t * SR)
        y[i:i + len(x)] += x
    return y

def pk(x):
    return np.max(abs(signal.resample_poly(x, 4, 1)))

def rms(x):
    y = eq(x, 100, 'highpass')
    y += 0.6 * eq(y, 1500, 'highpass')
    n = min(len(y), int(0.07 * SR))
    e = np.convolve(y * y, np.ones(n) / n, mode='valid')
    return np.sqrt(e.max())

def unit(x):
    return x / (np.max(abs(x)) + 1e-09)

def wav(path, x):
    y = np.clip(np.round(x * 8388607), -8388607, 8388607).astype('<i4')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 's32le', '-ar', str(SR), '-ac', '1', '-i', 'pipe:0', '-c:a', 'pcm_s24le', str(path)], input=(y << 8).tobytes(), check=True)
w = read('Wagna-PauseStart.wav')
m = read('mediasaur-mouse-click.ogg')
h = read('meanraccoon-low-whoosh.ogg')
grab = envelope(unit(speed(w[:int(0.19 * SR)][::-1], 1.55)), 0.025, 0.004)
release = envelope(unit(eq(speed(w, 0.91), 85, 'highpass')[:int(0.45 * SR)]), 0.004, 0.046)
one = mix((0, 0.37 * grab), (0.153, release))
carrier = speed(h, 1.5)[:int(0.17 * SR)]
t = np.arange(len(carrier)) / SR
ptt = envelope(unit(eq(carrier * np.cos(2 * np.pi * 810 * t), [310, 2500], 'bandpass')), 0.01, 0.03)
latch = envelope(unit(eq(speed(m, 1.28), [450, 3400], 'bandpass')), 0.001, 0.023)
two = mix((0, 0.62 * ptt), (0.14, 0.72 * latch))
swell = envelope(unit(eq(speed(h[::-1], 1.42)[int(0.09 * SR):], 900, 'lowpass')), 0.045, 0.008)
click = envelope(unit(eq(m, [650, 5900], 'bandpass')), 0.0005, 0.028)
knock = envelope(unit(eq(speed(m, 0.52), 620, 'lowpass')), 0.001, 0.03)
three = mix((0, 0.28 * swell), (0.169, 0.85 * click), (0.173, 0.52 * knock))
brass = read('versilian-trombone-fall.wav')
active_start = max(0, np.flatnonzero(abs(brass) > 0.003)[0] - int(0.004 * SR))
body = eq(brass[active_start:], 42, 'highpass')
bark = envelope(unit(speed(body, 2 ** (4 / 12))[:int(0.172 * SR)]), 0.003, 0.054)
fall = envelope(unit(speed(body, 2 ** (-1 / 12))), 0.004, 0.053)
womp_stems = [(0, 0.8 * bark), (0.227, 0.99 * fall)]
womp = mix(*womp_stems)
titles = ['00-Womp-Womp', '01-Back-Cue', '02-Talkback-Out', '03-Lock-to-Frame']
labels = ['Womp womp', 'Back cue', 'Talkback out', 'Lock to frame']
old = ['Versilian Studios · D2 trombone fall', 'Wagna · pauseStart', 'MeanRaccoon · whoosh low', 'Mediasaur · mouse click']
srcs = [brass, w, h, m]
mixes = [womp, one, two, three]
starts = []
pos = 0
reel = []
cart = []

def append(z):
    global pos
    reel.append(z)
    pos += len(z)

def silence(n):
    append(np.zeros(int(n * SR)))
silence(0.15)
for i, (before, after) in enumerate(zip(srcs, mixes)):
    before = envelope(before, 0.001, 0.003)
    after = envelope(after, 0.0015, 0.006)
    original = before / rms(before)
    edit = after / rms(after)
    gain = min(10 ** (-13 / 20), 10 ** (-4 / 20) / max(pk(original), pk(edit)))
    original *= gain
    edit *= gain
    wav(out / (titles[i] + '.wav'), edit)
    if i == 0:
        stems = out / 'womp-stems'
        stems.mkdir(exist_ok=True)
        for (at, y), name in zip(womp_stems, ('01-Punched-Bark', '02-Open-Fall')):
            aligned = np.zeros_like(after)
            j = int(SR * at)
            aligned[j:j + len(y)] = y
            wav(stems / (name + '.wav'), envelope(aligned, 0.0015, 0.006) * gain / rms(after))
    first = pos / SR
    append(original)
    silence(0.34)
    second = pos / SR
    append(edit)
    silence(0.57)
    starts.append((first, second))
    cart.append({'asset': titles[i] + '.wav', 'source_solo_at': round(first, 3), 'edit_at': round(second, 3), 'seconds': round(len(edit) / SR, 4), 'peak_dBTP_4x': round(float(20 * np.log10(pk(edit))), 2), 'sha256': hashlib.sha256((out / (titles[i] + '.wav')).read_bytes()).hexdigest()})
wav(out / 'Hear-The-Cuts.wav', np.concatenate(reel))
text = ['# Hear the cuts', '', 'Each pair plays the credited source first, then the new edit. Sources appear in mono at 48 kHz for audition. Pairs share a peak-window-weighted level match and a common true-peak ceiling. Listening positions are elapsed seconds from the start of the reel.', '', '| Pair | A · source | B · edit | Use |', '| --- | ---: | ---: | --- |']
use = ['One played D2 fall, cut twice. The first bark is up four semitones and releases early. The second is down one semitone and keeps the natural fall. Land it on a mistaken prediction, then clear the mic. Two aligned, post-gain stems reconstruct this pad.', 'On the picture cut into a replay, the DJ touches the platter twice: a short reverse flick, a gap, then a broader forward stop. Give the question itself silence.', 'Put the filtered movement and release click at the end of the handover. This is a studio treatment of a whoosh and a switch, using studio foley.', 'Lead into the reveal with a low draw-back and let the dry click land on the first proof frame. A pitched-down click supplies the mechanical body.']
for i, row in enumerate(cart):
    text.append(f"| {labels[i]} | {row['source_solo_at']:.3f} s · {old[i]} | {row['edit_at']:.3f} s | {use[i]} |")
text += ['', '## Source credits', '', 'All source assets listed below are marked CC0 1.0 by their publishers.', '', '- Versilian Studios · [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE), [D2 fall recording](https://github.com/SanicBoom/vsco-trombone/blob/fc960cc9fe8baf03763be3dd9cb135b1e5161dbe/fall/Trombone_Fall_D2_1.wav).', '- Wagna · [pauseStart.wav](https://freesound.org/people/Wagna/sounds/326418/).', '- MeanRaccoon · [whoosh low](https://freesound.org/people/MeanRaccoon/sounds/830856/).']
records = json.loads((source / 'sources.json').read_text())['sources']
mc = next((s for s in records if s['local'] == 'mediasaur-mouse-click.ogg'))
text.append(f"- {mc['creator']} · [{mc['title']}]({mc['upstream_url']}).")
text += ['', 'Edit sources: Womp womp uses only the VSCO performance. Back cue uses Wagna. Talkback out and Lock to frame use MeanRaccoon and ' + mc['creator'] + '.', '', f'The reel runs {pos / SR:.3f} seconds. Masters are mono 48 kHz, 24-bit PCM. Full source receipts and checksums travel with the package. Listening and context suitability still need a blind comparison against the dry edit.']
(out / 'Cue-Sheet.md').write_text('\n'.join(text) + '\n')
(out / 'Edit-Measurements.json').write_text(json.dumps(cart, indent=2) + '\n')
print(json.dumps(cart))
print('Sampler', pos / SR, 's')
