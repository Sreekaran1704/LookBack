"""Cut each pose out of the expression sheet (cream background -> alpha).

Background = cream pixels connected to the cell border, plus enclosed cream holes larger than
HOLE_MIN (gaps under arms, between chair legs). Small enclosed cream (eye whites, teeth) stays.
Output: assets/derived/poses/<name>.png (RGBA, original resolution) and a review sheet.
"""
import cv2
import numpy as np
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHEET = ROOT / "assets/original/expression_sheet.png"
OUT = ROOT / "assets/derived/poses"
OUT.mkdir(parents=True, exist_ok=True)

# x, y, w, h from connected components on the sheet (see reports/asset-inventory.md)
POSES = {
    "front": (17, 15, 318, 345),
    "threeq": (352, 17, 251, 342),
    "typing": (10, 370, 303, 345),
    "lean": (331, 417, 373, 299),
    "stare": (723, 370, 340, 345),
    "grin": (1090, 370, 349, 344),
    "frantic": (9, 727, 441, 336),
    "headdown": (466, 813, 447, 229),
    "upside": (957, 736, 479, 336),
}
PAD = 6
TOL = 34          # summed BGR distance from the local cream
HOLE_MIN = 900    # enclosed cream regions bigger than this are background


def cut(name, box, im):
    x, y, w, h = box
    x0, y0 = max(0, x - PAD), max(0, y - PAD)
    cell = im[y0:y + h + PAD, x0:x + w + PAD].copy()
    cream = np.median(np.concatenate([cell[0], cell[-1], cell[:, 0], cell[:, -1]]), axis=0)
    d = np.abs(cell.astype(int) - cream.astype(int)).sum(2)
    near = (d < TOL).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(near, connectivity=4)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
    bgm = np.zeros(near.shape, bool)
    for i in range(1, n):
        if i in border or st[i, 4] > HOLE_MIN:
            bgm |= lab == i
    alpha = (~bgm).astype(np.float32)
    # soft edge: erode 1 px then feather, so no cream halo on the hair
    alpha = cv2.erode(alpha, np.ones((2, 2), np.uint8))
    alpha = cv2.GaussianBlur(alpha, (3, 3), 0.7)
    rgba = np.dstack([cell, (alpha * 255).astype(np.uint8)])
    cv2.imwrite(str(OUT / f"{name}.png"), rgba)
    return rgba


def main():
    im = cv2.imread(str(SHEET))
    tiles = []
    for name, box in POSES.items():
        rgba = cut(name, box, im)
        # review tile: on magenta, so halos show
        a = rgba[..., 3:4] / 255.0
        bg = np.zeros_like(rgba[..., :3]); bg[:] = (180, 40, 200)
        t = (rgba[..., :3] * a + bg * (1 - a)).astype(np.uint8)
        t = cv2.copyMakeBorder(t, 0, 360 - t.shape[0], 0, 0, cv2.BORDER_CONSTANT, value=(0, 0, 0)) if t.shape[0] < 360 else t[:360]
        tiles.append(cv2.resize(t, (int(t.shape[1] * 360 / t.shape[0]), 360)))
    cv2.imwrite(str(ROOT / "reports/qc/poses_review.png"), np.hstack(tiles))


if __name__ == "__main__":
    main()
