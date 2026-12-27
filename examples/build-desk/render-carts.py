"""Render an original presenter cart bank using procedural oscillators and noise."""
import hashlib
import json
from pathlib import Path
import sys
import wave
import zipfile

import numpy as np
from scipy import signal

SR = 48000
ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
ROOT.mkdir(parents=True, exist_ok=True)
WORK = ROOT / "build-desk-work"
WORK.mkdir(exist_ok=True)
rng = np.random.default_rng(3537)


def timeline(duration):
    return np.arange(round(duration * SR)) / SR


def pitched(hz):
    return np.cumsum(np.broadcast_to(hz, np.shape(hz))) * 2 * np.pi / SR


def band(x, low, high):
    sos = signal.butter(3, [low, high], btype="bandpass", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def taper(t, attack, release):
    front = np.sin(0.5 * np.pi * np.clip(t / attack, 0, 1)) ** 2
    back = np.sin(0.5 * np.pi * np.clip((t[-1] - t) / release, 0, 1)) ** 2
    return front * back


def add(target, offset, clip):
    start = int(round(offset * SR))
    target[start:start+len(clip)] += clip


def womp_note(freq, duration, fall):
    t = timeline(duration)
    # The mute begins open, closes gradually, then the player sags in pitch.
    onset = 0.75 * np.exp(-((t - 0.061) / 0.095) ** 2)
    pitch = freq * 2 ** ((-0.6*np.exp(-t/.026) - fall * (t / duration)**1.35
                          + .06*np.sin(2*np.pi*5.1*t)) / 12)
    p = pitched(pitch)
    out = np.zeros_like(t)
    formant = 460 + 770*onset
    for k in range(1, 18):
        centre = k*pitch
        brass = .25 + 2.8 * np.exp(-.5*((centre-formant)/250)**2)
        out += brass * k**(-1.05) * np.sin(k*p + .16*k)
    air = band(rng.normal(size=len(t)), 800, 4400)
    out += .065*air*(.25 + np.exp(-t/.055))
    return np.tanh(.86*out)*taper(t,.018,.085) * np.exp(-.55*t/duration)


def womp():
    out = np.zeros_like(timeline(1.18))
    add(out, .018, womp_note(246.94, .337, 2.65))
    add(out, .405, womp_note(196.0, .75, 5.9))
    return out


def squelch():
    t = timeline(.49)
    out = np.zeros_like(t)
    for delay, length, strength in [(.009, .064, .48),(.065,.245,.88),(.317,.108,.61)]:
        u = timeline(length)
        hiss = band(rng.normal(size=len(u)), 770, 4100)
        ring = .2*np.sin(pitched(1810 + 250*np.exp(-u/.018)))
        add(out, delay, strength*(hiss + ring)*taper(u,.002,.014)*
            (.12+.88*np.exp(-u/(length*.35))))
    return out


def key(duration, f1, f2):
    t = timeline(duration)
    knock = np.sin(pitched(f1 * (1+.45*np.exp(-t/.008)))) * np.exp(-t/.015)
    ring = .27*np.sin(2*np.pi*f2*t)*np.exp(-t/.012)
    tick = .8*band(rng.normal(size=len(t)), 1200, 9200)*np.exp(-t/.0045)
    return (knock+ring+tick)*taper(t,.0015,.008)


def relay():
    out = np.zeros_like(timeline(.23))
    add(out, .008, key(.074,510,1774))
    add(out, .044, .38*key(.061,735,2517))
    add(out, .089, .12*key(.051,560,1217))
    return out


def double_tap():
    out = np.zeros_like(timeline(.39))
    add(out, .012, key(.103,306,868))
    add(out, .102, .36*key(.053,558,1842))
    add(out, .179, .94*key(.101,342,974))
    add(out, .267, .29*key(.064,578,1446))
    return out


def station_sting():
    out = np.zeros_like(timeline(1.42))
    for delay, freq, length, power in [(0.02,293.665,.23,.65),(.185,349.228,.24,.68),
                                        (.43,440,.315,.75),(.695,293.665,.65,1)]:
        t = timeline(length)
        p = pitched(freq*(1+.007*np.exp(-t/.026)))
        tone = (np.sin(p) + .32*np.sin(2*p) + .16*np.sin(3*p+.8)
                + .12*np.sin(4*p+2.2)*np.exp(-t/.1))
        add(out,delay,power*tone*np.exp(-2.4*t/length)*taper(t,.004,.07))
    t = timeline(.28)
    kick = np.sin(pitched(55+85*np.exp(-t/.036))) * np.exp(-t/.073)
    add(out,.697,.62*kick*taper(t,.003,.03))
    add(out,.685,.23*key(.1,420,1510))
    return out


def scratch_stop():
    t = timeline(.665)
    # Scrub a synthetic waveform back and forth, then slow it to a stop.
    speed = np.interp(t, [0,.026,.125,.155,.242,.28,.352,.408,.56,.664],
                      [.2,2.7,.35,-2.5,-.35,2.1,.42,1.3,.15,.025])
    p = pitched(281*speed)
    core = np.tanh(1.5*(np.sin(p)+.52*np.sin(2.02*p)+.31*np.sin(4*p+.8)))
    groove = .20*band(rng.normal(size=len(t)),720,5400)*np.abs(speed)/2.7
    fader = np.clip(np.abs(speed)*2, .03,1)
    return band(core+groove,170,5100)*fader*taper(t,.007,.10)


def master(x, peak_db):
    hp = signal.butter(2, 42, btype="highpass", fs=SR, output="sos")
    y = signal.sosfilt(hp, x)
    y *= taper(np.arange(len(y))/SR, .003,.017)
    # Target a 4x oversampled peak and explicitly close at digital zero.
    y *= 10**(peak_db/20)/np.max(np.abs(signal.resample_poly(y,4,1)))
    y[[0,-1]] = 0
    return y


def wav_bytes(path, x):
    n = np.rint(np.clip(x,-1,1)*8388607).astype(np.int32)
    b = np.column_stack((n&255,(n>>8)&255,(n>>16)&255)).astype('u1').tobytes()
    with wave.open(str(path),'wb') as w:
        w.setparams((1,3,SR,0,'NONE','not compressed'))
        w.writeframes(b)
    with wave.open(str(path),'rb') as w:
        assert w.getparams()[:4] == (1,3,SR,len(x))
        raw = np.frombuffer(w.readframes(len(x)),dtype=np.uint8).reshape(-1,3)
    ints = raw[:,0].astype(np.int32) | (raw[:,1].astype(np.int32)<<8) | (raw[:,2].astype(np.int32)<<16)
    ints = (ints ^ 0x800000) - 0x800000
    assert np.array_equal(ints,n) and n[0] == n[-1] == 0
    assert np.max(np.abs(n)) < 8388607
    audio = ints/8388607
    return {'duration_seconds':round(len(x)/SR,4),
            'sample_peak_dbfs':round(20*np.log10(np.max(np.abs(audio))),2),
            'true_peak_dbtp_4x':round(20*np.log10(np.max(np.abs(signal.resample_poly(audio,4,1)))),2),
            'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}


bank = [
    ("womp-womp","Womp womp","Two descending muted-brass notes for a missed prediction.",womp,-4),
    ("radio-squelch","Radio squelch","Short push-to-talk static for a handover.",squelch,-7.5),
    ("relay-click","Relay click","Small mechanical latch for a chapter or control change.",relay,-6.5),
    ("double-key-tap","Double key tap","A dry pair of keypresses to punctuate a proof frame.",double_tap,-6),
    ("station-sting","Station sting","Original four-note radio ident ending on a short kick.",station_sting,-4.5),
    ("scratch-stop","Scratch stop","Synthetic turntable scrub to punctuate a correction.",scratch_stop,-6)
]
manifest = {'name':'Build Desk Carts','version':'0.1.0','sample_rate_hz':SR,'bits_per_sample':24,
            'channels':1,'format':'PCM WAV','carts':[]}
sections = [np.zeros(round(.18*SR))]
for number,(slug,title,usage,render,peak) in enumerate(bank,start=1):
    x = master(render(),peak)
    name = f"{number:02d}-{slug}.wav"
    section = sum(map(len,sections))/SR
    data = wav_bytes(WORK/name,x)
    manifest['carts'].append({'id':slug,'title':title,'file':name,'usage':usage,
                              'sampler_start_seconds':round(section,4),**data})
    sections += [x,np.zeros(round(.34*SR))]
sampler = ROOT/'Build-Desk-Sampler.wav'
manifest['sampler']={'file':sampler.name,**wav_bytes(sampler,np.concatenate(sections))}
(WORK/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
intro = """Build Desk Carts · v0.1.0
Six original one-shot pads for presenter desks, soundboards, OBS and video edits.

Format: mono 48 kHz, 24-bit integer PCM WAV. Drag any numbered file onto an
editor track or trigger pad. Each file starts and ends at digital zero.
The sampler plays all six in numerical order with a short silent gap.
Peak readings and cue times are in manifest.json.

You can use, edit and reuse these original synthesised sounds in your videos,
software, streams and commercial productions. No attribution required.
Everything here was synthesised specifically for this kit. No voices,
third-party recordings, stock samples or provider credits were used.
These are independent editorial sounds.

"""
for cart in manifest['carts']:
    intro += f"{cart['sampler_start_seconds']:>5.2f}s   {cart['title']} — {cart['usage']}\n"
(WORK/'README.txt').write_text(intro)
with zipfile.ZipFile(ROOT/'Build-Desk-Carts.zip','w',compression=zipfile.ZIP_DEFLATED) as z:
    for cart in manifest['carts']:
        z.write(WORK/cart['file'],cart['file'])
    for file in [WORK/'manifest.json',WORK/'README.txt',sampler]:
        z.write(file,file.name)
with zipfile.ZipFile(ROOT/'Build-Desk-Carts.zip') as z:
    assert z.testzip() is None
print(intro)
print([(c['id'],c['duration_seconds'],c['sample_peak_dbfs'],c['true_peak_dbtp_4x']) for c in manifest['carts']])
print(manifest['sampler'])
