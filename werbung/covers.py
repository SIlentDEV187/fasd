#!/usr/bin/env python3
"""Cover (9:16) und Thumbnail (16:9) fuer das Werbevideo. Erwartet _work/cover_src.png."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tiktoks"))
from PIL import Image, ImageDraw
import werbung as A

W, H = 1080, 1920
bg = Image.open('_work/cover_src.png').convert('RGBA')

# 9:16 Cover
ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
d.rectangle([0, 0, W, H], fill=(0, 0, 0, 70))
d.rounded_rectangle([90, 150, 990, 400], radius=44, fill=(255, 255, 255, 245))
A.tc(d, W / 2, 175, "Anzhelikas", A.F(A.FK, 110), A.BLUE + (255,))
A.tc(d, W / 2, 305, "Gebäudereinigung & Entrümpelung", A.F(A.FB, 50), A.DARK + (255,))
y = 760
for ln, hl in [("FENSTER", False), ("WIEDER", False), ("KLAR!", True)]:
    f = A.F(A.FK, 150); w = d.textlength(ln, font=f)
    if hl:
        d.rounded_rectangle([W / 2 - w / 2 - 30, y - 6, W / 2 + w / 2 + 30, y + 170], radius=30, fill=A.BLUE + (255,))
        A.tc(d, W / 2, y, ln, f, (255, 255, 255, 255))
    else:
        A.tc(d, W / 2, y, ln, f, (255, 255, 255, 255), stroke=10)
    y += 180
for (x, yy, r) in [(820, 560, 46), (250, 640, 30), (900, 720, 26), (700, 480, 22)]:
    A.sparkle(d, x, yy, r, 1)
d.rounded_rectangle([170, 1330, 910, 1420], radius=45, fill=A.MINT + (255,))
A.tc(d, W / 2, 1345, "Kostenlose Besichtigung", A.F(A.FK, 54), (255, 255, 255, 255))
A.tc(d, W / 2, 1450, "Bremen · Blumenthal & Umgebung", A.F(A.FB, 52), (255, 255, 255, 255), stroke=6)
A.tc(d, W / 2, 1530, A.PHONE, A.F(A.FK, 90), (255, 255, 255, 255), stroke=8, sf=A.BLUE + (255,))
c = bg.copy(); c.alpha_composite(ov); c.convert('RGB').save('out/werbung_cover_9x16.jpg', quality=93)

# 16:9 Thumbnail
TW, TH = 1280, 720
crop = bg.crop((0, 300, 1080, 908)).resize((TW, TH))
ov = Image.new('RGBA', (TW, TH), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
for i in range(820):
    d.line([(i, 0), (i, TH)], fill=(0, 0, 0, int(185 * (1 - i / 820) ** 0.8)))
d.text((60, 50), "Anzhelikas", font=A.F(A.FK, 92), fill=A.BLUE + (255,), stroke_width=6, stroke_fill=(255, 255, 255, 255))
d.text((62, 155), "Gebäudereinigung & Entrümpelung", font=A.F(A.FB, 44), fill=(255, 255, 255, 255), stroke_width=4, stroke_fill=(0, 0, 0, 200))
d.text((60, 250), "FENSTER", font=A.F(A.FK, 120), fill=(255, 255, 255, 255), stroke_width=8, stroke_fill=(0, 0, 0, 230))
f = A.F(A.FK, 120); w = d.textlength("WIEDER KLAR!", font=f)
d.rounded_rectangle([40, 385, 40 + w + 40, 525], radius=26, fill=A.BLUE + (255,))
d.text((60, 390), "WIEDER KLAR!", font=f, fill=(255, 255, 255, 255))
d.text((62, 560), "Bremen-Blumenthal · " + A.PHONE, font=A.F(A.FB, 48), fill=(255, 255, 255, 255), stroke_width=4, stroke_fill=(0, 0, 0, 220))
d.rounded_rectangle([60, 630, 116 + d.textlength("Kostenlose Besichtigung", font=A.F(A.FK, 40)), 700], radius=35, fill=A.MINT + (255,))
d.text((88, 641), "Kostenlose Besichtigung", font=A.F(A.FK, 40), fill=(255, 255, 255, 255))
for (x, yy, r) in [(1050, 140, 44), (1180, 300, 30), (950, 380, 24)]:
    A.sparkle(d, x, yy, r, 1)
t = crop.copy(); t.alpha_composite(ov); t.convert('RGB').save('out/werbung_thumbnail_16x9.jpg', quality=93)

s = Image.new('RGB', (TW + 405, TH)); s.paste(t.convert('RGB'), (0, 0)); s.paste(c.convert('RGB').resize((405, 720)), (TW, 0))
os.makedirs('_check', exist_ok=True); s.save('_check/covers.png')
