"""Original sound design and music, synthesized (no samples, no licences needed).

Writes audio/mix_raw.wav (48 kHz stereo, 45.000 s); render.sh normalises it.
Every cue is keyed to a film frame (24 fps), matching reports/shot-manifest.csv.
"""
import math
import wave

import numpy as np

from common import ROOT

SR = 48000
DUR = 45.0
N = int(SR * DUR)
rng = np.random.default_rng(42)
L = np.zeros(N, np.float32)
R = np.zeros(N, np.float32)


def fr(frame):
    return int(round(frame / 24 * SR))


def add(sig, at, gain=1.0, pan=0.0):
    """Mix mono sig at sample index `at`, equal-power pan -1..1."""
    a = max(0, at)
    s = sig[a - at:]
    b = min(N, a + len(s))
    s = s[:b - a] * gain
    lg, rg = math.cos((pan + 1) * math.pi / 4), math.sin((pan + 1) * math.pi / 4)
    L[a:b] += s * lg
    R[a:b] += s * rg


def env(n, attack, release):
    e = np.ones(n, np.float32)
    a, r = int(attack * SR), int(release * SR)
    if a:
        e[:a] = np.linspace(0, 1, a)
    if r:
        e[-r:] *= np.linspace(1, 0, r)
    return e


def onepole(x, cutoff):
    """Simple low-pass."""
    k = math.exp(-2 * math.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):          # short signals only
        acc = (1 - k) * x[i] + k * acc
        y[i] = acc
    return y


def lp(x, cutoff):
    """FFT low-pass for long signals."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (f / cutoff) ** 4)
    return np.fft.irfft(X, len(x)).astype(np.float32)


def bp(x, lo, hi):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= ((f > lo) & (f < hi)).astype(np.float32)
    return np.fft.irfft(X, len(x)).astype(np.float32)


def noise(sec):
    return rng.standard_normal(int(sec * SR)).astype(np.float32)


def click(freq=2500, sec=0.012, decay=400):
    t = np.arange(int(sec * SR)) / SR
    return (np.sin(2 * math.pi * freq * t) * np.exp(-t * decay) + noise(sec) * 0.3 * np.exp(-t * decay * 1.5)).astype(np.float32)


def tick(soft=False):
    t = np.arange(int(0.05 * SR)) / SR
    body = np.sin(2 * math.pi * (1800 if not soft else 1200) * t) * np.exp(-t * 160)
    wood = np.sin(2 * math.pi * 640 * t) * np.exp(-t * 90) * 0.5
    return ((body + wood) * (0.5 if soft else 1)).astype(np.float32)


def key():
    s = bp(noise(0.04), 1500, 6000) * np.exp(-np.arange(int(0.04 * SR)) / SR * 120)
    return (s * 0.9 + click(rng.uniform(1800, 3200), 0.04, 300) * 0.4).astype(np.float32)


def pluck(freq, sec=1.6, bright=1.0):
    t = np.arange(int(sec * SR)) / SR
    s = sum((0.6 ** h) * np.sin(2 * math.pi * freq * (h + 1) * t) * np.exp(-t * (2.5 + h * 1.8 * bright)) for h in range(5))
    return (s * env(len(t), 0.004, 0.05)).astype(np.float32)


def pad(freqs, sec, attack=1.2, release=1.5):
    t = np.arange(int(sec * SR)) / SR
    s = np.zeros_like(t)
    for f0 in freqs:
        for det in (-0.6, 0.6):
            for h, g in ((1, 1.0), (2, 0.35), (3, 0.12)):
                s += g * np.sin(2 * math.pi * (f0 + det) * h * t + rng.uniform(0, 6.28))
    s *= 0.5 + 0.12 * np.sin(2 * math.pi * 0.3 * t)          # slow breathing
    return (s / (len(freqs) * 3) * env(len(t), attack, release)).astype(np.float32)


def whoosh(sec, lo=300, hi=3000):
    x = bp(noise(sec), lo, hi)
    t = np.linspace(0, 1, len(x))
    return (x * np.sin(math.pi * t) ** 2).astype(np.float32)


# ---------------- cues (frames match reports/shot-manifest.csv, script of 2026-12-11) ----------------
# ---- the cold open, 0:00 to 0:11: dread (frames 0-264). Nothing here is a sample; all synthesized. ----
def tone(freqs, sec, harm=4):
    """A dark, buzzy sustained tone (a few harmonics per partial)."""
    t = np.arange(int(sec * SR)) / SR
    s = np.zeros_like(t)
    for f0 in freqs:
        for h in range(1, harm + 1):
            s += np.sin(2 * math.pi * f0 * h * t + rng.uniform(0, 6.28)) / h
    return (s / (len(freqs) * 1.6)).astype(np.float32)


def glide(f0, f1, sec, harm=4):
    """A tone that slides from f0 to f1 (the climbing dissonance)."""
    t = np.arange(int(sec * SR)) / SR
    f = f0 * (f1 / f0) ** (t / sec)
    ph = 2 * math.pi * np.cumsum(f) / SR
    return (sum(np.sin(ph * h) / h for h in range(1, harm + 1)) / 2).astype(np.float32)


def thump(freq=55, sec=0.18, decay=22):
    t = np.arange(int(sec * SR)) / SR
    return (np.sin(2 * math.pi * freq * t * (1 + 0.6 * np.exp(-t * 40))) * np.exp(-t * decay)).astype(np.float32)


def echo(sig, taps=((0.11, 0.4), (0.23, 0.2), (0.37, 0.1))):
    out = np.zeros(len(sig) + int(0.4 * SR), np.float32)
    out[:len(sig)] += sig
    for d, g in taps:
        k = int(d * SR)
        out[k:k + len(sig)] += sig * g
    return out


# a low beating sub drone under the black (36 / 38.5 Hz beat at 2.5 Hz), held until the hush
sub = (np.sin(2 * math.pi * 36 * np.arange(int(4.75 * SR)) / SR) + np.sin(2 * math.pi * 38.5 * np.arange(int(4.75 * SR)) / SR)) * 0.5
sub += lp(noise(4.75), 90) * 2.5
sub *= np.linspace(0.3, 1.0, len(sub)) * env(len(sub), 0.8, 0.0)
add(sub.astype(np.float32), 0, 0.55)
# the recorder's static, darker and thinner, stops dead at the hush
st = bp(noise(4.75), 600, 5000) * 0.04
st *= env(len(st), 0.3, 0.0) * (1 + 0.5 * np.sin(np.arange(len(st)) / SR * 2 * math.pi * 6))
add(st, 0)
# breaths in the dark
for at, pan in ((18, -0.5), (80, 0.4)):
    b = bp(noise(1.3), 350, 2400) * np.sin(np.linspace(0, math.pi, int(1.3 * SR))) ** 2
    add(b.astype(np.float32), fr(at), 0.10, pan)
# the room flickers into view: a low whump and a glassy shimmer each time
for at in (46, 92):
    add(thump(48, 0.5, 8), fr(at), 0.7)
    add(tone([1661, 1760, 1864], 0.5, 1) * np.exp(-np.arange(int(0.5 * SR)) / SR * 6), fr(at), 0.08, 0.3)
# (the climbing cluster is now made from the Lyria track itself: music.cold_open)
# hush: frames 114-120 are silent. Then the scare at 121: boom, a crash and a screech
t = np.arange(int(1.8 * SR)) / SR
boom = np.sin(2 * math.pi * np.cumsum(110 * (28 / 110) ** (t / 0.6).clip(0, 1)) / SR) * np.exp(-t * 2.2)
add(boom.astype(np.float32), fr(121), 1.1)
add(lp(noise(0.6), 500) * np.exp(-np.arange(int(0.6 * SR)) / SR * 5) * 3, fr(121), 0.5)
sting_t = np.arange(int(0.9 * SR)) / SR
sting = (np.sin(2 * math.pi * 1180 * sting_t) + np.sin(2 * math.pi * 1251 * sting_t) * 0.8 + np.sin(2 * math.pi * 1693 * sting_t) * 0.5
         + bp(noise(0.9), 2500, 9000) * 0.6) * np.exp(-sting_t * 4.5)
add(sting.astype(np.float32), fr(121), 0.5)
# after it: the laptop's hum, wrong and low, and a high whine that never leaves
hum = lp(noise(5.9), 120) * 0.25 + np.sin(2 * math.pi * 50 * np.arange(int(5.9 * SR)) / SR) * 0.02
add((hum * env(len(hum), 0.05, 0.0)).astype(np.float32), fr(122))
whine = np.sin(2 * math.pi * 7200 * np.arange(int(5.9 * SR)) / SR) * np.linspace(0, 1, int(5.9 * SR)) ** 2
add(whine.astype(np.float32), fr(122), 0.012)
# a heartbeat from the scare to the cut to black, 72 -> 150 bpm
tb = 128 / 24
while tb < 262 / 24:
    q = (tb - 128 / 24) / ((262 - 128) / 24)
    add(thump(52, 0.2, 20), int(tb * SR), 0.9)
    add(thump(46, 0.2, 26), int((tb + 0.22 - 0.08 * q) * SR), 0.6)
    tb += 60 / (72 + 78 * q)
# his keys in the rapid cuts (quieter now) and a deep hit on every cut
for (a, b, rate) in [(128, 144, 6), (144, 158, 3), (158, 182, 0.5), (182, 192, 4), (192, 216, 14)]:
    tk = a / 24
    while rate and tk < b / 24:
        add(key(), int(tk * SR), rng.uniform(0.12, 0.22), rng.uniform(-0.3, 0.3))
        tk += rng.exponential(1 / rate)
for cut in [128, 144, 158, 170, 182, 192, 204, 210]:
    add(thump(40, 0.3, 12), fr(cut), 0.6)
    add(bp(noise(0.06), 2000, 8000) * np.exp(-np.arange(int(0.06 * SR)) / SR * 60), fr(cut), 0.25)
# the clock: every jump of the hand ticks with an echo, lower and colder
from scenes import LOOP_LENS, loop_state  # noqa: E402
prev = None
for i in range(sum(LOOP_LENS)):
    stn, _, _, frozen = loop_state(i)
    if stn != prev and not frozen:
        add(echo(tick(True)), fr(216 + i), 0.7)
    prev = stn
drone = lp(noise(2.0), 160) * 0.22
add((drone * env(len(drone), 0.1, 0.0)).astype(np.float32), fr(216))
# a reversed swell that sucks into the cut to black, then nothing (264)
rv = (bp(noise(1.4), 200, 6000) * np.exp(-np.arange(int(1.4 * SR)) / SR * 3.5))[::-1].copy()
add(rv.astype(np.float32), fr(264) - len(rv), 0.5)
# THE OPENING HIT (frames 0-10): a huge sub drop, a screech, a metal scrape, a second slam at frame 6; dead at 11
t = np.arange(int(0.5 * SR)) / SR
drop = np.sin(2 * math.pi * np.cumsum(140 * (30 / 140) ** (t / 0.35).clip(0, 1)) / SR) * np.exp(-t * 1.5)
for at, g in ((0, 1.3), (6, 1.0)):
    add(drop.astype(np.float32), fr(at), g)
    add(lp(noise(0.25), 900) * np.exp(-np.arange(int(0.25 * SR)) / SR * 8) * 3, fr(at), 0.6 * g)
sh = np.zeros(int(0.46 * SR), np.float32)
ts = np.arange(len(sh)) / SR
for f0, a in ((1480, 1.0), (1567, 0.8), (2210, 0.5), (2960, 0.3)):
    fm = f0 * (1 + 0.04 * np.sin(2 * math.pi * 9 * ts)) * (1 + 0.15 * ts)
    sh += a * np.sin(2 * math.pi * np.cumsum(fm) / SR)
sh = (sh + bp(noise(0.46), 3000, 10000) * 0.9) * np.minimum(1, ts / 0.005)
add(sh.astype(np.float32), 0, 0.45, -0.2)
scr = bp(noise(0.46), 600, 4000) * (1 + np.sin(2 * math.pi * 37 * ts))
add(scr.astype(np.float32), 0, 0.25, 0.3)
L[fr(11):fr(18)] = 0
R[fr(11):fr(18)] = 0
ramp = np.linspace(0, 1, fr(40) - fr(18)).astype(np.float32)
L[fr(18):fr(40)] *= ramp
R[fr(18):fr(40)] *= ramp
# the cut to black is true silence: no tail of a tick or a heartbeat gets through
L[fr(264):fr(276)] = 0
R[fr(264):fr(276)] = 0

# S04 on: a low room tone after the silence; then the score (the creator's Lyria track) and the app's sounds
room = lp(noise(4.0), 300) * 0.10
add((room * env(len(room), 0.8, 1.2)).astype(np.float32), fr(276))

import music  # noqa: E402
cold, swell, score, app = music.build(N)
M_COLD, M_SWELL, M_SCORE, M_APP = 1.8, 1.6, 0.42, 1.0
# gain staging for the score (dB over film time): the intro piano a little up, the montage and the last phrase up,
# and the last phrase's natural decay held up so its final G chord is still there under the lookback title
pts = [(15.3, 6.5), (22.8, 6.5), (23.0, 5.0), (33.6, 5.0), (33.95, 12.0), (38.9, 12.0), (39.2, 8.0), (41.5, 8.0), (42.5, 10.0), (45.0, 10.0)]
tt = np.arange(N) / SR
gdb = np.interp(tt, [p_[0] for p_ in pts], [p_[1] for p_ in pts])
score = score * (10 ** (gdb / 20))[:, None]
mus = cold * M_COLD + swell * M_SWELL + score * M_SCORE + app * M_APP
L += mus[:, 0]
R += mus[:, 1]

# ---------------- write ----------------
mix = np.stack([L, R], 1)
mix[-int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))[:, None]
peak = np.abs(mix).max()
mix = mix / peak * 0.7
(ROOT / "audio").mkdir(exist_ok=True)
with wave.open(str(ROOT / "audio/mix_raw.wav"), "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix * 32767).astype(np.int16).tobytes())
print("wrote audio/mix_raw.wav", mix.shape[0] / SR, "s", "norm gain dB", round(20 * math.log10(0.7 / peak), 1))
