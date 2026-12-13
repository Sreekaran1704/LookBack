"""The cold open's dread (0:00 to 0:11): a failing-tape look laid over the picture, never over the lettering.

Everything is seeded by the film frame, so a rebuild is identical. Light only ever dips dark (no bright strobing):
the one bright flash in the film is the laptop's 2-frame flare, under 3 flashes a second.
"""
import math

import cv2
import numpy as np


def _r(n, salt=0):
    """A stable pseudo-random number 0..1 for frame n."""
    return (math.sin(n * 12.9898 + salt * 78.233) * 43758.5453) % 1.0


def push(f, k, cx=0.5, cy=0.45, dx=0.0, dy=0.0):
    """Zoom in by k (0.06 = 6%) around (cx, cy), plus a small shake in px. Same size out."""
    h, w = f.shape[:2]
    s = 1.0 + k
    m = np.float32([[s, 0, (1 - s) * cx * w + dx], [0, s, (1 - s) * cy * h + dy]])
    return cv2.warpAffine(f, m, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def shake(n, amount):
    return (amount * (_r(n, 1) - 0.5) * 2, amount * (_r(n, 2) - 0.5) * 2)


def dread(f, n, intensity=1.0, cut=False):
    """Grade + flicker + RGB split + tape tears + scanlines on an float RGB frame (any width). Returns a new frame."""
    f = f.astype(np.float32)
    # cold, drained colour: pull towards grey, push shadows to a sick cyan-green, crush the blacks
    grey = f.mean(axis=2, keepdims=True)
    f = grey + (f - grey) * 0.45
    f = f * np.array([0.86, 0.98, 1.0], np.float32) + np.array([0, 4, 6], np.float32)
    f = np.clip((f - 6) * 1.08, 0, 255)
    # flicker: the light sags now and then (dark dips only)
    r = _r(n, 3)
    if r < 0.10 * intensity:
        f *= 0.45
    elif r < 0.22 * intensity:
        f *= 0.78
    # RGB split, bigger on a cut and in random spikes
    k = 1.5 * intensity + (7 if cut else 0) + (6 * intensity if _r(n, 4) < 0.08 else 0)
    if k >= 1:
        s = int(round(k))
        f[..., 0] = np.roll(f[..., 0], s, axis=1)
        f[..., 2] = np.roll(f[..., 2], -s, axis=1)
    # tape tears: a band of rows slides sideways for a frame
    h, w = f.shape[:2]
    tears = (1 if _r(n, 5) < 0.18 * intensity else 0) + (2 if cut else 0)
    for t in range(tears):
        y0 = int(_r(n, 10 + t) * (h - 80))
        bh = int(12 + _r(n, 20 + t) * 70)
        off = int((_r(n, 30 + t) - 0.5) * 120 * intensity)
        f[y0:y0 + bh] = np.roll(f[y0:y0 + bh], off, axis=1) * 0.9 + 18
    # scanlines and a heavier vignette
    f[::3] *= 0.9
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
    f *= np.clip(1.15 - 0.55 * d ** 1.6, 0.2, 1)[..., None]
    return np.clip(f, 0, 255)
