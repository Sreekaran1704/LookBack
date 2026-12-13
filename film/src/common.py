"""Shared render helpers: canvas, palette, fonts, compositing and the ffmpeg frame pipe."""
import os
import subprocess
from functools import lru_cache
from pathlib import Path

os.environ.setdefault("DYLD_FALLBACK_LIBRARY_PATH", "/opt/homebrew/lib")
import cairocffi as cairo  # noqa: E402
import cv2  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
W, H, FPS = 1920, 1080, 24
OPEN_W = 1440                   # 4:3 active image in the opening
OPEN_X = (W - OPEN_W) // 2      # 240 px pillarbox each side

# palette (creative bible), as RGB 0-255
NEAR_BLACK = (0x08, 0x0B, 0x10)
CHARCOAL = (0x20, 0x28, 0x33)
BLUE_SHADOW = (0x30, 0x46, 0x57)
LAPTOP_GLOW = (0x83, 0xB7, 0xD0)
CREAM = (0xFA, 0xF2, 0xE0)   # warm cream, not grey
INK = (0x30, 0x2B, 0x25)
MEADOW = (0x75, 0x96, 0x53)

FONTS = ROOT / "assets/fonts"
HAND = FONTS / "Caveat_700Bold.ttf"
HAND_SEMI = FONTS / "Caveat_600SemiBold.ttf"
SERIF = FONTS / "CormorantGaramond_600SemiBold.ttf"
SERIF_MED = FONTS / "CormorantGaramond_500Medium.ttf"
SERIF_IT = FONTS / "CormorantGaramond_600SemiBold_Italic.ttf"


def ease(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def ease_out(t):
    t = min(1.0, max(0.0, t))
    return 1 - (1 - t) ** 3


def lerp(a, b, t):
    return a + (b - a) * t


def mix(c1, c2, t):
    return tuple(int(round(lerp(a, b, t))) for a, b in zip(c1, c2))


def rgb01(c):
    return tuple(v / 255.0 for v in c)


# ---------- cairo <-> numpy (RGB float/uint8) ----------

def surface(w=W, h=H):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h)
    return s, cairo.Context(s)


def surf_to_rgba(s):
    """cairo ARGB32 premultiplied -> straight RGBA uint8 array."""
    s.flush()
    a = np.ndarray((s.get_height(), s.get_width(), 4), np.uint8, s.get_data(), strides=(s.get_stride(), 4, 1)).copy()
    bgra = a.astype(np.float32)
    al = bgra[..., 3:4] / 255.0
    rgb = np.where(al > 0, bgra[..., :3] / np.maximum(al, 1e-6), 0)[..., ::-1]
    return np.dstack([np.clip(rgb, 0, 255), bgra[..., 3:4]]).astype(np.uint8)


def over(dst, rgba, x=0, y=0, opacity=1.0):
    """Composite straight RGBA onto RGB float32 dst at (x, y), clipped. In place."""
    h, w = rgba.shape[:2]
    H_, W_ = dst.shape[:2]
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W_, x + w), min(H_, y + h)
    if x0 >= x1 or y0 >= y1:
        return dst
    src = rgba[y0 - y:y1 - y, x0 - x:x1 - x].astype(np.float32)
    a = src[..., 3:4] / 255.0 * opacity
    dst[y0:y1, x0:x1] = dst[y0:y1, x0:x1] * (1 - a) + src[..., :3] * a
    return dst


def solid(color, w=W, h=H):
    f = np.empty((h, w, 3), np.float32)
    f[:] = color
    return f


# ---------- text (PIL, so the OFL ttf files load directly) ----------

@lru_cache(maxsize=64)
def font(path, size):
    return ImageFont.truetype(str(path), size)


def text_rgba(txt, path=HAND, size=60, color=CREAM, stroke=0, stroke_color=NEAR_BLACK, spacing=0):
    f = font(path, size)
    d = ImageDraw.Draw(Image.new("L", (1, 1)))
    l, t, r, b = d.multiline_textbbox((0, 0), txt, font=f, stroke_width=stroke, spacing=spacing, align="center")
    pad = 12 + stroke
    im = Image.new("RGBA", (int(r - l + 2 * pad), int(b - t + 2 * pad)), (0, 0, 0, 0))
    ImageDraw.Draw(im).multiline_text((pad - l, pad - t), txt, font=f, fill=color + (255,), stroke_width=stroke,
                                      stroke_fill=stroke_color + (255,), spacing=spacing, align="center")
    return np.array(im)


def put_text(dst, txt, cx, cy, opacity=1.0, **kw):
    """Draw text centred on (cx, cy)."""
    r = text_rgba(txt, **kw)
    over(dst, r, int(cx - r.shape[1] / 2), int(cy - r.shape[0] / 2), opacity)
    return r.shape[1], r.shape[0]


# ---------- grain, vignette ----------

_rng = np.random.default_rng(7)
_GRAIN = [(_rng.standard_normal((H // 2, W // 2)).astype(np.float32)) for _ in range(6)]


def grain(dst, frame, amount=6.0):
    g = cv2.resize(_GRAIN[frame % len(_GRAIN)], (dst.shape[1], dst.shape[0]), interpolation=cv2.INTER_NEAREST)
    dst += g[..., None] * amount
    return dst


@lru_cache(maxsize=8)
def vignette_mask(w, h, strength=0.45):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.sqrt(((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2)
    return (1 - strength * np.clip(r - 0.35, 0, 1) ** 1.6)[..., None]


def vignette(dst, strength=0.45):
    dst *= vignette_mask(dst.shape[1], dst.shape[0], strength)
    return dst


def pillarbox(active):
    """Place a 1440x1080 active image in the 1920x1080 master with black bars."""
    f = solid((0, 0, 0))
    f[:, OPEN_X:OPEN_X + OPEN_W] = active
    return f


# ---------- writer ----------

class Writer:
    """Pipe RGB frames into one H.264 shot file. Renames from .part only on success."""

    def __init__(self, path, preset="veryfast", crf=18):
        self.path = Path(path)
        self.tmp = self.path.with_suffix(".part.mp4")
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.n = 0
        self.p = subprocess.Popen(
            ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
             "-i", "-", "-c:v", "libx264", "-preset", preset, "-crf", str(crf), "-pix_fmt", "yuv420p",
             "-r", str(FPS), "-video_track_timescale", "12288", str(self.tmp)], stdin=subprocess.PIPE)

    def write(self, frame):
        assert frame.shape == (H, W, 3), frame.shape
        self.p.stdin.write(np.clip(frame, 0, 255).astype(np.uint8).tobytes())
        self.n += 1

    def close(self):
        self.p.stdin.close()
        if self.p.wait() != 0:
            raise RuntimeError(f"ffmpeg failed for {self.path}")
        self.tmp.rename(self.path)
        return self.n
