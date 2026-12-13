"""S03..S09: the drawn scenes after the opening. Deterministic, vector (cairo) + Caveat/Cormorant lettering.

Real app UI goes into phone slots (`phone()`); until the captures exist the slot shows a labelled placeholder.
Usage: python src/scenes.py [--clean] [S03 S05 ...]
"""
import math
import sys
from functools import lru_cache

import cv2
import numpy as np

import common  # noqa: F401  (sets the cairo library path before cairocffi loads)
from horror import dread, push, shake
import cairocffi as cairo
from common import (CREAM, FPS, H, HAND, HAND_SEMI, INK, LAPTOP_GLOW, MEADOW, NEAR_BLACK, OPEN_W, OPEN_X, ROOT,
                    SERIF, SERIF_IT, SERIF_MED, W, Writer, ease, ease_out, grain, lerp, mix, over, put_text, rgb01,
                    solid, surface, surf_to_rgba, text_rgba, vignette)

CLEAN = "--clean" in sys.argv
UI = ROOT / "assets/derived/ui"
SKIN = (0xC4, 0x8A, 0x55)
PAPER = (0xFF, 0xFF, 0xFD)   # white paper: reads white, not grey
GLOWLINE = (0xB8, 0xD6, 0xE4)

# film frame where each shot starts (half-open ranges), see reports/shot-manifest.csv. Timed to the creator's script.
SHOTS = {"S03": (216, 264), "S04": (264, 408), "S05": (408, 552), "S06": (552, 716), "S07": (716, 816),
         "S08": (816, 936), "S09": (936, 1080)}

# spoken lines, lettered into the picture (= captions.srt): (start_frame, end_frame, text, voice)
# v1 = the distorted first voice, v1n = the first voice without distortion, v2 = the second voice
LINES = [
    (18, 80, "Okay, bro...! I'm really fed up\nwith this whole job search thing.", "v1"),
    (82, 116, "You wanna know why?", "v1"),
    (126, 178, "I guess I'm stuck in a time loop.", "v1"),
    (182, 262, "There's literally nothing more\nhappening in my life.", "v1"),
    (268, 324, "But my friend told me to think positive\nand journal my thoughts.", "v2"),
    (326, 402, "He asked me, would I still feel the same\nabout today, a year from now?", "v2"),
    (414, 476, "He said to leave something for my future self.", "v2"),
    (556, 582, "If I don't feel like writing,", "v2"),
    (588, 614, "take a picture,", "v2"),
    (620, 646, "record my voice,", "v2"),
    (652, 678, "talk to my friends,", "v2"),
    (684, 714, "listen to music together.", "v2"),
    (722, 812, "And someday, remind them of\nthe memories we made together.", "v2"),
    (820, 886, "Just because I'm waiting for life to happen\ndoesn't mean it isn't already happening.", "v2"),
    (902, 934, "Okay, bro... I'll try.", "v1n"),
]


def lines_on(f, n, dark_bg, at=(960, 968)):
    if CLEAN:
        return
    for a, b, txt, voice in LINES:
        if a <= n < b:
            cx, cy = at
            cy -= 46 * txt.count("\n")          # two-line lines sit higher, inside title safe
            op = min(1.0, (n - a + 1) / 4, (b - n) / 4)
            kw = dict(path=HAND, size=80, spacing=-6)
            if voice == "v1":
                jit = ((n // 3) % 3 - 1) * 1.5
                put_text(f, txt, cx + jit, cy, op, color=(150, 172, 188), stroke=5, **kw)
            elif voice == "v1n":                # over the black turning cream: ink, with a cream edge for the dark start
                put_text(f, txt, cx, cy, op, color=INK, stroke=4, stroke_color=CREAM, **kw)
            elif dark_bg:
                put_text(f, txt, cx, cy, op, color=CREAM, stroke=5, stroke_color=NEAR_BLACK, **kw)
            else:
                put_text(f, txt, cx, cy, op, color=INK, **kw)


# ---------- sketchy ink drawing ----------

def jitter(pts, seed, amt):
    r = np.random.default_rng(seed)
    p = np.asarray(pts, np.float64)
    return p + r.normal(0, amt, p.shape)


def stroke(c, pts, seed, color=INK, width=5.0, amt=1.4, reveal=1.0, alpha=1.0):
    """A hand-drawn line: jittered per 'drawing' (seed changes at 12 fps = boil), revealed from the start."""
    p = jitter(pts, seed, amt)
    n = max(2, int(math.ceil(len(p) * min(1.0, max(0.0, reveal)))))
    if reveal <= 0:
        return
    p = p[:n]
    c.set_source_rgba(*rgb01(color), alpha)
    c.set_line_width(width)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.move_to(*p[0])
    for q in p[1:]:
        c.line_to(*q)
    c.stroke()


def circle_pts(cx, cy, r, n=40, a0=0.0, a1=2 * math.pi, ry=None):
    ry = r if ry is None else ry
    return [(cx + r * math.cos(lerp(a0, a1, k / (n - 1))), cy + ry * math.sin(lerp(a0, a1, k / (n - 1))))
            for k in range(n)]


def seg(x0, y0, x1, y1, n=8):
    return [(lerp(x0, x1, k / (n - 1)), lerp(y0, y1, k / (n - 1))) for k in range(n)]


def rect_pts(x, y, w, h, n=6):
    return seg(x, y, x + w, y, n) + seg(x + w, y, x + w, y + h, n)[1:] + seg(x + w, y + h, x, y + h, n)[1:] + \
        seg(x, y + h, x, y, n)[1:]


def boil(n):
    return n // 2          # drawings change every 2 frames (12 fps stop motion)


# ---------- stick figure and props (one consistent figure: same head size, same line weight) ----------

def figure(c, x, y, s, seed, pose="stand", color=INK, w=5.0, mood="flat"):
    """Stick figure with feet at (x, y), height ~ 3.2*s. Poses: stand, sit, lie, hold, wave."""
    hr = 0.42 * s
    if pose == "lie":
        stroke(c, circle_pts(x - 1.5 * s, y - hr, hr, 24), seed, color, w)
        stroke(c, seg(x - 1.5 * s + hr, y - hr * 0.6, x + 1.4 * s, y - hr * 0.6), seed + 1, color, w)
        return
    hy = y - 2.6 * s
    stroke(c, circle_pts(x, hy, hr, 24), seed, color, w)
    if mood == "smile":
        stroke(c, circle_pts(x, hy + 0.05 * s, hr * 0.5, 10, 0.2 * math.pi, 0.8 * math.pi), seed + 9, color, w * 0.7, 0.5)
    elif mood == "flat":
        stroke(c, seg(x - hr * 0.35, hy + hr * 0.35, x + hr * 0.35, hy + hr * 0.35, 4), seed + 9, color, w * 0.7, 0.4)
    neck, hip = hy + hr, y - 1.0 * s
    if pose == "sit":
        hip = y - 1.1 * s
        stroke(c, seg(x, neck, x - 0.1 * s, hip), seed + 1, color, w)
        stroke(c, [(x - 0.1 * s, hip), (x + 0.7 * s, hip), (x + 0.7 * s, y)], seed + 2, color, w)
        stroke(c, [(x, neck + 0.4 * s), (x + 0.6 * s, neck + 0.9 * s), (x + 1.0 * s, neck + 0.8 * s)], seed + 3, color, w)
        return
    stroke(c, seg(x, neck, x, hip), seed + 1, color, w)
    stroke(c, [(x - 0.45 * s, y), (x, hip), (x + 0.45 * s, y)], seed + 2, color, w)
    if pose == "hold":
        stroke(c, [(x - 0.5 * s, neck + 0.9 * s), (x, neck + 0.3 * s), (x + 0.5 * s, neck + 0.9 * s)], seed + 3, color, w)
    elif pose == "wave":
        stroke(c, [(x - 0.5 * s, neck + 1.0 * s), (x, neck + 0.3 * s), (x + 0.6 * s, neck - 0.3 * s)], seed + 3, color, w)
    else:
        stroke(c, [(x - 0.45 * s, neck + 1.0 * s), (x, neck + 0.3 * s), (x + 0.45 * s, neck + 1.0 * s)], seed + 3, color, w)


def prop(c, kind, x, y, s, seed, color=INK, w=5.0, reveal=1.0):
    if kind == "laptop":
        stroke(c, [(x - s, y), (x + s, y)], seed, color, w, reveal=reveal)
        stroke(c, [(x - 0.8 * s, y), (x - 0.6 * s, y - 1.1 * s), (x + 0.6 * s, y - 1.1 * s), (x + 0.8 * s, y)], seed + 1, color, w, reveal=reveal)
    elif kind == "paper":
        stroke(c, rect_pts(x - 0.45 * s, y - 1.3 * s, 0.9 * s, 1.2 * s), seed, color, w, reveal=reveal)
        for k in range(3):
            stroke(c, seg(x - 0.3 * s, y - 1.05 * s + k * 0.28 * s, x + 0.3 * s, y - 1.05 * s + k * 0.28 * s, 4), seed + 2 + k, color, w * 0.6, reveal=reveal)
    elif kind == "bowl":
        stroke(c, circle_pts(x, y - 0.35 * s, 0.6 * s, 16, 0, math.pi, 0.4 * s), seed, color, w, reveal=reveal)
        stroke(c, seg(x - 0.6 * s, y - 0.35 * s, x + 0.6 * s, y - 0.35 * s, 5), seed + 1, color, w, reveal=reveal)
        for k in range(2):
            xx = x - 0.15 * s + k * 0.3 * s
            stroke(c, [(xx, y - 0.5 * s), (xx + 0.1 * s, y - 0.75 * s), (xx - 0.05 * s, y - 1.0 * s)], seed + 3 + k, color, w * 0.6, reveal=reveal)
    elif kind == "bed":
        stroke(c, [(x - 1.8 * s, y - 0.6 * s), (x - 1.8 * s, y + 0.3 * s)], seed, color, w, reveal=reveal)
        stroke(c, [(x - 1.8 * s, y), (x + 1.8 * s, y)], seed + 1, color, w, reveal=reveal)
        stroke(c, [(x + 1.8 * s, y - 0.3 * s), (x + 1.8 * s, y + 0.3 * s)], seed + 2, color, w, reveal=reveal)
        stroke(c, [(x - 0.3 * s, y - 0.9 * s), (x - 0.05 * s, y - 0.9 * s), (x - 0.3 * s, y - 0.6 * s), (x - 0.05 * s, y - 0.6 * s)], seed + 3, color, w * 0.6, reveal=reveal)
    elif kind == "camera":
        stroke(c, rect_pts(x - s, y - 1.2 * s, 2 * s, 1.2 * s, 8), seed, color, w, reveal=reveal)
        stroke(c, circle_pts(x, y - 0.6 * s, 0.38 * s, 24), seed + 1, color, w, reveal=reveal)
        stroke(c, rect_pts(x - 0.75 * s, y - 1.45 * s, 0.45 * s, 0.25 * s, 3), seed + 2, color, w, reveal=reveal)
    elif kind == "note":
        stroke(c, rect_pts(x - 0.7 * s, y - 1.0 * s, 1.4 * s, 1.0 * s, 6), seed, color, w, reveal=reveal)
        for k in range(3):
            stroke(c, seg(x - 0.5 * s, y - 0.75 * s + k * 0.25 * s, x + 0.5 * s - (k == 2) * 0.3 * s, y - 0.75 * s + k * 0.25 * s, 5), seed + 2 + k, color, w * 0.6, reveal=reveal)
    elif kind == "wave":
        pts = [(x - s + 2 * s * k / 40, y - 0.5 * s - 0.4 * s * math.sin(k * 0.9) * (0.4 + 0.6 * abs(math.sin(k * 0.23))))
               for k in range(41)]
        stroke(c, pts, seed, color, w, reveal=reveal)
    elif kind == "friends":
        figure(c, x - 0.55 * s, y, 0.38 * s, seed, "stand", color, w * 0.8, "smile")
        figure(c, x + 0.55 * s, y, 0.38 * s, seed + 20, "wave", color, w * 0.8, "smile")


# ---------- phone slot for real UI ----------

@lru_cache(maxsize=32)
def ui_frame(name, k):
    """Frame k of a captured clip assets/derived/ui/<name>/%04d.png, or None if not captured yet."""
    d = UI / name
    if not d.exists():
        return None
    files = sorted(d.glob("*.png"))
    if not files:
        return None
    im = cv2.imread(str(files[min(k, len(files) - 1)]))
    return cv2.cvtColor(im, cv2.COLOR_BGR2RGB)


def phone(f, cx, cy, h, name, k, label, on_dark=False, tilt=0.0):
    """Neutral flat phone (rounded slab, no brand hardware) showing a real capture, or a labelled placeholder."""
    w = int(h * 9 / 19.5)
    bez = max(8, h // 48)
    s, c = surface(w + 40, h + 40)
    c.translate(20, 20)
    r = w * 0.13

    def rr(x, y, ww, hh, rad):
        c.new_sub_path()
        c.arc(x + ww - rad, y + rad, rad, -math.pi / 2, 0)
        c.arc(x + ww - rad, y + hh - rad, rad, 0, math.pi / 2)
        c.arc(x + rad, y + hh - rad, rad, math.pi / 2, math.pi)
        c.arc(x + rad, y + rad, rad, math.pi, 1.5 * math.pi)
        c.close_path()
    rr(4, 10, w, h, r); c.set_source_rgba(0, 0, 0, 0.25); c.fill()         # soft offset shadow
    rr(0, 0, w, h, r); c.set_source_rgb(*rgb01((26, 26, 30))); c.fill()
    body = surf_to_rgba(s)
    over(f, body, int(cx - w / 2 - 20), int(cy - h / 2 - 20))
    sw, sh = w - 2 * bez, h - 2 * bez
    sx, sy = int(cx - sw / 2), int(cy - sh / 2)
    shot = ui_frame(name, k)
    if shot is None:
        scr = np.empty((sh, sw, 3), np.float32); scr[:] = (236, 228, 212)
        for yy in range(0, sh, 22):
            scr[yy:yy + 2] = (222, 212, 194)
        lab = text_rgba("APP CAPTURE\n" + label, path=HAND, size=max(22, sw // 9), color=(150, 60, 50), spacing=4)
        over(scr, lab, (sw - lab.shape[1]) // 2, (sh - lab.shape[0]) // 2)
    else:
        scr = cv2.resize(shot, (sw, int(shot.shape[0] * sw / shot.shape[1])), interpolation=cv2.INTER_LANCZOS4)
        scr = scr[:sh].astype(np.float32)
        if scr.shape[0] < sh:
            scr = np.vstack([scr, np.zeros((sh - scr.shape[0], sw, 3), np.float32)])
    # round the screen corners
    m = np.zeros((sh, sw), np.uint8)
    rad = int(r - bez)
    cv2.rectangle(m, (rad, 0), (sw - rad, sh), 255, -1); cv2.rectangle(m, (0, rad), (sw, sh - rad), 255, -1)
    for (px, py) in [(rad, rad), (sw - rad, rad), (rad, sh - rad), (sw - rad, sh - rad)]:
        cv2.circle(m, (px, py), rad, 255, -1, cv2.LINE_AA)
    over(f, np.dstack([np.clip(scr, 0, 255).astype(np.uint8), m]), sx, sy)


# ---------- backgrounds ----------

@lru_cache(maxsize=2)
def paper_bg(tint=PAPER):
    f = solid(tint)
    r = np.random.default_rng(3)
    # only a whisper of fibre and almost no vignette: the paper must still read as white (or cream), not grey
    fib = cv2.GaussianBlur(r.standard_normal((H, W)).astype(np.float32), (0, 0), 1.2) * 5
    mot = cv2.resize(r.standard_normal((9, 16)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC) * 0.8
    f += (fib * 0.3 + mot)[..., None]
    return np.clip(f, 0, 255)


def draw_layer(fn, w=W, h=H):
    s, c = surface(w, h)
    fn(c)
    return surf_to_rgba(s)


# ---------- S03: the clock loop ----------
CLOCK_C = (960, 470)
CLOCK_R = 330
STATIONS = [("apply", -90), ("read", 0), ("eat", 90), ("sleep", 180)]   # degrees, 12 o'clock first
LOOP_LENS = [16, 12, 8, 6, 4, 2]                                        # each loop faster (sum 48)


def clock_face(c, seed, color, w=6.0, ticks=True):
    cx, cy = CLOCK_C
    stroke(c, circle_pts(cx, cy, CLOCK_R, 72), seed, color, w, 1.6)
    if ticks:
        for k in range(12):
            a = k * math.pi / 6
            stroke(c, seg(cx + (CLOCK_R - 26) * math.cos(a), cy + (CLOCK_R - 26) * math.sin(a),
                          cx + (CLOCK_R - 8) * math.cos(a), cy + (CLOCK_R - 8) * math.sin(a), 3), seed + k + 2, color, w * 0.7, 0.8)


def station_xy(deg, rad=180):
    a = math.radians(deg)
    return CLOCK_C[0] + rad * math.cos(a), CLOCK_C[1] + rad * math.sin(a)


def chore(c, kind, x, y, seed, color, w=5.0):
    if kind == "apply":
        figure(c, x - 40, y + 50, 34, seed, "sit", color, w); prop(c, "laptop", x + 40, y + 50, 36, seed + 40, color, w)
    elif kind == "read":
        figure(c, x - 20, y + 60, 34, seed, "hold", color, w); prop(c, "paper", x + 30, y + 30, 40, seed + 40, color, w)
    elif kind == "eat":
        figure(c, x - 30, y + 60, 34, seed, "hold", color, w); prop(c, "bowl", x + 30, y + 40, 40, seed + 40, color, w)
    elif kind == "sleep":
        prop(c, "bed", x, y + 40, 36, seed + 40, color, w); figure(c, x + 10, y + 32, 34, seed, "lie", color, w)


def loop_state(i):
    """i = frame inside S03 -> (station index, hand angle in degrees, loop number, frozen)."""
    t = i
    for loop, L in enumerate(LOOP_LENS):
        if t < L:
            q = t / L                                    # 0..1 around the clock
            st = int(q * 4) % 4
            ang = -90 + 360 * (st / 4 + ease(min(1, (q * 4 - st) * 3)) / 4 * 0)  # hand jumps to each station
            ang = -90 + 90 * st
            return st, ang, loop, False
        t -= L
    return 0, -90, len(LOOP_LENS), True


def s03(i, n):
    f = solid((10, 13, 18))
    st, ang, loop, frozen = loop_state(i)
    fade = 1.0                       # hard cut on the first tick (I6)

    def draw(c):
        col = GLOWLINE
        sd = 100 + boil(n)
        clock_face(c, sd, col)
        # hand from the centre to the current station: it jumps on each tick
        a = math.radians(ang)
        stroke(c, seg(CLOCK_C[0], CLOCK_C[1], CLOCK_C[0] + 120 * math.cos(a), CLOCK_C[1] + 120 * math.sin(a), 5), sd + 50, col, 8, 0.8)
        stroke(c, circle_pts(*CLOCK_C, 10, 12), sd + 51, col, 6, 0.4)
        # the same little figure at every station; the others are faint ghosts of the routine
        for k, (kind, deg) in enumerate(STATIONS):
            x, y = station_xy(deg)
            ghost = (k != st)
            chore(c, kind, x - 0, y - 40, sd + 10 * k, col if not ghost else (60, 78, 92), 5.0 if not ghost else 3.5)
    lay = draw_layer(draw)
    over(f, lay, 0, 0, fade)
    # soft glow behind the clock (the laptop light became the clock)
    g = glow(CLOCK_C, 520, LAPTOP_GLOW)
    f += g * 0.10 * fade
    # the dread tightens as the loop speeds up: more shake, more tearing, the last frames come apart
    q = i / (sum(LOOP_LENS) - 1)
    f = push(f, 0.03 * q, 0.5, 0.45, *shake(n, 2 + 7 * q))
    f = dread(f, n, 1.0 + 1.3 * q, cut=(i >= sum(LOOP_LENS) - 4))
    lines_on(f, n, True)
    f = letterbox43(f)
    return grain(f, n, 6)


@lru_cache(maxsize=4)
def glow(center, r, color):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt((x - center[0]) ** 2 + (y - center[1]) ** 2) / r
    return (np.clip(1 - d, 0, 1) ** 2)[..., None] * np.array(color, np.float32)


def letterbox43(f, open_k=0.0, bar=(0, 0, 0)):
    """Keep the 4:3 opening frame: bars at the sides; open_k 0..1 opens them to full width (slides out)."""
    bw = int(OPEN_X * (1 - ease(open_k)))
    if bw > 0:
        f[:, :bw] = bar
        f[:, W - bw:] = bar
    return f


# ---------- S04: black beat, wall of applications, the blank sheet, white ----------

@lru_cache(maxsize=1)
def wall_layer():
    r = np.random.default_rng(11)

    def draw(c):
        for row in range(6):
            for col in range(11):
                x = 250 + col * 132 + r.uniform(-14, 14) + (row % 2) * 40
                y = 40 + row * 152 + r.uniform(-12, 12)
                c.save(); c.translate(x, y); c.rotate(r.uniform(-0.12, 0.12))
                shade = r.uniform(0.75, 1.0)
                c.set_source_rgb(*rgb01(mix((14, 17, 22), (58, 66, 76), shade))); c.rectangle(0, 0, 100, 132); c.fill()
                c.set_source_rgb(*rgb01(mix((12, 14, 18), (40, 46, 54), shade))); c.set_line_width(3)
                for k in range(5):                      # handwriting: a wavy line per row
                    c.move_to(12, 22 + k * 18)
                    for q in range(1, 13):
                        c.line_to(12 + q * (76 - (k == 4) * 30) / 12, 22 + k * 18 + 3 * math.sin(q * 2.1 + k + col))
                    c.stroke()
                if r.uniform() < 0.25:      # a stamped rejection mark: a cross, no fake text
                    c.set_source_rgba(0.45, 0.12, 0.12, 0.8); c.set_line_width(5)
                    c.move_to(60, 92); c.line_to(86, 118); c.move_to(86, 92); c.line_to(60, 118); c.stroke()
                c.restore()
    return draw_layer(draw)


@lru_cache(maxsize=1)
def hand_layer():
    """A flat cartoon hand (the character's skin, ink outline), pinching from the right; sleeve in the shirt colour."""
    caps = [((640, 175), (390, 150), 36),     # index finger
            ((620, 205), (405, 196), 38),     # thumb, meeting the index at the sheet's edge
            ((640, 185), (520, 214), 30), ((650, 200), (532, 238), 30), ((660, 214), (548, 258), 28)]  # curled

    def draw(c):
        c.set_line_cap(cairo.LINE_CAP_ROUND)
        for pass_w, col in ((9, INK), (0, SKIN)):
            c.set_source_rgb(*rgb01(col))
            c.save(); c.translate(660, 195); c.scale(110, 78); c.arc(0, 0, 1 + pass_w / 110, 0, 2 * math.pi); c.restore(); c.fill()
            for (x0, y0), (x1, y1), w in caps:
                c.set_line_width(w + pass_w); c.move_to(x0, y0); c.line_to(x1, y1); c.stroke()
        c.set_source_rgb(*rgb01(INK)); c.set_line_width(3)            # knuckle creases
        for (x, y) in [(470, 146), (480, 200)]:
            c.move_to(x, y - 10); c.line_to(x + 4, y + 10); c.stroke()
        c.set_source_rgb(*rgb01((30, 30, 32)))                         # sleeve
        c.move_to(730, 100); c.line_to(900, 70); c.line_to(900, 320); c.line_to(740, 300); c.close_path(); c.fill()
        c.set_source_rgb(*rgb01(INK)); c.set_line_width(4)
        c.move_to(730, 100); c.line_to(740, 300); c.stroke()
    return draw_layer(draw, 900, 320)


def s04(i, n):
    if i < 12:                                   # the black beat, with silence
        return solid((0, 0, 0))
    f = solid((8, 10, 14))
    over(f, wall_layer(), 0, 0)
    # one narrow light from above onto a single blank sheet
    beam = np.zeros((H, W), np.float32)
    pts = np.array([[930, 0], [990, 0], [1070, 1080], [850, 1080]], np.int32)
    cv2.fillConvexPoly(beam, pts, 1.0)
    beam = cv2.GaussianBlur(beam, (0, 0), 18)
    on = ease((i - 12) / 14)
    f = f * (1 - 0.6 * on) + f * beam[..., None] * 1.8 * on + beam[..., None] * np.array((60, 62, 58)) * on
    # the blank sheet in the light
    t_take = (i - 70) / 30.0                     # hand comes in at 70, lifts the sheet from 86
    lift = ease((i - 86) / 22.0)
    sw, sh = lerp(150, 1500, lift ** 2), lerp(200, 2000, lift ** 2)
    cx, cy = lerp(960, 960, lift), lerp(600, 540, lift)
    sheet = np.full((int(sh), int(sw), 4), 255, np.uint8)
    sheet[..., :3] = mix((205, 205, 196), (255, 255, 255), lift)
    if i >= 12:
        over(f, sheet, int(cx - sw / 2), int(cy - sh / 2), on)
    if 70 <= i < 108:
        hx = lerp(1500, 1035, ease_out(t_take)) - 330 + 0
        hy = cy - 180 + (1 - ease_out(t_take)) * 40
        over(f, hand_layer(), int(hx + lift * 260), int(hy - lift * 120), 1 - ease((i - 100) / 8))
    # white: the sheet fills the frame; the pillarbox opens to full width while it's white
    wk = ease((i - 104) / 10.0)
    f = f * (1 - wk) + 255 * wk
    lines_on(f, n, wk < 0.5)
    f = letterbox43(f, open_k=ease((i - 112) / 20.0), bar=(255, 255, 255) if i >= 112 else (0, 0, 0))
    if i < 112:
        f = letterbox43(f)
    return grain(vignette(f, 0.3 * (1 - wk)), n, 4)


# ---------- S05: meadow, then the app ----------

@lru_cache(maxsize=1)
def meadow_static():
    f = np.empty((H, W, 3), np.float32)
    y = np.linspace(0, 1, H)[:, None, None]
    f[:] = np.array((236, 240, 230)) * (1 - y) + np.array((214, 226, 206)) * y
    def draw(c):
        for k, (col, base, amp) in enumerate([((150, 176, 120), 640, 50), ((117, 150, 83), 730, 40), ((96, 128, 66), 840, 30)]):
            c.set_source_rgb(*rgb01(col))
            c.move_to(0, H)
            for x in range(0, W + 41, 40):
                c.line_to(x, base - amp * math.sin(x / (380 + 90 * k) + k * 1.7))
            c.line_to(W, H); c.close_path(); c.fill()
    over(f, draw_layer(draw), 0, 0)
    return f


_BLADES = np.random.default_rng(5).uniform(0, 1, (260, 4))


def meadow(n, sway=1.0):
    f = meadow_static().copy()
    t = n / FPS

    def draw(c):
        for bx, by, bl, ph in _BLADES:
            x = bx * W
            y = 880 + by * 220
            L = 40 + bl * 70
            gust = math.sin(t * 2.1 + x / 260 + ph * 2) * 0.5 + 0.5
            tip = x + (14 + 26 * gust) * sway
            c.set_source_rgb(*rgb01(mix((86, 118, 58), MEADOW, by)))
            c.set_line_width(4 + 3 * by); c.set_line_cap(cairo.LINE_CAP_ROUND)
            c.move_to(x, y); c.curve_to(x, y - L * 0.5, tip - 6, y - L * 0.8, tip, y - L); c.stroke()
        for k in range(14):                         # drifting seeds on the wind
            sx = (k * 157 + t * (60 + k * 7)) % (W + 200) - 100
            sy = 300 + (k * 71) % 500 + 30 * math.sin(t * 1.3 + k)
            c.set_source_rgba(1, 1, 0.96, 0.8); c.arc(sx, sy, 3, 0, 2 * math.pi); c.fill()
    over(f, draw_layer(draw), 0, 0)
    return f


def title(f, txt, cy, op, size=84, color=INK, path=None):
    """On-screen titles (the script's own text, not a voice): drawn in every version, clean included."""
    if op > 0:
        put_text(f, txt, 960, cy, min(1.0, op), path=path or SERIF_IT, size=size, color=color)


def fade_in_out(i, a, b, k=6):
    return max(0.0, min(1.0, (i - a + 1) / k, (b - i) / k))


# ---------- S05: meadow, intercut with writing a letter to your future self in LookBack ----------

def s05(i, n):
    f = meadow(n)
    if i < 14:                                         # restrained dissolve from the white
        k = ease(i / 14)
        f = f * k + 255 * (1 - k)
    if 30 <= i < 90:                                   # intercut: typing the letter (real capture)
        phone(f, 960, 470, 760, "write_note", i - 30, "writing a letter\nto future you")
    elif i >= 100:                                     # back to the app: sealing it for a year
        phone(f, 960, 470, 760, "seal_note", i - 100, "sealing it\nfor a year")
    lines_on(f, n, False)
    title(f, "See you on December 11, 2027.", 968, fade_in_out(i, 78, 144))
    return grain(f, n, 3)


# ---------- S06: stop motion on white paper, intercut with LookBack ----------

def earphones(c, x, y, s, seed, t):
    """Two friends sharing one pair of earphones, notes floating up."""
    figure(c, x - 0.42 * s, y, 0.36 * s, seed, "stand", INK, 7, "smile")
    figure(c, x + 0.42 * s, y, 0.36 * s, seed + 20, "stand", INK, 7, "smile")
    hy = y - 2.6 * 0.36 * s
    px, py = x, y - 0.55 * s
    stroke(c, [(x - 0.42 * s + 0.15 * s, hy), (x - 0.1 * s, py - 0.25 * s), (px, py)], seed + 40, INK, 3)
    stroke(c, [(x + 0.42 * s - 0.15 * s, hy), (x + 0.1 * s, py - 0.25 * s), (px, py)], seed + 41, INK, 3)
    stroke(c, rect_pts(px - 0.07 * s, py, 0.14 * s, 0.24 * s, 3), seed + 42, INK, 4)
    for k in range(3):                                 # notes drifting up
        ny = hy - 0.3 * s - ((t * 60 + k * 50) % 160)
        nx = x + (k - 1) * 0.35 * s + 12 * math.sin(t * 3 + k)
        stroke(c, circle_pts(nx, ny, 11, 10), seed + 50 + k, INK, 5)
        stroke(c, seg(nx + 11, ny, nx + 11, ny - 44, 4), seed + 55 + k, INK, 4)


def s06(i, n):
    f = paper_bg().copy()
    sd = 300 + boil(n)
    part = 0 if i < 32 else 1 if i < 64 else 2 if i < 96 else 3 if i < 128 else 4

    def draw(c):
        if part == 0:                                   # don't feel like writing: a note, scribbled out
            prop(c, "note", 960, 640, 210, sd, INK, 7, reveal=ease(i / 8))
            if i > 12:
                pts = [(800 + q * 16, 470 + (35 if q % 2 else -35) + q * 4) for q in range(21)]
                stroke(c, pts, sd + 9, INK, 6, reveal=ease((i - 12) / 8))
            if i > 22:
                stroke(c, [(1230, 390), (1250, 360), (1280, 360), (1290, 390), (1265, 420), (1262, 450)], sd + 11, INK, 7)
                stroke(c, circle_pts(1262, 480, 5, 8), sd + 12, INK, 8)
        elif part == 1:                                 # take a picture
            j = i - 32
            prop(c, "camera", 640, 640, 150, sd, INK, 7, reveal=ease(j / 8))
            if j > 10:
                for k in range(5):
                    a = -math.pi / 2 + (k - 2) * 0.35
                    stroke(c, seg(640 + 230 * math.cos(a), 520 + 230 * math.sin(a), 640 + 280 * math.cos(a), 520 + 280 * math.sin(a), 3), sd + k, INK, 5, reveal=ease((j - 10) / 4))
        elif part == 2:                                 # graphic match: the camera's top edge becomes a waveform
            j = i - 64
            k = ease(j / 8)
            amp = ease((j - 6) / 8)
            pts = [(lerp(490, 340, k) + (lerp(790, 940, k) - lerp(490, 340, k)) * q / 60,
                    lerp(460, 520, k) - amp * 120 * math.sin(q * 0.75 + j * 0.5) * (0.3 + 0.7 * abs(math.sin(q * 0.19 + j * 0.1))))
                   for q in range(61)]
            stroke(c, pts, sd, INK, 8, 0.8)
        elif part == 3:                                 # talk to your friends
            j = i - 96
            figure(c, 420, 780, 110, sd, "stand", INK, 7, "smile" if (j // 8) % 2 else "flat")
            figure(c, 740, 780, 110, sd + 30, "wave", INK, 7, "smile")
            for k in range(3):
                if (j // 6 + k) % 3 != 2:
                    x0 = 460 + k * 90; y0 = 320 - (k % 2) * 40
                    stroke(c, circle_pts(x0, y0, 52, 20, 0, 2 * math.pi, 34), sd + 60 + k, INK, 5)
                    stroke(c, [(x0 - 26, y0), (x0 - 8, y0 - 10), (x0 + 8, y0 + 6), (x0 + 26, y0 - 4)], sd + 70 + k, INK, 4)
        else:                                           # listen to music together
            earphones(c, 600, 800, 300, sd, (i - 128) / FPS)
    over(f, draw_layer(draw), 0, 0)
    if part == 1:
        phone(f, 1380, 500, 700, "photo_memory", i - 32, "a photo memory")
    elif part == 2:
        phone(f, 1380, 500, 700, "voice_memory", i - 64, "a voice memory")
    elif part == 3:                                     # real chat: picked messages become today's memory
        phone(f, 1380, 500, 700, "chat_memory", i - 96, "chat to memory")
    elif part == 4:                                     # real song share: pick a song, its 10 seconds, it plays
        phone(f, 1380, 500, 700, "song_share", i - 128, "sharing a song")
    lines_on(f, n, False)
    return grain(f, n, 3)


# ---------- S07: two friends exchange a memory; the sun rises and sets; one smiles ----------

def s07(i, n):
    L = SHOTS["S07"][1] - SHOTS["S07"][0]
    t = i / (L - 1)
    sd = 500 + boil(n)
    cardk = ease((i - 8) / 48)
    smile = i >= 62
    # the light over a day: dawn, bright noon, dusk
    day = math.sin(math.pi * t)
    tint = mix((255, 226, 196), (255, 255, 255), day)
    f = paper_bg() * np.array(tint, np.float32) / 255

    def draw(c):
        sx = lerp(260, 1780, t)                         # sets past the friend, not on their face
        sy = 700 - 470 * day
        stroke(c, circle_pts(sx, sy, 40, 20), sd + 1, (205, 120, 40), 6)
        for k in range(8):                              # rays
            a = k * math.pi / 4 + t
            stroke(c, seg(sx + 54 * math.cos(a), sy + 54 * math.sin(a), sx + 72 * math.cos(a), sy + 72 * math.sin(a), 3), sd + 2 + k, (205, 120, 40), 4)
        figure(c, 420, 820, 120, sd, "hold", INK, 7, "smile")
        figure(c, 1500, 820, 120, sd + 30, "hold", INK, 7, "smile" if smile else "flat")
        for (px, seed) in [(470, 40), (1450, 41)]:
            stroke(c, rect_pts(px - 22, 640, 44, 80, 4), sd + seed, INK, 5)
        if i >= 8:
            cx = lerp(470, 1450, cardk)
            cy = 640 - 300 * math.sin(math.pi * cardk)
            c.save(); c.translate(cx, cy); c.rotate(0.15 * math.sin(i * 0.2))
            c.set_source_rgb(*rgb01((250, 246, 236))); c.rectangle(-55, -40, 110, 80); c.fill()
            stroke(c, rect_pts(-55, -40, 110, 80, 5), sd + 70, INK, 4)
            stroke(c, circle_pts(0, -5, 16, 14), sd + 71, (190, 80, 70), 4)
            c.set_source_rgba(*rgb01((214, 120, 96)), 0.8); c.rectangle(-22, -50, 44, 16); c.fill()
            c.restore()
        if smile:
            for k in range(3):
                a = -2.4 + k * 0.45
                stroke(c, seg(1500 + 120 * math.cos(a), 470 + 120 * math.sin(a), 1500 + 150 * math.cos(a), 470 + 150 * math.sin(a), 3), sd + 90 + k, INK, 5, reveal=ease((i - 62) / 5))
    over(f, draw_layer(draw), 0, 0)
    if i >= 56:                                         # once it lands: the real "You & Sam" memories in the app
        phone(f, 960, 470, 640, "memories_together", i - 56, "your memories together")
    lines_on(f, n, False)
    return grain(f, n, 3)


# ---------- S08: the clock again, little memories between the chores; then him, black to warm cream ----------
MEMS = [("camera", -45), ("note", 45), ("wave", 135), ("friends", 225)]
GOLD = (236, 200, 120)


@lru_cache(maxsize=1)
def front_pose():
    a = cv2.imread(str(ROOT / "assets/derived/poses/front.png"), cv2.IMREAD_UNCHANGED)
    a = cv2.cvtColor(a, cv2.COLOR_BGRA2RGBA).astype(np.float32)
    s = 2.1
    return cv2.resize(a, (round(a.shape[1] * s), round(a.shape[0] * s)), interpolation=cv2.INTER_CUBIC)


def s08(i, n):
    sd = 700 + boil(n)
    if i < 72:
        f = solid((10, 13, 18))

        def draw(c):
            clock_face(c, sd, GLOWLINE)
            a = math.radians(-90 + 360 * i / 72)           # calm, even sweep this time
            stroke(c, seg(CLOCK_C[0], CLOCK_C[1], CLOCK_C[0] + 120 * math.cos(a), CLOCK_C[1] + 120 * math.sin(a), 5), sd + 50, GLOWLINE, 8, 0.8)
            for k, (kind, deg) in enumerate(STATIONS):
                x, y = station_xy(deg)
                chore(c, kind, x, y - 40, sd + 10 * k, (70, 90, 106), 3.5)
            for k, (kind, deg) in enumerate(MEMS):          # the memories appear one by one, warm
                x, y = station_xy(deg, 200)
                prop(c, kind, x, y + 30, 46, sd + 20 * k, GOLD, 5, reveal=ease((i - 6 - k * 12) / 8))
        over(f, draw_layer(draw), 0, 0)
        f += glow(CLOCK_C, 520, (255, 210, 150)) * 0.08 * ease(i / 60)
        lines_on(f, n, True)
        return grain(vignette(f, 0.35), n, 5)
    # him, as the black gradually turns to warm cream
    j = i - 72
    k = ease(j / 40)
    f = solid(mix((10, 13, 18), CREAM, k))
    f += glow((1250, 300), 900, (255, 236, 200)) * 0.25 * k
    p = front_pose().copy()
    cool = p[..., :3] * np.array([0.36, 0.44, 0.6], np.float32)
    p[..., :3] = cool * (1 - k) + p[..., :3] * k
    bob = int(round(1.5 * math.sin(2 * math.pi * (j / FPS) / 2.4)))
    over(f, p.astype(np.uint8), 640 - p.shape[1] // 2, 1080 - p.shape[0] + 6 + bob)
    lines_on(f, n, k < 0.5, (1340, 560))
    return grain(f, n, 3)


# ---------- S09: cut to black, two lines; fade to cream; the end card ----------

@lru_cache(maxsize=1)
def icon_rgba():
    a = cv2.imread(str(ROOT / "assets/original/lookback_icon.png"), cv2.IMREAD_UNCHANGED)
    a = cv2.cvtColor(a, cv2.COLOR_BGRA2RGBA) if a.shape[2] == 4 else np.dstack([cv2.cvtColor(a, cv2.COLOR_BGR2RGB), np.full(a.shape[:2], 255, np.uint8)])
    s = 200
    a = cv2.resize(a, (s, s), interpolation=cv2.INTER_AREA)
    m = np.zeros((s, s), np.uint8)
    rad = 46
    cv2.rectangle(m, (rad, 0), (s - rad, s), 255, -1); cv2.rectangle(m, (0, rad), (s, s - rad), 255, -1)
    for (px, py) in [(rad, rad), (s - rad, rad), (rad, s - rad), (s - rad, s - rad)]:
        cv2.circle(m, (px, py), rad, 255, -1, cv2.LINE_AA)
    a[..., 3] = (a[..., 3].astype(np.float32) * m / 255).astype(np.uint8)
    return a


def s09(i, n):
    k = ease((i - 76) / 20)                              # fade to cream
    f = solid((0, 0, 0)) * (1 - k) + paper_bg(CREAM) * k
    out = 1 - ease((i - 68) / 8)
    title(f, "It might not change your life.", 480, fade_in_out(i, 6, 999, 8) * out, 76, CREAM)
    title(f, "But someday, looking back might make you smile.", 590, fade_in_out(i, 30, 999, 8) * out, 76, CREAM)
    if i >= 92:
        k1, k2, k3 = ease((i - 92) / 10), ease((i - 100) / 10), ease((i - 110) / 10)
        ic = icon_rgba()
        over(f, ic, 960 - ic.shape[1] // 2, 250, k1)
        title(f, "lookback.", 600, k1, 150, INK, SERIF)
        title(f, "For the life happening in between.", 730, k2, 60, INK, SERIF_IT)
        title(f, "Available now.", 820, k3, 48, (110, 96, 80), SERIF_MED)
    return grain(f, n, 3)


RENDER = {"S03": s03, "S04": s04, "S05": s05, "S06": s06, "S07": s07, "S08": s08, "S09": s09}


def render(names):
    tag = "_clean" if CLEAN else ""
    for name in names:
        a, b = SHOTS[name]
        w = Writer(ROOT / f"renders/shots/{name}{tag}.mp4")
        for n in range(a, b):
            w.write(RENDER[name](n - a, n))
        print(name, w.close())


if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if a in SHOTS] or list(SHOTS)
    render(want)
