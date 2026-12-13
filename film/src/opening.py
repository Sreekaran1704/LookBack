"""Opening: S01 (black, V1 lines) and S02 = pilot B (144 frames, expression-sheet poses in a locked room).

Also renders pilot A (the Gemini clip trimmed to the frames that pass the gates) for the A/B score.
Usage: python src/opening.py [--clean]   (--clean: no on-screen lines)
"""
import math
import sys
from functools import lru_cache

import cv2
import numpy as np

from scenes import lines_on  # noqa: E402  (one list of lines for the whole film)
from horror import dread, push, shake
from common import (BLUE_SHADOW, CHARCOAL, CREAM, FPS, H, LAPTOP_GLOW, NEAR_BLACK, OPEN_W, ROOT, Writer, ease,
                    grain, lerp, over, pillarbox, put_text, rgb01, solid, surface, surf_to_rgba, vignette, HAND)

AW = OPEN_W           # active width 1440
SCALE = 2.1           # one shared scale for every pose (proportions never drift)
DESK_Y = 820          # locked desk top in the active frame
CLEAN = "--clean" in sys.argv

# desk line (or laptop foot) in each pose's own pixels, measured in src/cutouts.py review
DESK_LINE = {"typing": 337, "lean": 291, "stare": 346, "grin": 346, "frantic": 325, "headdown": 215}
X_SHIFT = {"typing": 0, "lean": 40, "stare": 0, "grin": 0, "frantic": 10, "headdown": 0, "upside": -30}
# where the laptop screen light comes from, as a fraction of the pose box (x, y)
GLOW_AT = {"typing": (0.62, 0.62), "lean": (0.55, 0.45), "stare": (0.5, 0.72), "grin": (0.5, 0.72),
           "frantic": (0.6, 0.6), "headdown": (0.7, 0.4), "upside": (0.75, 0.2)}

# pilot beats (frame ranges inside the 144-frame pilot)
BEATS = [("ignite", 0, 8), ("typing", 8, 24), ("lean", 24, 38), ("stare", 38, 50), ("grin", 50, 62),
         ("frantic", 62, 72), ("upside", 72, 84), ("stare", 84, 90), ("grin", 90, 96)]   # cuts get faster


@lru_cache(maxsize=1)
def room():
    """Dark bedroom, drawn once: wall, window, shelf, pinned papers, bed edge. Cool, low contrast."""
    s, c = surface(AW, H)
    g = __import__("cairocffi").LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, *rgb01((14, 19, 27)))
    g.add_color_stop_rgb(1, *rgb01(CHARCOAL))
    c.set_source(g); c.paint()
    # window, top left, night blue with a soft moon glow
    c.set_source_rgb(*rgb01((22, 34, 46))); c.rectangle(120, 120, 250, 300); c.fill()
    c.set_source_rgb(*rgb01(BLUE_SHADOW)); c.set_line_width(10); c.rectangle(120, 120, 250, 300); c.stroke()
    c.move_to(245, 120); c.line_to(245, 420); c.move_to(120, 270); c.line_to(370, 270); c.set_line_width(6); c.stroke()
    # shelf with a few books, top right
    c.set_source_rgb(*rgb01((40, 52, 64))); c.rectangle(1010, 230, 330, 14); c.fill()
    for i, (w, h, col) in enumerate([(26, 70, (46, 60, 74)), (20, 82, (38, 50, 62)), (30, 64, (52, 66, 80)),
                                     (22, 76, (42, 54, 68))]):
        x = 1040 + sum(v[0] + 6 for v in [(26,), (20,), (30,), (22,)][:i])
        c.set_source_rgb(*rgb01(col)); c.rectangle(x, 230 - h, w, h); c.fill()
    # pinned papers (job applications) on the wall, blank: no generated text
    for (x, y, r) in [(470, 150, -0.05), (560, 190, 0.04), (900, 140, 0.06), (1180, 320, -0.04)]:
        c.save(); c.translate(x, y); c.rotate(r)
        c.set_source_rgb(*rgb01((44, 56, 68))); c.rectangle(0, 0, 70, 92); c.fill()
        c.set_source_rgb(*rgb01((34, 44, 56))); c.set_line_width(3)
        for k in range(4):
            c.move_to(10, 20 + k * 16); c.line_to(60 - (k == 3) * 20, 20 + k * 16); c.stroke()
        c.restore()
    # bed edge, bottom left
    c.set_source_rgb(*rgb01((26, 34, 44))); c.rectangle(0, 700, 260, 380); c.fill()
    c.set_source_rgb(*rgb01((32, 42, 54))); c.rectangle(0, 690, 280, 40); c.fill()
    # floor
    c.set_source_rgb(*rgb01((16, 20, 27))); c.rectangle(0, 1000, AW, 80); c.fill()
    return surf_to_rgba(s)[..., :3].astype(np.float32)


@lru_cache(maxsize=1)
def desk():
    s, c = surface(AW, H - DESK_Y)
    c.set_source_rgb(*rgb01((24, 26, 30))); c.rectangle(0, 0, AW, H); c.fill()
    c.set_source_rgb(*rgb01((40, 52, 64))); c.rectangle(0, 0, AW, 10); c.fill()        # lit front edge
    c.set_source_rgb(*rgb01((14, 16, 20))); c.rectangle(0, 10, AW, 6); c.fill()
    return surf_to_rgba(s)


@lru_cache(maxsize=16)
def pose(name):
    """Scaled, night-graded pose: cool ambient plus laptop key light. Returns RGBA float32."""
    a = cv2.imread(str(ROOT / f"assets/derived/poses/{name}.png"), cv2.IMREAD_UNCHANGED)
    a = cv2.cvtColor(a, cv2.COLOR_BGRA2RGBA).astype(np.float32)
    h, w = a.shape[:2]
    # decontaminate: edge pixels take the colour of the solid interior next to them (no cream fringe)
    solid_m = (cv2.erode((a[..., 3] > 250).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0).astype(np.float32)
    num = cv2.GaussianBlur(a[..., :3] * solid_m[..., None], (0, 0), 2.0)
    den = cv2.GaussianBlur(solid_m, (0, 0), 2.0)[..., None]
    edge = (solid_m == 0)[..., None]
    a[..., :3] = np.where(edge & (den > 1e-3), num / np.maximum(den, 1e-3), a[..., :3])
    # premultiplied upscale, then a light unsharp on colour only
    al = a[..., 3:4] / 255.0
    pm = np.dstack([a[..., :3] * al, a[..., 3:4]])
    pm = cv2.resize(pm, (round(w * SCALE), round(h * SCALE)), interpolation=cv2.INTER_CUBIC)
    al = np.clip(pm[..., 3:4], 0, 255)
    rgb = np.clip(pm[..., :3] / np.maximum(al / 255.0, 1e-3), 0, 255)
    blur = cv2.GaussianBlur(rgb, (0, 0), 1.2)
    rgb = np.clip(rgb + (rgb - blur) * 0.5, 0, 255)
    hh, ww = rgb.shape[:2]
    gx, gy = GLOW_AT[name]
    y, x = np.mgrid[0:hh, 0:ww].astype(np.float32)
    d = np.sqrt(((x - gx * ww) / (0.55 * ww)) ** 2 + ((y - gy * hh) / (0.6 * hh)) ** 2)
    key = np.clip(1 - d, 0, 1)[..., None] ** 1.4
    ambient = rgb * np.array([0.34, 0.42, 0.58], np.float32)
    lit = rgb * np.array([0.62, 0.80, 0.98], np.float32) + np.array(LAPTOP_GLOW, np.float32) * 0.10
    out = ambient * (1 - key) + lit * key
    return np.dstack([np.clip(out, 0, 255), al])


def place(name):
    p = pose(name)
    ph, pw = p.shape[:2]
    x = (AW - pw) // 2 + X_SHIFT.get(name, 0)
    if name == "upside":
        y = 1040 - round(341 * SCALE)
    else:
        y = DESK_Y - round(DESK_LINE[name] * SCALE)
    return p, x, y


def put_pose(dst, name, dx=0.0, dy=0.0):
    p, x, y = place(name)
    ix, iy = int(math.floor(x + dx)), int(math.floor(y + dy))
    fx, fy = (x + dx) - ix, (y + dy) - iy
    if fx or fy:   # sub-pixel move so the breathing bob doesn't step
        M = np.float32([[1, 0, fx], [0, 1, fy]])
        p = cv2.warpAffine(p, M, (p.shape[1] + 1, p.shape[0] + 1), flags=cv2.INTER_LINEAR)
    over(dst, p.astype(np.uint8) if p.dtype != np.uint8 else p, ix, iy)


@lru_cache(maxsize=4)
def glow_layer(cx, cy, rx, ry, color=LAPTOP_GLOW):
    y, x = np.mgrid[0:H, 0:AW].astype(np.float32)
    d = np.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2)
    return (np.clip(1 - d, 0, 1) ** 2)[..., None] * np.array(color, np.float32)


def pilot_frame(i):
    """Frame i (0..143) of pilot B, active 1440x1080 float RGB."""
    beat = next(b for b in BEATS if b[1] <= i < b[2])
    name, b0, b1 = beat
    t = (i - b0) / FPS
    if name == "black":
        return solid(NEAR_BLACK, AW, H)
    f = room().copy()
    if name == "ignite":
        # the jump scare: black, the laptop flares on (one bright frame pair), then the room settles under its light
        if i == 0:
            return solid((0, 0, 0), AW, H)
        put_pose(f, "typing")
        over(f, desk(), 0, DESK_Y)
        f += glow_layer(740, 560, 620, 460) * 0.22
        if i <= 2:
            flare = glow_layer(760, 600, 900, 700, (235, 245, 255)) * 1.4
            f = f * 0.5 + flare
        else:
            f *= 0.75 + 0.25 * ease((i - 2) / 5)
        return grain(vignette(f), i, 5)
    bob = 1.6 * math.sin(2 * math.pi * t / 2.2)
    dx = dy = 0.0
    if name == "lean":
        dx, dy = 8 * ease(t / 1.0), 6 * ease(t / 1.0)            # leans in a little more
    elif name == "frantic":
        dx = 2.0 * (1 if (i // 2) % 2 else -1)                    # comic tremble at 12 fps
    elif name == "grin":
        bob *= 0.3                                                 # holding the forced smile
    if name == "upside":
        f[1000:] = (16, 20, 27)
    # screen light spills on the wall behind him; the lid backs stay dark (screens face him)
    flick = 0.22 + 0.03 * math.sin(i * 1.7) + (0.06 if name == "frantic" else 0)
    gx, gy = {"lean": (820, 560), "upside": (1000, 520)}.get(name, (740, 560))
    f += glow_layer(gx, gy, 620, 460) * flick
    put_pose(f, name, dx, dy + bob)
    if name != "upside":
        over(f, desk(), 0, DESK_Y)
    return grain(vignette(f), i, 5)


# ---------- S01: black, a recorder's static, the first lines ----------

SCARE_N = 15          # frames 0-14: the opening jump scare, then black


@lru_cache(maxsize=2)
def _face_room(name):
    f = room().copy()
    put_pose(f, name)
    over(f, desk(), 0, DESK_Y)
    return f


def scare_frame(i):
    """The hit that opens the film: his face, slammed into extreme close-up, lit hard from below, shaking."""
    if i >= 11:
        return solid((0, 0, 0), AW, H)                # cut dead to black (frames 11-14)
    name = "grin" if i < 6 else "stare"
    j = i if i < 6 else i - 6
    f = _face_room(name).copy()
    # harsh light from below, cold, the face blown out where it's lit
    yy = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    f = f * (0.6 + 2.4 * yy ** 1.4) * np.array([0.85, 1.0, 1.12], np.float32)
    burst = 1.0 if j == 0 else 0.0                    # one white burst at each slam (2 in all)
    f = f * (1 - 0.55 * burst) + 255 * 0.55 * burst
    # the rush: from 3.4x to 4.6x on his eyes, violent shake
    k = 2.4 + 1.2 * ease(j / 5) + (0.4 if j == 0 else 0)
    dx, dy = shake(i * 7 + 3, 60 if j < 2 else 26)
    f = push(f, k, 750 / AW, 290 / H, dx, dy)
    return dread(np.clip(f, 0, 255), i + 900, 2.2, cut=True)


def s01_frame(i):
    """The jump scare, then black, a recorder's REC dot; twice the dark room flickers into view with him there."""
    if i < SCARE_N:
        f = pillarbox(scare_frame(i))
        return grain(f, i, 10)
    if i >= 114:                                      # the hush before the scare: nothing at all
        return solid((0, 0, 0))
    act = solid((0, 0, 0), AW, H)
    glimpse = {46: 0.14, 47: 0.24, 48: 0.08, 92: 0.16, 93: 0.28, 94: 0.10}.get(i)
    if glimpse:
        room_f = room().copy()
        put_pose(room_f, "stare")
        over(room_f, desk(), 0, DESK_Y)
        act = room_f * glimpse
    act = dread(act, i, 0.8)
    f = pillarbox(act)
    if i >= 4 and (i // 12) % 2 == 0:                 # tiny REC dot, the voice-recorder framing of V1
        cv2.circle(f, (OPEN_X_ + 70, 80), 9, (150, 40, 40), -1, cv2.LINE_AA)
    lines_on(f, i, True, (960, 540))
    return grain(f, i, 6)


def scared(i):
    """Pilot frame i with the dread on it: a slow creep towards his face, a camera that won't hold still."""
    f = pilot_frame(i)
    name, b0, b1 = next(b for b in BEATS if b[1] <= i < b[2])
    p = (i - b0) / max(1, b1 - b0 - 1)
    if name == "ignite":
        k = 0.16 * (1 - ease(min(1.0, (i - 1) / 6))) if i >= 1 else 0.0   # the punch as it flares
        dx, dy = shake(i, 16 if 1 <= i <= 5 else 3)
    elif name in ("stare", "grin"):
        k = 0.03 + 0.09 * ease(p)                                          # creeping in on the face
        dx, dy = shake(i, 2.5)
    else:
        k = 0.02 + 0.03 * p
        dx, dy = shake(i, 9 if name == "frantic" else 3)
    f = push(f, k, 0.5, 0.4, dx, dy)
    return dread(f, S01_N + i, 1.0 + 0.4 * (i / PILOT_N), cut=(i == b0 and i > 0) or i in (1, 2))


OPEN_X_ = 240
S01_N, PILOT_N = 120, 96


def render():
    tag = "_clean" if CLEAN else ""
    w = Writer(ROOT / f"renders/shots/S01{tag}.mp4")
    for i in range(S01_N):
        w.write(s01_frame(i))
    print("S01", w.close())
    w = Writer(ROOT / f"renders/shots/S02{tag}.mp4")
    for i in range(PILOT_N):
        f = pillarbox(scared(i))
        lines_on(f, S01_N + i, True)
        w.write(f)
    print("S02", w.close())


def render_pilot_a():
    """Pilot A: Gemini frames 0..58 (the last frames before the face leaves the model), then black."""
    cap = cv2.VideoCapture(str(ROOT / "assets/original/gemini_opening.mp4"))
    w = Writer(ROOT / "renders/pilot/pilotA.mp4")
    for i in range(PILOT_N):
        ok, fr = cap.read()
        if i < 59 and ok:
            act = cv2.resize(cv2.cvtColor(fr[:, 160:1120], cv2.COLOR_BGR2RGB), (AW, H), interpolation=cv2.INTER_LANCZOS4)
            w.write(pillarbox(act.astype(np.float32)))
        else:
            w.write(solid((0, 0, 0)))
    print("pilotA", w.close())


if __name__ == "__main__":
    if "--pilot-a" in sys.argv:
        render_pilot_a()
    else:
        render()
