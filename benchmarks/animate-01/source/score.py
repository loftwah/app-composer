from array import array
from math import exp, pi, sin
from pathlib import Path
import sys
import wave

sample_rate = 48_000
frames = 15 * sample_rate
melody = [(0.1, 147), (1.65, 220), (3.25, 196), (5, 165), (6.55, 247),
          (8.2, 220), (10, 196), (11.55, 294), (13.1, 392)]
samples = array("h")
low = array("h")
notes = array("h")
for frame in range(frames):
    t = frame / sample_rate
    t_end = min(1.0, (15 - t) / 0.55)
    bed = 0.087 * (sin(2*pi*73.42*t) + 0.5*sin(2*pi*110*t))
    value = min(1.0, t / .3) * bed
    low.append(round(32767 * t_end * value))
    for start, tone in melody:
        age = t - start
        if 0 <= age < 2.75:
            envelope = min(1.0, age * 70) * exp(-age * 1.9)
            value += envelope * 0.19 * (sin(2*pi*tone*age) + .23*sin(4*pi*tone*age))
    samples.append(round(32767 * t_end * value))
    # Keep integer stems exactly additive after rounding.
    notes.append(samples[-1] - low[-1])
tracks = {"score": samples}
if "--stems" in sys.argv:
    tracks.update(bed=low, melody=notes)
for name, track in tracks.items():
    if sys.byteorder == "big":
        track.byteswap()
    with wave.open(str(Path(__file__).with_name(name + ".wav")), "wb") as sink:
        sink.setparams((1, 2, sample_rate, frames, "NONE", "not compressed"))
        sink.writeframes(track.tobytes())
