# How far every point is from the edge of each numeral (dp, + inside), for `hardcover-diary.py`. Needs pillow, scipy, fonttools: python3 digit-shapes.py font.ttf out-dir
import sys, tempfile, numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter
font, out = sys.argv[1:3]; K = 4  # finer than the mesh
# The typeface's lining figures (all of one height), put in the place of its old-style ones.
tt = TTFont(font); g = tt['GSUB'].table; swap = {}
for fr in g.FeatureList.FeatureRecord:
    if fr.FeatureTag == 'lnum':
        for li in fr.Feature.LookupListIndex:
            for st in g.LookupList.Lookup[li].SubTable: swap.update(getattr(getattr(st, 'ExtSubTable', st), 'mapping', {}))
for table in tt['cmap'].tables:
    for d in '0123456789':
        if ord(d) in table.cmap: table.cmap[ord(d)] = swap.get(table.cmap[ord(d)], table.cmap[ord(d)])
font = tempfile.mktemp('.ttf'); tt.save(font)
def sheet(size, cw, ch, turned):
    R = 7*K; f = ImageFont.truetype(font, size*R); rows = []
    for d in '0123456789':
        im = Image.new('L', (round(cw*R), round(ch*R))); ImageDraw.Draw(im).text((cw*R/2, ch*R/2+size*R*.315), d, font=f, fill=255, anchor='ms')
        if turned: im = im.transpose(Image.ROTATE_90)
        a = np.array(im) > 127; s = (edt(a)-edt(~a))/R
        rows.append(gaussian_filter(s, K*.8)[K//2::K, K//2::K].astype('f4'))
    return np.concatenate(rows, 1), {d: f.getlength(d)/R/size for d in '0123456789'}
for name, a in {'cover': (62, 42, 56, False), 'spine': (42, 30, 38, True)}.items():
    s, adv = sheet(*a); np.save(f'{out}/{name}-digits.npy', s); print(name, s.shape, s.max(0).max(), {k: round(v, 3) for k, v in adv.items()})
