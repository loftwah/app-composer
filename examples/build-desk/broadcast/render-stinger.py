"""Render the original edit-splice stinger with sourced foley."""
import argparse, subprocess, tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
parser = argparse.ArgumentParser(description='Render a 24-frame radio desk stinger using the two credited source files.')
parser.add_argument('source_dir', type=Path, help='Folder containing meanraccoon-low-whoosh.ogg and mediasaur-mouse-click.ogg')
parser.add_argument('output_dir', type=Path)
args = parser.parse_args()
ROOT = args.output_dir.resolve()
SRC = args.source_dir.resolve()
ROOT.mkdir(parents=True, exist_ok=True)
temporary = tempfile.TemporaryDirectory()
mix_path = str(Path(temporary.name) / 'mix.wav')
W, H = (1920, 1080)
FPS = 30
N = 24
rng = np.random.default_rng(227103)
y, x = np.mgrid[0:H, 0:W]

def stain(w, h, rad):
    return np.asarray(Image.fromarray(np.uint8(rng.uniform(0, 255, (h, w)))).resize((W, H), Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(rad)), dtype=np.float32) / 255 - 0.5
light = stain(8, 5, 21)
grain = stain(440, 215, 0.22)
jag = np.interp(np.arange(H), np.arange(-32, H + 64, 32), rng.uniform(-4, 4, len(np.arange(-32, H + 64, 32))))
jag += np.interp(np.arange(H), np.arange(-2, H + 4, 2), rng.uniform(-1.3, 1.3, len(np.arange(-2, H + 4, 2))))
seam = 1065 - 0.34 * np.arange(H) + jag + 6 * np.sin(np.arange(H) / 110)

def make_piece(right):
    edge = seam if right else seam + 54
    d = (x - edge[:, None]) * (1 if right else -1)
    lam = 3 * np.sin((x + y * 0.015) * 0.67) + 1.8 * np.cos(y * 2.76) + 11 * light + 6 * grain
    if right:
        base = np.array([13.0, 127.0, 221.0])
        lam = lam * 1.6 + 35 * (1 - y / H) * 0.4 + 9 * np.sin((x * 0.65 + y * 0.03) / 80)
        fibre = np.maximum(0, 1 - np.maximum(d, 0) / 5.0)
        pigment = base[None, None, :] + lam[:, :, None] * np.array([0.52, 0.9, 1.0])
        pigment += fibre[:, :, None] * np.array([107, 89, 26]) + 1.6 * np.sin((y - x * 0.03) * 3.3)[:, :, None]
        pigment += 8 * np.exp(-((d - 11) / 6) ** 2)[:, :, None]
    else:
        base = np.array([23.0, 25.0, 30.0])
        lam = lam * 0.66 + 4 * np.sin((x * 0.6 - y * 0.4) / 69)
        pigment = base[None, None, :] + lam[:, :, None]
        pigment += np.maximum(0, 1 - np.maximum(d, 0) / 3.5)[:, :, None] * 37
    a = Image.fromarray(np.uint8(np.clip((d + 0.5) * 255, 0, 255)))
    layer = Image.fromarray(np.uint8(np.clip(pigment, 0, 255))).convert('RGBA')

    def pencil(points, width, colour, shift):
        im = Image.new('RGBA', (W, H))
        dr = ImageDraw.Draw(im)
        pts = np.array(points, float) + np.array(shift)
        route = []
        for start, end in zip(pts, pts[1:]):
            for t in np.linspace(0, 1, max(2, int(np.linalg.norm(end - start) / 6))):
                v = start * (1 - t) + end * t + rng.normal(0, 0.55, 2)
                route.append(tuple(v))
        dr.line(route, fill=colour, width=width, joint='curve')
        for pathidx in range(3):
            off = rng.uniform(-width / 2, width / 2)
            for k in range(0, len(route) - 3, 3):
                if rng.random() < 0.42:
                    dr.line([(px, py + off) for px, py in route[k:k + 4]], fill=(20, 41, 49, 65), width=1)
        layer.alpha_composite(im)
    shift = (13, -19) if right else (0, 0)
    pencil([(719, 668), (830, 585), (971, 481), (1091, 392)], 9, (243, 244, 232, 226), shift)
    pencil([(790, 716), (889, 642), (948, 596), (974, 577)], 4, (228, 238, 231, 198), shift)
    im = Image.new('RGBA', (W, H))
    dr = ImageDraw.Draw(im)
    for _ in range(100):
        px = int(rng.uniform(0, W))
        py = int(rng.uniform(0, H))
        length = rng.uniform(5, 55)
        dr.line((px, py, px + length, py + rng.uniform(-1.5, 1.5)), fill=(235, 242, 243, int(rng.uniform(2, 28))), width=1)
    layer.alpha_composite(im)
    layer.putalpha(a)
    return layer
left, right = (make_piece(False), make_piece(True))

def ease(k):
    return 1 - (1 - min(max(k, 0), 1)) ** 2.45

def pos(i, right):
    if i <= 11:
        t = (i - (1 if right else 0)) / (10 if right else 9)
        u = ease(t)
        return ((1 if right else -1) * round((1 - u) * 1320), 0)
    if i <= 13:
        return (0, 0)
    t = min(max((i - (14 if right else 13)) / (8 if right else 9), 0), 1)
    v = t * t * (2.58 - 1.58 * t)
    return ((1 if right else -1) * round(v * 112), -round(1140 * v))

def frame(i):
    f = Image.new('RGBA', (W, H))
    for im, q in [(left, False), (right, True)]:
        f.alpha_composite(im, pos(i, q))
    if 10 <= i <= 13:
        f.putalpha(255)
    return f
silent = ROOT / 'Edit-Splice-Silent.webm'
cmd = ['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libvpx-vp9', '-threads', '4', '-row-mt', '1', '-cpu-used', '5', '-deadline', 'good', '-lossless', '1', '-b:v', '0', '-force_key_frames', '0.333333,0.4', '-pix_fmt', 'yuva420p', '-auto-alt-ref', '0', '-an', str(silent)]
proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
for i in range(N):
    proc.stdin.write(frame(i).tobytes())
proc.stdin.close()
assert proc.wait() == 0
sound = ROOT / 'Edit-Splice-Sound.webm'
mix = '[1:a]aresample=48000,highpass=f=95,lowpass=f=6000,afade=t=in:d=0.012,afade=t=out:st=0.34:d=0.059,volume=0.28,adelay=19:all=1[a];[2:a]aresample=48000,pan=stereo|c0=c0|c1=c0,highpass=f=350,afade=t=in:d=0.0015,afade=t=out:st=0.080:d=0.040,volume=0.62,adelay=398:all=1[b];[a][b]amix=inputs=2:normalize=0,apad,atrim=duration=0.80[out]'
subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', str(SRC / 'meanraccoon-low-whoosh.ogg'), '-i', str(SRC / 'mediasaur-mouse-click.ogg'), '-filter_complex', mix.replace('[1:a]', '[0:a]').replace('[2:a]', '[1:a]').replace('apad,atrim=duration=0.80', 'apad=whole_dur=0.8'), '-map', '[out]', '-t', '0.8', '-ar', '48000', '-c:a', 'pcm_s24le', mix_path], check=True)
subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', str(silent), '-i', mix_path, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-t', '0.8', '-c:a', 'libopus', '-b:a', '112k', '-ar', '48000', str(sound)], check=True)
