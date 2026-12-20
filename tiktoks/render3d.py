#!/usr/bin/env python3
"""Runde 2: gleiche Untertitel/Stimme wie render.py, aber mit animiertem 3D-Hintergrund:
- Partikel-Objekt (2600 Punkte), dreht sich in 3D und morpht zwischen Formen
- Sternenfeld mit Kamerafahrt (Warp)
- fliessende Polarlicht-Baender
Dazu Cover (9:16) und YouTube-Thumbnail (16:9) sowie posting.md.

Aufruf: python3 render3d.py OUTDIR [slug ...]
"""
import math, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render as R
from scripts2 import VIDEOS2

W, H = R.W, R.H
LW, LH = 540, 960           # Render-Aufloesung fuer den Hintergrund
N = 2600
OBJ_CY = 780                # Mitte des Objekts (volle Aufloesung)


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


# ------------------------------------------------------------ Formen
def fib_sphere(n, rng):
    i = np.arange(n) + 0.5
    phi = np.arccos(1 - 2 * i / n)
    th = np.pi * (1 + 5 ** 0.5) * i
    p = np.stack([np.cos(th) * np.sin(phi), np.cos(phi), np.sin(th) * np.sin(phi)], 1)
    return p[rng.permutation(n)]


def shape(name, rng):
    if name == "sphere":
        return fib_sphere(N, rng) * 0.95
    if name == "torus":
        u = rng.uniform(0, 2 * np.pi, N); v = rng.uniform(0, 2 * np.pi, N)
        R0, r0 = 0.78, 0.26
        return np.stack([(R0 + r0 * np.cos(v)) * np.cos(u), r0 * np.sin(v), (R0 + r0 * np.cos(v)) * np.sin(u)], 1)
    if name == "brain":
        s = fib_sphere(N, rng)
        side = np.where(s[:, 0] >= 0, 1, -1)
        th = np.arctan2(s[:, 2], s[:, 0]); ph = np.arccos(np.clip(s[:, 1], -1, 1))
        wr = 1 + 0.07 * np.sin(9 * th) * np.sin(7 * ph) + 0.04 * np.sin(17 * ph + 3 * th)
        p = s * wr[:, None] * np.array([0.5, 0.62, 0.85])
        p[:, 0] += side * 0.47
        return p
    if name == "heart":
        t = rng.uniform(0, 2 * np.pi, N)
        r = np.sqrt(rng.uniform(0.75, 1.0, N))
        x = 16 * np.sin(t) ** 3
        y = 13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)
        z = rng.uniform(-1, 1, N) * 5.5 * np.sqrt(np.clip(1 - r ** 2 + 0.15, 0, 1))
        return np.stack([x * r, y * r + 2, z], 1) / 17.0
    if name == "twin":
        s = fib_sphere(N, rng) * 0.46
        side = np.where(np.arange(N) % 2 == 0, 1, -1)
        s[:, 0] += side * 0.55
        return s
    if name == "helix":
        t = rng.uniform(-1, 1, N)
        strand = rng.integers(0, 3, N)
        a = t * 3 * np.pi + np.where(strand == 1, np.pi, 0)
        rad = np.where(strand == 2, rng.uniform(-0.45, 0.45, N), 0.45)
        a = np.where(strand == 2, np.round(t * 12) / 12 * 3 * np.pi, a)
        return np.stack([rad * np.cos(a), t * 1.15, rad * np.sin(a)], 1)
    if name == "peak":
        g = int(math.sqrt(N)) + 1
        xs, zs = np.meshgrid(np.linspace(-1.2, 1.2, g), np.linspace(-1.0, 1.0, g))
        x = xs.ravel()[:N]; z = zs.ravel()[:N]
        y = 0.95 * np.exp(-((x - 0.15) ** 2 + z ** 2) * 3.2) + 0.25 * np.exp(-((x + 0.7) ** 2 + z ** 2) * 6) - 0.45
        return np.stack([x, y, z], 1)
    raise ValueError(name)


class Scene3D(R.Scene):
    rings = False

    def __init__(self, v, words, dur):
        super().__init__(v, words, dur)
        rng = np.random.default_rng(v["nr"])
        self.shapes = [shape(s, rng) for s in v["shapes"]]
        self.jit = rng.normal(0, 1, (N, 3)).astype(np.float32)
        self.phase = rng.uniform(0, 6.28, N)
        # Sterne
        self.st = np.stack([rng.uniform(-1, 1, 500), rng.uniform(-1.8, 1.8, 500), rng.uniform(0.05, 1, 500)], 1)
        yy, xx = np.mgrid[0:LH // 4, 0:LW // 4].astype(np.float32)
        self.ly, self.lx = yy / (LH // 4), xx / (LW // 4)
        self.acc3 = self.acc / 255.0
        self.sec = np.clip(self.bg2 / 255.0 * 2.2, 0, 1)

    def network(self, draw, t):
        pass  # ersetzt durch 3D

    def object_points(self, t):
        k = len(self.shapes) - 1
        u = np.clip(t / max(self.dur - 2.0, 1), 0, 0.9999) * k
        i = int(u); f = smooth((u - i - 0.55) / 0.45)  # halten, dann morphen
        p = self.shapes[i] * (1 - f) + self.shapes[min(i + 1, k)] * f
        # Atmen + Schwebeteilchen beim Morph
        burst = math.sin(math.pi * f) * 0.35
        p = p + self.jit * (0.012 + burst * 0.08)
        p = p * (1 + 0.025 * np.sin(t * 2.2 + self.phase))[:, None]
        # Rotation
        a = 0.85 * math.sin(t * 0.42) + 0.25 * math.sin(t * 0.17); b = 0.35 * math.sin(t * 0.3) + 0.15
        ca, sa, cb, sb = math.cos(a), math.sin(a), math.cos(b), math.sin(b)
        x = p[:, 0] * ca + p[:, 2] * sa; z = -p[:, 0] * sa + p[:, 2] * ca; y = p[:, 1]
        y, z = y * cb - z * sb, y * sb + z * cb
        return x, y, z

    def background(self, t):
        sc = LW / W
        # Grundverlauf + Polarlicht auf Viertel-Aufloesung
        g = self.ly[..., None]
        base = (self.bg1 / 255.0) * (1 - g) + (self.bg2 / 255.0) * g * 0.55
        for j, (amp, fr, sp, yb, col) in enumerate([
            (0.07, 5.0, 0.7, 0.22, self.acc3), (0.09, 3.2, -0.5, 0.36, self.sec),
            (0.06, 7.0, 0.9, 0.62, self.acc3 * 0.8), (0.08, 4.1, -0.35, 0.82, self.sec)]):
            yc = yb + amp * np.sin(self.lx * fr + t * sp + j) + 0.03 * np.sin(self.lx * 13 - t * 1.3)
            band = np.exp(-((self.ly - yc) / 0.05) ** 2) * (0.55 + 0.45 * np.sin(self.lx * 6 + t * 1.1 + j * 2))
            base += col * band[..., None] * 0.22
        img = np.asarray(Image.fromarray((np.clip(base, 0, 1) * 255).astype(np.uint8)).resize((LW, LH), Image.BICUBIC),
                         dtype=np.float32) / 255.0
        buf = np.zeros((LH, LW, 3), np.float32)
        # Sterne (Warp)
        st = self.st.copy()
        st[:, 2] = (st[:, 2] - t * 0.12) % 1.0 + 0.02
        sx = (st[:, 0] / st[:, 2] * 0.35 + 0.5) * LW
        sy = (st[:, 1] / st[:, 2] * 0.35 * LW / LH + 0.5) * LH
        bri = np.clip(np.clip(1 - st[:, 2], 0, 1) ** 1.5 * 3.0, 0, 1.5)
        m = (sx >= 0) & (sx < LW - 1) & (sy >= 0) & (sy < LH - 1)
        ix, iy = sx[m].astype(int), sy[m].astype(int)
        sc_ = bri[m, None] * np.array([0.8, 0.85, 1.0])
        np.add.at(buf, (iy, ix), sc_)
        near = st[m, 2] < 0.35
        np.add.at(buf, (iy[near] + 1, ix[near]), sc_[near]); np.add.at(buf, (iy[near], ix[near] + 1), sc_[near])
        # Partikelobjekt
        x, y, z = self.object_points(t)
        cam = 3.0
        s = 1.0 / (cam - z)
        rad = 390 * sc * 2.8
        px = W / 2 * sc + x * s * rad
        py = OBJ_CY * sc - y * s * rad
        depth = np.clip((z + 1.2) / 2.4, 0, 1)
        mix = np.clip((y + 1) / 2, 0, 1)[:, None]
        col = self.acc3 * (1 - mix) + np.array([1.0, 1.0, 1.0]) * mix * 0.85 + self.sec * mix * 0.15
        col = col * (0.25 + 0.95 * depth)[:, None]
        tw = 0.75 + 0.25 * np.sin(t * 4 + self.phase)
        col *= tw[:, None]
        m = (px >= 1) & (px < LW - 2) & (py >= 1) & (py < LH - 2)
        ix, iy, c = px[m].astype(int), py[m].astype(int), col[m]
        np.add.at(buf, (iy, ix), c)
        big = depth[m] > 0.6
        np.add.at(buf, (iy[big], ix[big] + 1), c[big] * 0.6)
        np.add.at(buf, (iy[big] + 1, ix[big]), c[big] * 0.6)
        # Glow
        b8 = Image.fromarray((np.clip(buf, 0, 1) * 255).astype(np.uint8))
        glow = np.asarray(b8.filter(ImageFilter.GaussianBlur(7)), np.float32) / 255.0
        glow2 = np.asarray(b8.resize((LW // 4, LH // 4), Image.BILINEAR).filter(ImageFilter.GaussianBlur(6))
                           .resize((LW, LH), Image.BILINEAR), np.float32) / 255.0
        out = img + buf * 0.9 + glow * 2.2 + glow2 * 3.5
        # Vignette
        vy = np.linspace(-1, 1, LH)[:, None]; vx = np.linspace(-1, 1, LW)[None, :]
        out *= np.clip(1.15 - 0.35 * (vx ** 2 + vy ** 2), 0.3, 1)[..., None]
        out = (np.clip(out, 0, 1) * 255).astype(np.uint8)
        return Image.fromarray(out).resize((W, H), Image.BILINEAR)


# ------------------------------------------------------------ Cover & Thumbnail
def draw_lines(d, lines, hl, x, y, size, acc, align="center", maxw=None):
    for i, ln in enumerate(lines):
        s = size
        while maxw and d.textlength(ln, font=R.font(R.F_BLACK, s)) > maxw:
            s -= 4
        f = R.font(R.F_BLACK, s)
        w = d.textlength(ln, font=f)
        xx = x - w / 2 if align == "center" else x
        if i == hl:
            d.rounded_rectangle([xx - 22, y - 4, xx + w + 22, y + s * 1.12], radius=22, fill=acc + (255,))
            d.text((xx, y), ln, font=f, fill=(10, 10, 10, 255))
        else:
            d.text((xx, y), ln, font=f, fill=(255, 255, 255, 255), stroke_width=9, stroke_fill=(0, 0, 0, 230))
        y += s * 1.22
    return y


def make_covers(v, sc, outdir):
    acc = tuple(int(c) for c in sc.acc)
    lines = v["thumb"].split("\n")
    k = len(sc.shapes) - 1
    t = 1.3 / k * max(sc.dur - 2.0, 1)  # Form 2 voll ausgebildet
    bg = sc.background(t).convert("RGBA")
    # 9:16 Cover
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    d.rectangle([0, 0, W, H], fill=(0, 0, 0, 60))
    fb = R.font(R.F_BOLD, 44)
    badge = f"PSYCHOLOGIE-FAKT #{v['nr']}"
    bw = d.textlength(badge, font=fb) + 70
    d.rounded_rectangle([(W - bw) / 2, 190, (W + bw) / 2, 274], radius=42, fill=(0, 0, 0, 150), outline=acc + (255,), width=4)
    d.text(((W - bw) / 2 + 35, 207), badge, font=fb, fill=(255, 255, 255, 255))
    yend = draw_lines(d, lines, v["thumb_hl"], W / 2, 1060, 140, acc, maxw=W - 120)
    name = v["title"].replace("\n", "")
    R.Scene.text_center(sc, d, W / 2, yend + 40, name, R.font(R.F_BOLD, 60), acc + (255,), stroke=5, sfill=(0, 0, 0, 220))
    cover = bg.copy(); cover.alpha_composite(ov)
    cover.convert("RGB").save(os.path.join(outdir, v["slug"] + "_cover_9x16.jpg"), quality=93)
    # 16:9 Thumbnail (YouTube)
    TW, TH = 1280, 720
    blur = bg.resize((TW, int(H * TW / W))).crop((0, 300, TW, 300 + TH)).filter(ImageFilter.GaussianBlur(18))
    th = Image.new("RGBA", (TW, TH)); th.paste(blur, (0, 0))
    obj = bg.crop((60, OBJ_CY - 480, 1020, OBJ_CY + 480)).resize((720, 720))
    mask = Image.new("L", (720, 720), 0); ImageDraw.Draw(mask).ellipse([20, 20, 700, 700], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(40))
    th.paste(obj, (TW - 700, 0), mask)
    ov = Image.new("RGBA", (TW, TH), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    for i in range(700):
        d.line([(i, 0), (i, TH)], fill=(0, 0, 0, int(150 * (1 - i / 700))))
    y = draw_lines(d, lines, v["thumb_hl"], 70, 120, 112, acc, align="left", maxw=700)
    d.text((72, y + 20), name, font=R.font(R.F_BOLD, 46), fill=acc + (255,), stroke_width=4, stroke_fill=(0, 0, 0, 220))
    th.alpha_composite(ov)
    th.convert("RGB").save(os.path.join(outdir, v["slug"] + "_thumbnail_16x9.jpg"), quality=93)


def write_posting(v, outdir, dur):
    with open(os.path.join(outdir, v["slug"] + "_posting.md"), "w") as f:
        f.write(f"# {v['title'].replace(chr(10), '')} – Posting-Paket ({dur:.0f} s)\n\n")
        f.write("## TikTok\n**Caption:**\n\n" + v["tiktok"] + "\n\nCover: `" + v["slug"] + "_cover_9x16.jpg`\n\n")
        f.write("## YouTube Shorts\n**Titel:**\n\n" + v["yt_title"] + "\n\n**Beschreibung:**\n\n" + v["yt_desc"] +
                "\n\n**Tags:** " + v["yt_tags"] + "\n\nThumbnail: `" + v["slug"] + "_cover_9x16.jpg` (Shorts) bzw. `" +
                v["slug"] + "_thumbnail_16x9.jpg`\n")


def render3d(v, outdir, work):
    R.Scene = R.Scene  # keep base
    orig = R.Scene
    R_Scene_cls = Scene3D
    voice, words = R.make_voice(v, work)
    vdur = R.audio_duration(voice)
    lead = 0.4
    words = [(w, s + lead, e + lead) for (w, s, e) in words]
    dur = vdur + lead + 1.6
    sc = R_Scene_cls(v, words, dur)
    music = os.path.join(work, v["slug"] + "_music.wav"); R.make_music(music, dur, v["nr"])
    whoosh = os.path.join(work, v["slug"] + "_whoosh.wav"); R.make_whoosh(whoosh, dur)
    silent = os.path.join(work, v["slug"] + "_video.mp4")
    n = int(dur * R.FPS)
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                          "-s", f"{W}x{H}", "-r", str(R.FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium",
                          "-crf", "19", "-pix_fmt", "yuv420p", silent], stdin=subprocess.PIPE)
    for i in range(n):
        p.stdin.write(sc.frame(i / R.FPS).tobytes())
    p.stdin.close(); p.wait()
    out = os.path.join(outdir, v["slug"] + ".mp4")
    L = int(lead * 1000)
    subprocess.run([
        "ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", voice, "-i", music, "-i", whoosh,
        "-filter_complex",
        f"[1:a]adelay={L}|{L},aresample={R.SR},asplit=2[vo][vsc];"
        f"[2:a]volume=0.16[mu];[3:a]volume=0.22[wh];"
        f"[mu][vsc]sidechaincompress=threshold=0.05:ratio=4:attack=20:release=400[duck];"
        f"[vo][duck][wh]amix=inputs=3:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]",
        "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", str(R.SR),
        "-shortest", "-movflags", "+faststart", out], check=True)
    make_covers(v, sc, outdir)
    write_posting(v, outdir, dur)
    print("fertig:", out, f"{dur:.1f}s", flush=True)


if __name__ == "__main__":
    outdir = sys.argv[1]
    sel = sys.argv[2:]
    work = os.path.join(outdir, "_work"); os.makedirs(work, exist_ok=True)
    if sel and sel[0] == "--covers":
        for v in VIDEOS2:
            voice, words = R.make_voice(v, work)
            dur = R.audio_duration(voice) + 2.0
            sc = Scene3D(v, [(w, a + 0.4, b + 0.4) for (w, a, b) in words], dur)
            make_covers(v, sc, outdir); print("cover", v["slug"])
        sys.exit()
    if sel and sel[0] == "--preview":
        # schnelle Vorschau ohne Stimme: Standbilder des Hintergrunds
        v = VIDEOS2[int(sel[1])]
        fake = [("x", i * 0.4, i * 0.4 + 0.3) for i in range(100)]
        sc = Scene3D(v, fake, 40)
        ims = [sc.background(t).resize((270, 480)) for t in (1, 8, 15, 22, 30, 37)]
        s = Image.new("RGB", (270 * 6, 480)); [s.paste(im, (i * 270, 0)) for i, im in enumerate(ims)]
        s.save(os.path.join(outdir, "_check", f"preview3d_{v['nr']}.png"))
        sys.exit()
    for v in VIDEOS2:
        if not sel or v["slug"] in sel:
            render3d(v, outdir, work)
