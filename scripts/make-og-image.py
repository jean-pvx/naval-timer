"""Builds the link-preview image (Open Graph / X card) from the eyes-closed
painting: 1200x630, "Naval Timer" in the timer's Georgia serif on the left,
over a soft dark fade so it stays legible at thumbnail size.

Run from the project root:  python3 scripts/make-og-image.py
Output name is versioned (public/_headers caches images for 30 days, and
Reddit/X/WhatsApp cache previews too), so bump OUT_NAME when it changes.
"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter

SRC = 'assets/naval-meditating-original.png'
OUT_NAME = 'og-naval-timer-v2.jpg'
W, H = 1200, 630

GEORGIA = '/System/Library/Fonts/Supplemental/Georgia.ttf'
SANS = '/System/Library/Fonts/HelveticaNeue.ttc'
CREAM = (245, 239, 230)

src = Image.open(SRC).convert('RGB')  # 1662x946, Naval at ~53.6% of width
# Full width, trimmed top/bottom to 1200:630. Keep more sky than ground so
# the head isn't crowded against the top edge.
crop_h = round(src.width * H / W)
top = round((src.height - crop_h) * 0.35)
img = src.crop((0, top, src.width, top + crop_h)).resize((W, H), Image.LANCZOS)

# Same overall dimming the site uses behind the timer, a bit lighter.
img = Image.blend(img, Image.new('RGB', (W, H), (8, 6, 5)), 0.22)

# Left-to-right fade behind the title, ending before Naval.
fade = Image.new('L', (W, H), 0)
fd = ImageDraw.Draw(fade)
for x in range(W):
    t = max(0.0, 1 - x / (W * 0.48))
    fd.line([(x, 0), (x, H)], fill=round(205 * t ** 1.6))
img = Image.composite(Image.new('RGB', (W, H), (10, 7, 5)), img, fade)

draw = ImageDraw.Draw(img)
title_font = ImageFont.truetype(GEORGIA, 104)
tag_font = ImageFont.truetype(SANS, 22)

x0 = 70
lines = ['Naval', 'Timer']
line_h = 112
block_top = 182
# Soft shadow so the serif holds up over the brightest part of the sky.
shadow = Image.new('L', (W, H), 0)
sd = ImageDraw.Draw(shadow)
for i, line in enumerate(lines):
    sd.text((x0 + 2, block_top + i * line_h + 3), line, font=title_font, fill=170)
shadow = shadow.filter(ImageFilter.GaussianBlur(8))
img = Image.composite(Image.new('RGB', (W, H), (0, 0, 0)), img, shadow)
draw = ImageDraw.Draw(img)
for i, line in enumerate(lines):
    draw.text((x0, block_top + i * line_h), line, font=title_font, fill=CREAM)

# Accent rule + tagline, letter-spaced like the site's small caps labels.
rule_y = block_top + len(lines) * line_h + 30
draw.line([(x0 + 4, rule_y), (x0 + 64, rule_y)], fill=(227, 161, 92), width=3)


def spaced(text, spacing, y):
    x = x0 + 4
    for ch in text:
        draw.text((x, y), ch, font=tag_font, fill=(245, 239, 230, 220))
        x += draw.textlength(ch, font=tag_font) + spacing


# Two lines: on one line the tagline would run past the dark fade onto Naval.
spaced('A POMODORO TIMER', 3, rule_y + 24)
spaced("WITH NAVAL'S WISDOM", 3, rule_y + 56)

img.save(f'public/{OUT_NAME}', 'JPEG', quality=86, optimize=True, progressive=True)
print('wrote', f'public/{OUT_NAME}', img.size)
