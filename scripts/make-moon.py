"""The full moon drawn in the night sky: public/moon-v1.png.

A 240x240 RGBA texture (the moon is about 60px wide in the painting, so 4x
for sharp screens). The maria sit where they are on the real full moon as
seen from the northern hemisphere, so it reads as *the* moon at a glance:
Oceanus Procellarum and Mare Imbrium on the left, Serenitatis and
Tranquillitatis in the middle, Crisium near the right edge, and the bright
crater Tycho near the bottom with its rays. Soft limb darkening and a
feathered rim keep it from looking like a flat sticker.

Run with the system Python (PIL 11 is installed):
    /usr/bin/python3 scripts/make-moon.py
If the result changes, bump the filename (moon-v2.png...) here and in
src/Backdrop.jsx: images are cached for 30 days.
"""

import math
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

SIZE = 240
R = 114  # disc radius; the rest is room for the feathered rim
C = SIZE / 2
OUT = Path(__file__).resolve().parent.parent / 'public' / 'moon-v1.png'

random.seed(7)

HIGHLAND = (240, 234, 216)
MARE = (128, 128, 126)

# (x, y, rx, ry, darkness) in units of the disc radius, y pointing down.
MARIA = [
    (-0.58, 0.02, 0.30, 0.48, 0.72),   # Oceanus Procellarum
    (-0.32, -0.36, 0.30, 0.25, 0.85),  # Mare Imbrium
    (0.12, -0.36, 0.17, 0.16, 0.85),   # Mare Serenitatis
    (0.27, -0.06, 0.21, 0.19, 0.85),   # Mare Tranquillitatis
    (0.63, -0.26, 0.11, 0.10, 0.9),    # Mare Crisium
    (0.52, 0.16, 0.12, 0.17, 0.7),     # Mare Fecunditatis
    (0.31, 0.30, 0.08, 0.09, 0.7),     # Mare Nectaris
    (-0.18, 0.36, 0.18, 0.13, 0.62),   # Mare Nubium
    (-0.50, 0.40, 0.09, 0.09, 0.7),    # Mare Humorum
    (-0.02, -0.12, 0.08, 0.07, 0.6),   # Mare Vaporis
    (-0.05, -0.68, 0.36, 0.05, 0.38),  # Mare Frigoris
    (-0.08, -0.02, 0.10, 0.12, 0.45),  # Sinus Medii, linking the middle
]


def blob(draw, x, y, rx, ry, value):
    """An irregular mare: a cluster of overlapping ellipses, not one oval."""
    for _ in range(9):
        jx = x + random.uniform(-0.35, 0.35) * rx
        jy = y + random.uniform(-0.35, 0.35) * ry
        sx = rx * random.uniform(0.55, 0.9)
        sy = ry * random.uniform(0.55, 0.9)
        box = (C + (jx - sx) * R, C + (jy - sy) * R, C + (jx + sx) * R, C + (jy + sy) * R)
        draw.ellipse(box, fill=value)


# Maria mask: 0 = highland, 255 = darkest mare.
maria = Image.new('L', (SIZE, SIZE), 0)
d = ImageDraw.Draw(maria)
for x, y, rx, ry, dark in MARIA:
    blob(d, x, y, rx, ry, int(255 * dark))
maria = maria.filter(ImageFilter.GaussianBlur(5))
# Break up the edges with noise so the shores aren't smooth curves.
grain = Image.effect_noise((SIZE, SIZE), 60).filter(ImageFilter.GaussianBlur(2.2))
maria = ImageChops.multiply(maria, grain.point(lambda v: min(255, 120 + v)))
maria = maria.filter(ImageFilter.GaussianBlur(1.6))

img = Image.composite(Image.new('RGB', (SIZE, SIZE), MARE), Image.new('RGB', (SIZE, SIZE), HIGHLAND), maria)

# Bright rayed craters: Tycho (bottom), Copernicus, Kepler, Aristarchus.
rays = Image.new('L', (SIZE, SIZE), 0)
rd = ImageDraw.Draw(rays)
tycho = (C - 0.12 * R, C + 0.66 * R)
for _ in range(34):
    a = random.uniform(0, 2 * math.pi)
    length = random.uniform(0.25, 0.9) * R
    end = (tycho[0] + math.cos(a) * length, tycho[1] + math.sin(a) * length)
    rd.line([tycho, end], fill=random.randint(35, 75), width=2)
rays = rays.filter(ImageFilter.GaussianBlur(2.5))
for (x, y, s, v) in [(-0.12, 0.66, 0.045, 255), (-0.25, -0.08, 0.035, 200),
                     (-0.48, -0.06, 0.025, 170), (-0.62, -0.22, 0.025, 230)]:
    rd.ellipse((C + (x - s) * R, C + (y - s) * R, C + (x + s) * R, C + (y + s) * R), fill=v)
rays = rays.filter(ImageFilter.GaussianBlur(1.2))
img = Image.composite(Image.new('RGB', (SIZE, SIZE), (250, 247, 236)), img, rays)

# Fine surface grain and a few small craters.
fine = Image.effect_noise((SIZE, SIZE), 18).filter(ImageFilter.GaussianBlur(0.7))
img = ImageChops.multiply(img, Image.merge('RGB', [fine.point(lambda v: min(255, 200 + v // 2))] * 3))
# Mid-scale mottling, so the highlands aren't one flat cream.
mottle = Image.effect_noise((SIZE // 6, SIZE // 6), 40).resize((SIZE, SIZE), Image.BICUBIC)
mottle = mottle.filter(ImageFilter.GaussianBlur(3)).point(lambda v: min(255, 205 + v // 4))
img = ImageChops.multiply(img, Image.merge('RGB', [mottle] * 3))
img = img.filter(ImageFilter.GaussianBlur(0.5))

# Gentle limb darkening (a full moon is nearly flat-lit, so keep it light).
limb = Image.new('L', (SIZE, SIZE), 255)
lp = limb.load()
for py in range(SIZE):
    for px in range(SIZE):
        r = math.hypot(px + 0.5 - C, py + 0.5 - C) / R
        if r < 1:
            lp[px, py] = int(255 * (1 - 0.18 * r ** 4))
img = ImageChops.multiply(img, Image.merge('RGB', [limb] * 3))

# Disc alpha with a feathered rim (about 1.5px once drawn on screen).
alpha = Image.new('L', (SIZE, SIZE), 0)
ImageDraw.Draw(alpha).ellipse((C - R, C - R, C + R, C + R), fill=255)
alpha = alpha.filter(ImageFilter.GaussianBlur(1.3))

img.putalpha(alpha)
img.save(OUT, optimize=True)
print('wrote', OUT, OUT.stat().st_size, 'bytes')
