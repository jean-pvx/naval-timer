"""Masks for the time-of-day backdrop, in the shared 1542x946 crop.

  public/naval-mask-v2.png  Naval's silhouette (head, body, robe, down to the
  public/naval-open-eyes-mask-v2.png
                            lotus), one per painting. Backdrop.jsx lays a
                            copy of the painting, cut to this shape, over the
                            time-of-day tints, so he stays the clearest thing
                            on screen (issue #14).
  public/sky-mask-v2.png    The open sky: bright sky between the leaves,
                            above the mountains, never Naval. The moon is
                            drawn through it, so it rises from behind the
                            mountains, slips behind the leaves and sets
                            behind the far ridge (issue #13).
  src/sunGlow.js            The sun glow's shape, measured from the painting:
                            the night grade uses it to cancel the glow.

Run from the repo root:  python3 scripts/make-scene-masks.py
Needs Pillow and numpy. Same output every run. If a mask changes, bump the
-vN in its filename here and in Backdrop.jsx / App.css: images are cached
for 30 days (public/_headers).
"""
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CLOSED = 'public/naval-meditating-1542.jpg'
OPEN = 'public/naval-open-eyes-1542.jpg'
NAVAL_OUT = 'public/naval-mask-v2.png'
NAVAL_OPEN_OUT = 'public/naval-open-eyes-mask-v2.png'
SKY_OUT = 'public/sky-mask-v2.png'
GLOW_OUT = 'src/sunGlow.js'
W, H = 1542, 946


def luminance(path):
    a = np.asarray(Image.open(path).convert('RGB')).astype(float)
    return a, a @ [0.299, 0.587, 0.114]


def to_img(mask):
    return Image.fromarray((mask * 255).astype('uint8'))


def fill_holes(mask):
    """Everything the outside can't reach is inside: face highlights, knees."""
    img = to_img(mask)
    padded = Image.new('L', (W + 2, H + 2), 0)
    padded.paste(img, (1, 1))
    ImageDraw.floodfill(padded, (0, 0), 64)
    return np.asarray(padded)[1:-1, 1:-1] != 64


rgb, lum = luminance(CLOSED)
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
yy, xx = np.mgrid[0:H, 0:W]

# --- Naval -----------------------------------------------------------------
# He's dark against a bright sky: every pixel darker than the sky, inside his
# box, connected to his chest. The box stops at the top of the lotus, where
# the dark seat and rocks would carry the fill off across the ground.
LOTUS_TOP = 745
# Pockets of sky enclosed by his outline: under his left earlobe, and the
# sliver between his right arm and his body (x, y, rx, ry).
SKY_POCKETS = [(816, 352, 16, 16), (683, 556, 24, 50)]


def silhouette(rgb, lum):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    dark = (lum < 170) & (yy > 180) & (yy < LOTUS_TOP) & (xx > 470) & (xx < 1070)
    # An opening cuts the thin links where twigs touch his hair.
    img = to_img(dark).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
    ImageDraw.floodfill(img, (760, 560), 128)
    mask = np.asarray(img) == 128
    # Close small notches at the edge (bright highlights on a shoulder or
    # knee), then fill what's enclosed.
    closed = np.asarray(to_img(mask).filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.MinFilter(15))) > 128
    filled = fill_holes(closed)
    # But bits of sky get enclosed too: the sliver between his right arm and
    # his body, and the patch under his left earlobe. Drop sky from what the
    # closing and filling added. The sky there runs from pale gold to peach
    # and cream: light, warm and only mildly saturated. His skin highlights
    # are blue (b > r) and the robe's are deep orange (b far below g).
    # Only in those two spots: elsewhere the same colours are his skin
    # highlights (forehead, shoulder) and the robe's gold edge.
    lum_ = rgb @ [0.299, 0.587, 0.114]
    sky_like = (r > 225) & (g > 170) & (b > 80) & (b < g - 30)
    pale = (lum_ > 165) & (r > b) & (g > 150) & (b > 95) & (r - b < 150)
    pockets = np.zeros_like(mask)
    for (cx, cy, rx, ry) in SKY_POCKETS:
        pockets |= pale & (((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 < 1)
    filled &= ~((sky_like | pockets) & ~mask)
    pockets &= ~mask
    # The sunlit rim of the robe on his left shoulder and left knee is as
    # bright as the sky; it's orange, the sky beside it is pale. Patched by
    # hand: orange pixels in those two spots are robe.
    for (cx, cy, rx, ry) in [(652, 405, 24, 14), (540, 662, 30, 14)]:
        spot = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 < 1
        filled |= spot & (r > 180) & (b < 120) & (g < 200)
    filled = np.asarray(to_img(filled).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))) > 128
    # The final fill would close the arm-gap pocket again (it's fully
    # enclosed), so the two pockets are taken out after it too.
    return fill_holes(filled) & ~pockets & (yy < LOTUS_TOP)


def save_mask(mask, path):
    # Pull the edge in 1px, then feather it, so no sky glow rides along the
    # rim. The robe meets the lotus in a short fade, not a cut line.
    soft = to_img(mask).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.6))
    fade = np.clip((LOTUS_TOP - yy) / 14, 0, 1)
    alpha = (np.asarray(soft).astype(float) * fade).astype('uint8')
    white = np.full_like(alpha, 255)
    Image.fromarray(np.dstack([white, alpha]), 'LA').save(path, optimize=True)
    print(f'{path}: {mask.sum()} px of Naval')


# The eyes-open painting is a separate canvas: same crop, but its outline
# sits a few pixels off. Each painting gets its own mask.
naval = silhouette(rgb, lum)
rgb_open, lum_open = luminance(OPEN)
naval_open = silhouette(rgb_open, lum_open)
overlap = (naval & naval_open).sum() / (naval | naval_open).sum()
assert overlap > 0.95, f'the two silhouettes barely overlap ({overlap:.0%})'
save_mask(naval, NAVAL_OUT)
save_mask(naval_open, NAVAL_OPEN_OUT)

# --- Open sky --------------------------------------------------------------
# Bright, golden (not the red leaves), above the mountains, not Naval. The
# horizon follows the ridges by hand: their haze is as bright as the sky.
HORIZON = [
    (0, 365), (130, 365), (175, 430), (200, 498), (260, 505), (300, 515), (380, 532),
    (460, 540), (560, 545), (700, 548), (900, 470), (960, 478), (1010, 495), (1045, 515),
    (1075, 482), (1105, 448), (1140, 432), (1190, 432), (1230, 440), (W, 440),
]
hx, hy = zip(*HORIZON)
horizon = np.interp(np.arange(W), hx, hy)
sky = (lum > 165) & (g / np.maximum(r, 1) > 0.55) & (b < g)
sky &= yy < horizon[None, :]
sky &= ~np.asarray(to_img(naval | naval_open).filter(ImageFilter.MaxFilter(7)), dtype=bool)
# Keep only solid sky: no single pixels between leaves.
sky = np.asarray(to_img(sky).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))) > 128
to_img(sky).filter(ImageFilter.GaussianBlur(1.5)).save(SKY_OUT, optimize=True)
print(f'{SKY_OUT}: {sky.mean():.0%} of the painting is open sky')

# --- Sun glow --------------------------------------------------------------
# How bright the sky is at each distance from the sun (behind Naval's head),
# relative to the sky far from it. The night grade multiplies by the inverse,
# so the glow and its spill are gone and the sky reads evenly dark.
SUN = (766, 340)
ASPECT = 1.25  # the glow is wider than tall
dist = np.hypot((xx - SUN[0]) / ASPECT, yy - SUN[1])
radii = list(range(0, 800, 40))
profile = []
for r0 in radii:
    ring = sky & (dist >= r0) & (dist < r0 + 40)
    profile.append(float(np.median(lum[ring])) if ring.sum() > 200 else None)
known = [(rad, p) for rad, p in zip(radii, profile) if p is not None]
floor = min(p for _, p in known)
# Fill gaps (rings hidden behind Naval) from the nearest measured ring.
filled = []
for rad, p in zip(radii, profile):
    if p is None:
        p = min(known, key=lambda k: abs(k[0] - rad))[1]
    filled.append(p)
# Monotonic: never brighter farther out.
for i in range(1, len(filled)):
    filled[i] = min(filled[i], filled[i - 1])
stops = [(rad + 20, round(floor / p, 3)) for rad, p in zip(radii, filled)]
print('sun glow profile:', [(rad, round(p)) for rad, p in zip(radii, filled)])

lines = [
    '// Generated by scripts/make-scene-masks.py — do not edit by hand.',
    '// The sun glow behind Naval, measured from the painting: its centre and',
    '// width/height ratio in 1542x946 painting space, and how much to darken',
    '// each distance from it (radius in px, multiplier) to cancel it at night.',
    f'export const SUN_GLOW = {{ x: {SUN[0]}, y: {SUN[1]}, aspect: {ASPECT} }}',
    'export const SUN_GLOW_STOPS = [',
]
lines += [f'  [{rad}, {m}],' for rad, m in stops]
lines += [']', '']
open(GLOW_OUT, 'w').write('\n'.join(lines))
print(f'{GLOW_OUT}: {len(stops)} stops')
