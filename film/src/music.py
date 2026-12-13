"""The score: the creator's Lyria track "When The Ticking Stops" (G major, piano then bowed strings), fitted to the film.

- 0.45 to 11.0 s: the same track turned against itself (resampled): its piano notes an octave and a tritone down,
  detuned against each other, in a dark room; its string entry slowed to half speed and climbing as the dread grows.
- 11 to 15.3 s: the string entry reversed, swelling into the white flash.
- 15.35 s on: the track itself. Intro piano at the white flash, its own silent breath before the montage, its big
  string entry on "Don't feel like writing?" (23.0 s), then a splice at a phrase edge into its final phrase, whose
  last G-major note lands on the lookback title.
- Stems: a harmonic / percussive split (median-filtered STFT) and band work: a sub bass that follows the track's own
  bass notes, a gentle low shelf, and air (a soft exciter above 6.5 kHz). Written to audio/lyria/stems/.
- App sounds: only on app interactions, and the app's own sounds where it has them (tape deck, chime).

Everything is keyed to film frames (24 fps). Returns stereo float arrays; audio.py mixes them with the cold open's sfx.
"""
import math
import subprocess
import wave

import numpy as np

from common import ROOT

SR = 48000
TRACK = ROOT / "assets/original/music/When_The_Ticking_Stops.mp3"      # cold open (resampled) + the violin
CLOCK = ROOT / "assets/original/music/The_Unwinding_Clock.mp3"         # the peaceful part: solo piano, D major
APP_SOUNDS = ROOT.parent / "assets/sounds"
STEMS = ROOT / "audio/lyria/stems"
OFFSET = 42.55 - 23.0          # track time - film time for the intro and the body (entry 42.55 s -> film 23.0 s)
END_OFFSET = 165.48 - 30.64    # the final phrase: its first note (165.48 s) lands where the next body note would
rng = np.random.default_rng(7)


def fr(frame):
    return int(round(frame / 24 * SR))


def s(sec):
    return int(round(sec * SR))


# ---------------- loading ----------------

_tracks = {}


def track(path=TRACK):
    """A whole track, 48 kHz stereo float32."""
    if path not in _tracks:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ar", str(SR), "-ac", "2", "-f", "f32le", "-"],
                             capture_output=True, check=True).stdout
        _tracks[path] = np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
    return _tracks[path]


def seg(a, b, path=TRACK):
    t = track(path)
    return t[s(a):s(b)].copy()


def app_sound(name):
    """One of the app's own sounds (assets/sounds), mono 48 kHz. The tape files have no 'data' tag: raw PCM from 44."""
    p = APP_SOUNDS / f"{name}.wav"
    if name == "chime":
        with wave.open(str(p)) as w:
            sr, x = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), np.int16)
    else:
        sr, x = 44100, np.frombuffer(p.read_bytes()[44:], np.int16)
    x = x.astype(np.float32) / 32768
    return resample(x, SR / sr)


def resample(x, ratio):
    """Change length by ratio (ratio > 1 = longer). Used as varispeed: pitch moves with it."""
    n = int(len(x) * ratio)
    src = np.arange(n) / ratio
    if x.ndim == 1:
        return np.interp(src, np.arange(len(x)), x).astype(np.float32)
    return np.stack([np.interp(src, np.arange(len(x)), x[:, c]) for c in range(x.shape[1])], 1).astype(np.float32)


def varispeed(x, rates):
    """Play x with a playback rate per output sample (rates: array). Tape speeding up / slowing down."""
    pos = np.cumsum(rates)
    pos = pos[pos < len(x) - 1]
    if x.ndim == 1:
        return np.interp(pos, np.arange(len(x)), x).astype(np.float32)
    return np.stack([np.interp(pos, np.arange(len(x)), x[:, c]) for c in range(2)], 1).astype(np.float32)


# ---------------- filters, reverb ----------------

def shape(x, gain_fn):
    """FFT filter: gain_fn(freqs) -> linear gain."""
    n = len(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    g = gain_fn(f).astype(np.float32)
    if x.ndim == 1:
        return np.fft.irfft(np.fft.rfft(x) * g, n).astype(np.float32)
    return np.stack([np.fft.irfft(np.fft.rfft(x[:, c]) * g, n) for c in range(x.shape[1])], 1).astype(np.float32)


def lp(x, fc, order=4):
    return shape(x, lambda f: 1 / np.sqrt(1 + (f / fc) ** order))


def hp(x, fc, order=4):
    return shape(x, lambda f: 1 / np.sqrt(1 + (fc / np.maximum(f, 1)) ** order))


def bp(x, lo, hi):
    return hp(lp(x, hi), lo)


def low_shelf(x, fc, db):
    k = 10 ** (db / 20) - 1
    return shape(x, lambda f: 1 + k / (1 + (f / fc) ** 2))


def high_shelf(x, fc, db):
    k = 10 ** (db / 20) - 1
    return shape(x, lambda f: 1 + k / (1 + (fc / np.maximum(f, 1)) ** 2))


def fftconv(a, b):
    n = len(a) + len(b) - 1
    m = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(a, m) * np.fft.rfft(b, m), m)[:n].astype(np.float32)


def reverb(x, sec=2.4, dark=4000, wet=0.3, seed=1):
    """A hall made of decaying noise (stereo, decorrelated). Returns dry + wet, longer by the tail."""
    r = np.random.default_rng(seed)
    n = s(sec)
    t = np.arange(n) / SR
    out = []
    mono = x if x.ndim == 1 else None
    for c in range(2):
        ir = r.standard_normal(n).astype(np.float32) * np.exp(-t * 6.9 / sec)
        ir[: s(0.012)] *= np.linspace(0, 1, s(0.012))
        ir = lp(ir, dark, 2)
        ir /= np.sqrt((ir ** 2).sum())
        src = mono if mono is not None else x[:, c]
        out.append(fftconv(src, ir))
    w = np.stack(out, 1) * wet
    dry = np.zeros_like(w)
    dry[: len(x)] = (x[:, None] if x.ndim == 1 else x)
    return dry + w


# ---------------- stems: harmonic / percussive (median-filtered STFT) ----------------

def _stft(x, n=4096, hop=1024):
    w = np.hanning(n).astype(np.float32)
    pad = np.pad(x, (n, n))
    idx = np.arange(0, len(pad) - n, hop)
    return np.fft.rfft(np.stack([pad[i:i + n] * w for i in idx]), axis=1), len(x)


def _istft(X, length, n=4096, hop=1024):
    w = np.hanning(n).astype(np.float32)
    fr_ = np.fft.irfft(X, n, axis=1) * w
    out = np.zeros(len(fr_) * hop + n, np.float32)
    norm = np.zeros_like(out)
    for k, f in enumerate(fr_):
        out[k * hop:k * hop + n] += f
        norm[k * hop:k * hop + n] += w ** 2
    out = out / np.maximum(norm, 1e-6)
    return out[n:n + length]


def _median(a, k, axis):
    pad = [(0, 0), (0, 0)]
    pad[axis] = (k // 2, k // 2)
    v = np.lib.stride_tricks.sliding_window_view(np.pad(a, pad, mode="edge"), k, axis=axis)
    return np.median(v, axis=-1)


def hpss(x, k=17):
    """Harmonic (sustained: bowed strings, held piano) and percussive (hammer and bow attacks) stems, stereo."""
    mono = x.mean(1)
    M, n = _stft(mono)
    P = np.abs(M) ** 2
    H = _median(P, k, 0)
    Pc = _median(P, k, 1)
    mh = H ** 2 / (H ** 2 + Pc ** 2 + 1e-12)
    harm, perc = [], []
    for c in range(2):
        X, _ = _stft(x[:, c])
        harm.append(_istft(X * mh, n))
        perc.append(_istft(X * (1 - mh), n))
    return np.stack(harm, 1), np.stack(perc, 1)


def write_wav(path, x):
    path.parent.mkdir(parents=True, exist_ok=True)
    y = np.clip(x / max(1e-6, np.abs(x).max()) * 0.9, -1, 1)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((y * 32767).astype(np.int16).tobytes())


# ---------------- bass that follows the track's own notes ----------------

BASS = {0: 65.41, 1: 69.30, 2: 73.42, 3: 77.78, 4: 41.20, 5: 43.65, 6: 46.25, 7: 49.00, 8: 51.91, 9: 55.00, 10: 58.27, 11: 61.74}


def follow_bass(x, gain=1.0):
    """A sub an octave or two under the track's own lowest notes (pitch class per 0.25 s from its 60-330 Hz band)."""
    mono = x.mean(1)
    win = s(0.25)
    notes, amps = [], []
    for k in range(0, len(mono), win):
        a = mono[k:k + 4 * win]
        if len(a) < 2048:
            notes.append(notes[-1] if notes else 7); amps.append(0.0); continue
        X = np.abs(np.fft.rfft(a * np.hanning(len(a)))) ** 2
        f = np.fft.rfftfreq(len(a), 1 / SR)
        ok = (f > 60) & (f < 330)
        pc = np.round(12 * np.log2(f[ok] / 261.63)).astype(int) % 12
        c = np.zeros(12)
        np.add.at(c, pc, X[ok])
        best = int(np.argmax(c))
        sure = c[best] > 1.6 * np.sort(c)[-2]
        notes.append(best if sure or not notes else notes[-1])
        amps.append(float(np.sqrt(X[ok].sum() / len(a))))
    # hold a note at least 0.5 s (no flicker), glide 40 ms between notes
    for i in range(1, len(notes) - 1):
        if notes[i] != notes[i - 1] and notes[i] != notes[i + 1]:
            notes[i] = notes[i - 1]
    f_t = np.repeat([BASS[n] for n in notes], win)[:len(mono)]
    f_t = np.convolve(f_t, np.ones(s(0.04)) / s(0.04), "same")
    a_t = np.repeat(amps, win)[:len(mono)]
    a_t = np.convolve(a_t, np.ones(s(0.3)) / s(0.3), "same")
    a_t /= max(1e-6, np.percentile(a_t, 95))
    ph = 2 * np.pi * np.cumsum(f_t) / SR
    sub = (np.sin(ph) + 0.28 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)) * np.clip(a_t, 0, 1.2) * gain
    return np.stack([sub, sub], 1).astype(np.float32)


def air(x, gain=0.5):
    """Treble the track lacks: saturate its 2.5-6 kHz band and keep only the new harmonics above 6.5 kHz."""
    band = bp(x, 2500, 6000)
    sat = np.tanh(band * 6) / 6
    return hp(sat, 6500) * gain


def freeze(src, sec, grain=0.35, seed=12):
    """Hold a sound: overlap-add Hann grains taken at random from src (stereo). Same notes, no attacks."""
    r = np.random.default_rng(seed)
    g = s(grain)
    w = np.hanning(g).astype(np.float32)[:, None]
    out = np.zeros((s(sec) + g, 2), np.float32)
    hop = g // 4
    for k in range(0, s(sec), hop):
        a = int(r.integers(0, len(src) - g))
        out[k:k + g] += src[a:a + g] * w
    return out[:s(sec)] / 2.0


# ---------------- the cold open, made from the track ----------------

def place(out, x, at, gain=1.0):
    a = max(0, at)
    y = x[a - at:]
    b = min(len(out), a + len(y))
    if y.ndim == 1:
        y = np.stack([y, y], 1)
    out[a:b] += y[:b - a] * gain


def fade(x, fin=0.01, fout=0.05):
    x = x.copy()
    a, b = s(fin), s(fout)
    if a:
        x[:a] *= np.linspace(0, 1, a)[:, None] if x.ndim == 2 else np.linspace(0, 1, a)
    if b:
        x[-b:] *= np.linspace(1, 0, b)[:, None] if x.ndim == 2 else np.linspace(1, 0, b)
    return x


def cold_open(n_total, harm_intro, harm_entry):
    """0.45-11 s: the theme turned against itself."""
    out = np.zeros((n_total, 2), np.float32)
    # one of its piano notes (track 1.96-2.75 s), as a sampler: an octave down, and a tritone above that, detuned
    note = fade(harm_intro[s(1.94):s(3.9)].mean(1), 0.005, 0.4)
    low = resample(note, 2.0 * 2 ** (0.12 / 12))            # an octave down, a little flat
    tri = resample(note, 2.0 / 2 ** (6 / 12) * 2 ** (-0.18 / 12))   # the tritone, sharp: they beat against each other
    knocks = [(0.95, -0.5), (2.35, 0.4), (3.25, -0.2), (3.85, 0.3), (4.3, 0.0)]
    dry = np.zeros((s(5.2), 2), np.float32)
    for t, pan in knocks:
        g = (math.cos((pan + 1) * math.pi / 4), math.sin((pan + 1) * math.pi / 4))
        for x, gg in ((low, 1.0), (tri, 0.55)):
            y = lp(x, 2200)
            a = s(t)
            b = min(len(dry), a + len(y))
            dry[a:b, 0] += y[:b - a] * gg * g[0]
            dry[a:b, 1] += y[:b - a] * gg * g[1]
    wet = reverb(dry, 3.2, 2500, 0.8, 3)
    place(out, wet, 0, 1.0)
    # the string entry, slowed and climbing: a cluster made of the theme itself, louder and louder, cut dead
    src = harm_entry[s(0.2):s(5.0)]
    n = s(4.75 - 1.6)
    t = np.linspace(0, 1, n)
    for semi, g, pan in ((0, 1.0, -0.4), (1, 0.7, 0.4), (6, 0.45, 0.0)):
        rate = 0.5 * 2 ** ((semi + 2.2 * t ** 1.6) / 12)
        y = varispeed(src, rate)
        y = lp(y, 2600)
        e = (np.linspace(0, 1, len(y)) ** 2.4)[:, None]
        y = y * e
        y = y * np.array([math.cos((pan + 1) * math.pi / 4), math.sin((pan + 1) * math.pi / 4)]) * 1.4
        place(out, y, s(1.6), g)
    out[s(4.75):s(5.0)] = 0                                    # the hush before the laptop
    # after the scare: the entry at half speed, dark, trembling, speeding up with the heartbeat until the cut
    src = np.concatenate([harm_entry, harm_entry[::-1]], 0)
    n = s(11.0 - 5.2)
    t = np.linspace(0, 1, n)
    for semi, g in ((0, 1.0), (0.35, 0.6), (-12, 0.5)):
        rate = 0.5 * 2 ** ((semi + 4.0 * t ** 2) / 12)
        y = varispeed(src, rate)[:n]
        y = lp(y, 1500)
        trem = 0.65 + 0.35 * np.sin(2 * np.pi * np.cumsum(1.2 + 6.0 * t[:len(y)] ** 2) / SR)
        y = y * trem[:, None] * (0.35 + 0.65 * t[:len(y)] ** 1.5)[:, None]
        place(out, y, s(5.2), g)
    # the clock: its piano note, reversed, sucked into the cut to black
    rv = reverb(low, 2.0, 3000, 0.9, 5)[::-1].copy()
    rv = rv[-s(1.6):]
    place(out, rv, s(11.0) - len(rv), 0.8)
    out[s(11.0):] = 0
    out[: s(0.45)] = 0                                          # the jump scare owns its own frames
    return out


def swell_into_white(n_total, harm_entry=None):
    """11.7-15.33 s: "The Unwinding Clock" winds down. Its own ticks (track 13.3-14.9 s) slow and sink like a clock
    running down, then its first piano chord, reversed, breathes in towards the white flash."""
    out = np.zeros((n_total, 2), np.float32)
    ticks = seg(13.3, 14.95, CLOCK)
    rates = np.linspace(1.0, 0.55, s(2.6))                   # slower and lower: the loop letting go
    wound = varispeed(ticks, rates)
    wound = fade(wound, 0.01, 0.3)
    wound = reverb(wound, 1.8, 5000, 0.35, 21)
    place(out, wound, s(11.75), 1.0)
    chord = fade(seg(16.85, 19.6, CLOCK), 0.01, 0.8)
    rv = reverb(chord, 2.4, 6000, 0.6, 22)[::-1].copy()
    rv = rv[-s(2.2):] * (np.linspace(0, 1, s(2.2)) ** 2.2)[:, None]
    place(out, rv, s(15.33) - len(rv), 1.0)
    out[s(15.33):] = 0
    return out


A_OFF = 16.87 - 15.35          # clock track time - film time: its first piano chord on the white flash
B_OFF = 64.96 - 23.0           # its fuller middle: a phrase starts on "Don't feel like writing?"
C_OFF = 168.59 - 39.30         # its last chord lands as "It might not change your life." appears


def sweeten(x, air_gain=0.55, low_db=2.5, high_db=3.0):
    """The track has nothing above ~4 kHz: add air from its own upper notes, open the top, warm the bottom."""
    y = x + air(x, air_gain)
    y = low_shelf(y, 150, low_db)
    return high_shelf(y, 6000, high_db)


def xfade_place(out, x, at, fin, fout):
    place(out, fade(x, fin, fout), at)


def score(n_total):
    """After the white flash: "The Unwinding Clock" (solo piano), re-cut to the film; the earlier track's violin,
    moved down a fourth into D, only under the final text; a held D-major string chord under the title."""
    out = np.zeros((n_total, 2), np.float32)
    # A: its gentle opening, film 15.30-22.95 (the letter, the seal, "See you on December 11, 2027")
    a0, a1 = 16.82, 24.47
    xfade_place(out, sweeten(seg(a0, a1, CLOCK)) * 10 ** (4 / 20), s(a0 - A_OFF), 0.03, 0.25)
    # B: its fuller middle, film 22.85-33.86 (the montage, the music, the sunset): an equal-power join with A
    b0, b1 = 64.81, 75.82
    xfade_place(out, sweeten(seg(b0, b1, CLOCK)), s(b0 - B_OFF), 0.15, 0.3)
    # C: its closing phrases from 163.0 s, film 33.71 on; its last chord (168.59 s) at 39.30, ringing under the text
    c0, c1 = 163.0, 176.6
    end = sweeten(seg(c0, c1, CLOCK))
    xfade_place(out, end * 10 ** (2 / 20), s(c0 - C_OFF), 0.3, 0.4)
    # the violin (the earlier track's string entry, harmonic stem), resampled down 5 semitones: G into D, slower
    h, _ = hpss(seg(42.40, 46.1))
    vio = resample(h, 2 ** (5 / 12))
    vio = sweeten(vio, 0.5, 1.5, 2.0)
    vio = fade(vio, 0.35, 0.9)
    write_wav(STEMS / "violin_in_D.wav", vio)
    place(out, vio, s(39.35), 0.9)
    # a held D-major string chord: the earlier track's last G chord, frozen and moved down into D
    h2, _ = hpss(seg(171.8, 174.0))
    fz = resample(freeze(h2[s(0.4):s(1.8)], 2.6), 2 ** (5 / 12))
    fz = fade(lp(fz, 6000), 0.8, 1.1)
    fz = reverb(fz, 2.2, 5000, 0.25, 11)[: len(fz)]
    write_wav(STEMS / "strings_chord_in_D.wav", fz)
    place(out, fz, s(41.4), 1.4)
    out[s(44.95):] = 0
    return out


# ---------------- app interaction sounds (only where the app is on screen) ----------------

def paper(sec, lo=900, hi=6000, seed=0):
    r = np.random.default_rng(seed)
    x = bp(r.standard_normal(s(sec)).astype(np.float32), lo, hi)
    t = np.linspace(0, 1, len(x))
    return x * np.sin(np.pi * t) ** 1.5 * (0.6 + 0.4 * r.random(len(x)) ** 0.1)


def thud(freq=110, sec=0.16, decay=26):
    t = np.arange(s(sec)) / SR
    return (np.sin(2 * np.pi * freq * t * (1 + 0.4 * np.exp(-t * 50))) * np.exp(-t * decay)).astype(np.float32)


def tap(freq=1400):
    t = np.arange(s(0.03)) / SR
    return lp((np.sin(2 * np.pi * freq * t) * np.exp(-t * 260)).astype(np.float32), 3500) * 0.8


def crackle(sec, density=60, seed=4):
    r = np.random.default_rng(seed)
    x = np.zeros(s(sec), np.float32)
    for k in r.integers(0, len(x) - 50, int(sec * density)):
        x[k:k + 40] += r.standard_normal(40).astype(np.float32) * np.exp(-np.arange(40) / 6) * r.uniform(0.2, 1)
    return bp(x, 900, 7000)


def app_sounds(n_total):
    out = np.zeros((n_total, 2), np.float32)

    def put(x, frame, gain, pan=0.0, sec=None):
        y = x * gain
        g = (math.cos((pan + 1) * math.pi / 4), math.sin((pan + 1) * math.pi / 4))
        a = fr(frame) if sec is None else s(sec)
        b = min(n_total, a + len(y))
        out[a:b, 0] += y[:b - a] * g[0]
        out[a:b, 1] += y[:b - a] * g[1]

    # the letter: the "when should it open?" sheet slides up (492), Seal it tapped (516), the paper folds (517-520),
    # the envelope drops away (521) and the wax seal is pressed (523)
    put(paper(0.32, 600, 3500, 1), 491, 0.15, 0.1)
    put(tap(1300), 516, 0.14, 0.2)
    put(paper(0.12, 1200, 7000, 2), 517, 0.08, -0.1)
    put(paper(0.14, 1000, 6000, 3), 519, 0.075, 0.1)
    put(thud(95, 0.3, 14), 523, 0.28)
    put(lp(paper(0.06, 400, 2500, 4), 2500), 523, 0.15)
    # the polaroid turns over (604-608) and lands (609)
    put(paper(0.2, 1500, 8000, 5), 604, 0.25, -0.3)
    put(thud(180, 0.08, 40), 609, 0.5, -0.2)
    # the cassette rises (625-630) and drops into the deck (631): the app's own tape deck sounds
    clunk = app_sound("tape-clunk")
    start = app_sound("tape-start")
    hiss = app_sound("tape-hiss")
    put(clunk, 631, 0.85, 0.15)
    put(start * np.linspace(1, 0.4, len(start)), 633, 0.35, 0.15)
    h = hiss[: s(0.65)]
    h = h * np.linspace(1, 0, len(h)) ** 0.7
    put(h, 645, 0.12, 0.15)
    # the chat: picking the bubbles (654), then "Added to today's memory" (673): the app's own chime, moved to G major
    put(tap(1500), 654, 0.18, 0.3)
    chime = resample(app_sound("chime"), 2 ** (5 / 12))
    put(lp(chime, 6000) * np.linspace(1, 0.6, len(chime)), 673, 0.8, 0.3)
    # the song: picked (690), the record slides out in the chat (701): needle down and a little crackle
    put(tap(1200), 690, 0.18, 0.3)
    put(thud(70, 0.22, 18), 701, 0.5, 0.3)
    cr = crackle(0.62) * np.linspace(1, 0, s(0.62)) ** 0.8
    put(cr, 702, 0.7, 0.3)
    # memories together: the chat crumbles to dust (773-779), the memory cards fall in and land (782)
    dust = crackle(0.5, 2200, 8) * np.sin(np.linspace(0, np.pi, s(0.5))) ** 1.2
    dust = hp(dust, 3000)
    put(dust, 773, 0.6, 0.35)
    put(paper(0.22, 700, 4500, 9), 778, 0.08, 0.0)
    put(thud(140, 0.12, 30), 782, 0.45)
    put(paper(0.05, 500, 3000, 10), 782, 0.10)
    # the score is a dark, close piano: keep the touches in its room (no bright top that would stick out)
    return lp(out, 6000, 2)


def build(n_total):
    """(cold open from the theme, swell, score, app sounds) as stereo arrays n_total long."""
    harm_intro, _ = hpss(seg(0, 12.0))
    harm_entry, _ = hpss(seg(42.45, 48.5))
    write_wav(STEMS / "intro_harmonic.wav", harm_intro)
    return cold_open(n_total, harm_intro, harm_entry), swell_into_white(n_total, harm_entry), score(n_total), app_sounds(n_total)
