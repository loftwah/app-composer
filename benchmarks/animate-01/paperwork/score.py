from array import array
from math import exp, pi, sin
from pathlib import Path
import sys
import wave

sample_rate = 48_000
frames = 15 * sample_rate
melody = [(0.10, 196), (1.20, 246.94), (2.46, 293.66), (3.30, 392), (5, 164.81),
          (5.75, 246.94), (6.55, 293.66), (8.36, 329.63), (10, 196),
          (10.79, 293.66), (11.70, 369.99), (12.70, 440), (13.50, 392)]
samples = array("h")
for frame in range(frames):
    t = frame / sample_rate
    t_end = min(1.0, (15 - t) / 0.55)
    bed = 0.063 * (sin(2*pi*98*t) + 0.45*sin(2*pi*146.83*t))
    value = min(1.0, t / .3) * bed
    for start, tone in melody:
        age = t - start
        if 0 <= age < 2.75:
            envelope = min(1.0, age * 70) * exp(-age * 2.7)
            value += envelope * 0.19 * (sin(2*pi*tone*age) + .29*sin(4*pi*tone*age) + .09*sin(6*pi*tone*age))
    samples.append(round(32767 * t_end * value))
if sys.byteorder == "big":
    samples.byteswap()
with wave.open(str(Path(__file__).with_name("score.wav")), "wb") as sink:
    sink.setparams((1, 2, sample_rate, frames, "NONE", "not compressed"))
    sink.writeframes(samples.tobytes())
