#!/usr/bin/env python3
"""Werbevideo: Anzhelikas Gebaeudereinigung & Entruempelung (Bremen-Blumenthal).
Echtes Fensterreinigungs-Video als Zeitraffer + Hook, Leistungsliste, Badge, Endkarte.

Aufruf: python3 werbung.py eleven|piper SRC_VIDEO OUT.mp4
"""
import json, math, os, random, subprocess, sys, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tiktoks"))
import render as R

W, H, FPS, SR = 1080, 1920, 30, 44100
BLUE = (0, 140, 255); MINT = (40, 215, 170); DARK = (12, 22, 40); WA = (37, 211, 102)
PHONE = "0152 0767 1890"

SENT = [
    "Schluss mit schmutzigen Fenstern!",
    "Anschelikas Gebäudereinigung und Entrümpelung macht alles wieder sauber.",
    "Fensterreinigung, Treppenhausreinigung, Büroreinigung und Grundreinigung.",
    "Und wenn es mal mehr ist: Wir übernehmen Haushaltsauflösungen und entrümpeln Wohnung, Keller oder Dachboden. Besenrein übergeben.",
    "Und das Beste: Die Besichtigung ist kostenlos!",
    "Wir sind für dich da in Bremen, Blumenthal und Umgebung.",
    "Ruf an oder schreib uns per WhatsApp: null eins fünf zwei, null sieben sechs sieben, eins acht neun null.",
]
SHOW = {"Anschelikas": "Anzhelikas"}
CLEAN = [("Fensterreinigung", "fensterreinigung"), ("Treppenhausreinigung", "treppenhaus"),
         ("Büroreinigung", "büro"), ("Grundreinigung", "grundreinigung")]
JUNK = [("Haushaltsauflösung", "haushalts"), ("Entrümpelung", "entrümpeln"),
        ("Wohnung, Keller & Dachboden", "keller"), ("Besenreine Übergabe", "besenrein")]

F = R.font; FB, FK, FM = R.F_BOLD, R.F_BLACK, R.F_MED


# ------------------------------------------------------------------ Stimme
def voice(engine, work):
    if engine == "eleven":
        mp3 = os.path.join(work, "voice_eleven.mp3"); al = os.path.join(work, "align_eleven.json")
        if not os.path.exists(al):
            R.tts_eleven(" ".join(SENT), mp3, al)
        words = R.words_from_alignment(json.load(open(al)))
        return mp3, words
    R.PIPER_DIR = os.environ.get("PIPER_DIR", R.PIPER_DIR)
    wav = os.path.join(work, "voice_piper.wav")
    return wav, R.tts_piper(SENT, wav)


def sentence_starts(words):
    starts, i = [], 0
    for s in SENT:
        starts.append(words[i][1]); i += len(s.split())
    return starts


# ------------------------------------------------------------------ Musik (fröhlich)
def music(path, dur):
    t = np.arange(int(dur * SR)) / SR
    out = np.zeros_like(t)
    bpm = 112; beat = 60 / bpm
    prog = [[261.63, 329.63, 392.0], [196.0, 246.94, 293.66], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63]]
    bar = beat * 4
    for k in range(int(dur / (beat / 2)) + 1):  # Achtel-Pluck-Arpeggio
        chord = prog[int(k * beat / 2 / bar) % 4]
        f = chord[k % 3] * (2 if k % 4 == 3 else 1)
        a = int(k * beat / 2 * SR); n = min(int(0.5 * SR), len(out) - a)
        if n <= 0: break
        tt = np.arange(n) / SR
        out[a:a + n] += 0.32 * np.exp(-tt * 7) * (np.sin(2 * np.pi * f * tt) + 0.4 * np.sin(4 * np.pi * f * tt))
    for b in range(int(dur / bar) + 1):  # Pad + Bass
        chord = prog[b % 4]; a = int(b * bar * SR); n = min(int(bar * SR), len(out) - a)
        if n <= 0: break
        tt = np.arange(n) / SR; env = np.minimum(1, tt / 0.3) * np.minimum(1, (bar - tt) / 0.3)
        for f in chord:
            out[a:a + n] += 0.10 * env * np.sin(2 * np.pi * f * tt)
        out[a:a + n] += 0.35 * env * np.sin(2 * np.pi * chord[0] / 2 * tt)
    rng = np.random.default_rng(3)
    for k in range(int(dur / beat)):  # Kick + Hi-Hat
        a = int(k * beat * SR); n = min(int(0.18 * SR), len(out) - a)
        if n <= 0: break
        tt = np.arange(n) / SR
        out[a:a + n] += 0.8 * np.exp(-tt * 25) * np.sin(2 * np.pi * (50 + 80 * np.exp(-tt * 40)) * tt)
        h = int((k + 0.5) * beat * SR); m = min(int(0.05 * SR), len(out) - h)
        if m > 0:
            out[h:h + m] += 0.12 * rng.standard_normal(m) * np.exp(-np.arange(m) / SR * 80)
    out /= np.max(np.abs(out)) + 1e-9
    out *= np.minimum(1, np.minimum(t / 0.5, (dur - t) / 1.5))
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 0.9 * 32767).astype(np.int16).tobytes())


def dings(path, dur, times):
    out = np.zeros(int(dur * SR))
    for at in times:
        a = int(at * SR); n = min(int(1.2 * SR), len(out) - a)
        if n <= 0: continue
        tt = np.arange(n) / SR
        for f, d in ((1760, 4), (2637, 5), (3520, 7)):
            out[a:a + n] += np.exp(-tt * d) * np.sin(2 * np.pi * f * tt) * 0.3
    out /= np.max(np.abs(out)) + 1e-9
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 0.7 * 32767).astype(np.int16).tobytes())


# ------------------------------------------------------------------ Grafik
ease, back = R.ease_out, R.ease_back


def tc(d, cx, y, txt, f, fill, stroke=0, sf=(0, 0, 0, 200)):
    w = d.textlength(txt, font=f)
    d.text((cx - w / 2, y), txt, font=f, fill=fill, stroke_width=stroke, stroke_fill=sf)


def sparkle(d, x, y, r, a, col=(255, 255, 255)):
    k = r * 0.22
    d.polygon([(x, y - r), (x + k, y - k), (x + r, y), (x + k, y + k), (x, y + r), (x - k, y + k), (x - r, y), (x - k, y - k)],
              fill=col + (int(255 * a),))


def check(d, x, y, s, a):
    d.ellipse([x, y, x + s, y + s], fill=MINT + (int(255 * a),))
    d.line([(x + s * .27, y + s * .52), (x + s * .44, y + s * .69), (x + s * .75, y + s * .33)],
           fill=(255, 255, 255, int(255 * a)), width=max(3, int(s * .12)), joint="curve")


class Ad:
    def __init__(self, words, dur):
        self.words = [(w.replace("Anschelikas", "Anzhelikas"), a, b) for (w, a, b) in words]
        self.dur = dur
        self.ss = sentence_starts(words) + [dur]
        rng = random.Random(5)
        self.sp = [(rng.uniform(380, 1040), rng.uniform(120, 760), rng.uniform(14, 34), rng.uniform(0, 6.28), rng.uniform(1.5, 3.5))
                   for _ in range(26)]

    def kw_time(self, key, s0, s1):
        for (w, a, b) in self.words:
            if s0 - 0.05 <= a < s1 and key in w.lower():
                return a
        return s0

    def phase(self, t):
        for i in range(len(SENT) - 1, -1, -1):
            if t >= self.ss[i] - 0.15:
                return i
        return 0

    def draw(self, frame, t):
        ss = self.ss; ph = self.phase(t)
        end = t >= ss[5] - 0.15
        if end:
            k = ease((t - ss[5] + 0.15) / 0.5)
            small = frame.resize((270, 480)).filter(ImageFilter.GaussianBlur(6)).resize((W, H))
            frame = Image.blend(frame, small, k)
        img = frame.convert("RGBA")
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
        main = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # leichte Abdunklung oben/unten fuer Lesbarkeit
        for y in range(0, 420, 6):
            d.rectangle([0, y, W, y + 6], fill=(0, 0, 0, int(120 * (1 - y / 420))))
        if end:
            d.rectangle([0, 0, W, H], fill=DARK + (int(150 * ease((t - ss[5]) / 0.5)),))

        # Glitzer auf dem Fenster
        if not end:
            boost = 1.0 if ph == 0 else 0.45
            for (x, y, r, p, sp) in self.sp:
                a = max(0, math.sin(t * sp + p)) ** 3 * boost
                if a > 0.02:
                    sparkle(d, x, y, r * (0.6 + 0.4 * a), a)

        img.alpha_composite(ov)
        ov = main; d = ImageDraw.Draw(ov)
        # Phase 0: Hook
        if ph == 0:
            lines = ["SCHLUSS MIT", "SCHMUTZIGEN", "FENSTERN!"]
            for i, ln in enumerate(lines):
                p = back((t - 0.1 - i * 0.22) / 0.4)
                if p <= 0.01: continue
                f = F(FK, max(10, int(128 * p)))
                y = 760 + i * 150
                if i == 2:
                    w = d.textlength(ln, font=f)
                    d.rounded_rectangle([W / 2 - w / 2 - 26, y - 6, W / 2 + w / 2 + 26, y + 128 * p * 1.12], radius=26, fill=BLUE + (255,))
                    tc(d, W / 2, y, ln, f, (255, 255, 255, 255))
                else:
                    tc(d, W / 2, y, ln, f, (255, 255, 255, 255), stroke=9)

        # Marke: gross in Phase 1, danach als Kopfzeile
        if ph >= 1:
            m = ease((t - ss[2] + 0.2) / 0.6)
            a = back((t - ss[1] + 0.1) / 0.5)
            cy = 820 - 640 * m
            s1, s2 = int(118 - 50 * m), int(54 - 18 * m)
            cw = 960 - 160 * m; chh = s1 * 1.1 + s2 * 1.3 + 70
            if end:
                cy = 180
            d.rounded_rectangle([W / 2 - cw / 2, cy - 30, W / 2 + cw / 2, cy - 30 + chh], radius=40,
                                fill=(255, 255, 255, int(245 * min(1, a))))
            tc(d, W / 2, cy - 10, "Anzhelikas", F(FK, max(10, int(s1 * min(1, a)))), BLUE + (255,))
            tc(d, W / 2, cy + s1 * 1.05, "Gebäudereinigung & Entrümpelung", F(FB, max(10, s2)), DARK + (int(255 * min(1, a)),))
            if m < 0.05 and a > 0.9:
                sparkle(d, W / 2 + cw / 2 - 40, cy - 20, 34, abs(math.sin(t * 3)), BLUE)
                sparkle(d, W / 2 - cw / 2 + 40, cy + chh - 60, 24, abs(math.cos(t * 3)), MINT)

        # Phase 2/3: Leistungsliste
        if ph in (2, 3):
            items, s0, s1_ = (CLEAN, ss[2], ss[3]) if ph == 2 else (JUNK, ss[3], ss[4])
            head = "REINIGUNG" if ph == 2 else "ENTRÜMPELUNG"
            a0 = back((t - s0 + 0.15) / 0.45)
            x0, y0, cw = 90, 500, 900
            d.rounded_rectangle([x0, y0 + 40 * (1 - min(1, a0)), x0 + cw, y0 + 640], radius=44, fill=(255, 255, 255, int(240 * min(1, a0))))
            d.rounded_rectangle([x0 + 40, y0 + 40, x0 + 40 + d.textlength(head, font=F(FK, 52)) + 50, y0 + 118], radius=26, fill=BLUE + (255,))
            d.text((x0 + 65, y0 + 50), head, font=F(FK, 52), fill=(255, 255, 255, 255))
            for i, (label, key) in enumerate(items):
                ti = self.kw_time(key, s0, s1_)
                p = back((t - ti + 0.1) / 0.35)
                if p <= 0.01: continue
                y = y0 + 160 + i * 115; xo = 60 * (1 - min(1, p))
                sz = 74 * min(1.15, p)
                check(d, x0 + 45 + xo + (74 - sz) / 2, y + (74 - sz) / 2, sz, 1)
                f = F(FB, 54 if len(label) < 22 else 46)
                d.text((x0 + 145 + xo, y + 8), label, font=f, fill=DARK + (255,))

        # Phase 4: Badge kostenlose Besichtigung
        if ph == 4:
            p = back((t - ss[4] - 0.6) / 0.5)
            if p > 0.01:
                cx, cy = W / 2, 900
                r = 300 * p
                rot = math.sin(t * 2) * 0.05
                pts = []
                for k in range(48):
                    ang = k / 48 * 2 * math.pi + rot
                    rr = r * (1 if k % 2 == 0 else 0.9)
                    pts.append((cx + rr * math.cos(ang), cy + rr * math.sin(ang)))
                d.polygon(pts, fill=MINT + (255,))
                d.ellipse([cx - r * .8, cy - r * .8, cx + r * .8, cy + r * .8], outline=(255, 255, 255, 200), width=5)
                for i, (ln, s) in enumerate([("KOSTENLOSE", 74), ("BESICHTIGUNG", 66)]):
                    tc(d, cx, cy - 80 + i * 92, ln, F(FK, max(10, int(s * p))), (255, 255, 255, 255), stroke=3, sf=(0, 90, 70, 255))
                for k in range(6):
                    ang = t * 1.5 + k * 1.047
                    sparkle(d, cx + 360 * math.cos(ang), cy + 360 * math.sin(ang), 26, 0.5 + 0.5 * math.sin(t * 5 + k), (255, 255, 255))

        # Endkarte
        if end:
            p = back((t - ss[5]) / 0.5)
            pa = min(1, max(0, p))
            tc(d, W / 2, 520, "Bremen · Blumenthal", F(FK, 76), (255, 255, 255, int(255 * pa)), stroke=5)
            tc(d, W / 2, 615, "& Umgebung", F(FB, 56), MINT + (int(255 * pa),), stroke=4)
            # Pin-Symbol
            px, py = W / 2, 440
            d.ellipse([px - 30, py - 60, px + 30, py], fill=BLUE + (int(255 * pa),))
            d.polygon([(px - 26, py - 22), (px + 26, py - 22), (px, py + 22)], fill=BLUE + (int(255 * pa),))
            d.ellipse([px - 11, py - 41, px + 11, py - 19], fill=(255, 255, 255, int(255 * pa)))
            q = back((t - ss[6] + 0.1) / 0.5)
            if q > 0.01:
                qa = min(1, q)
                d.rounded_rectangle([90, 760, 990, 1010], radius=50, fill=(255, 255, 255, int(250 * qa)))
                tc(d, W / 2, 785, "Anrufen oder WhatsApp", F(FB, 50), DARK + (int(255 * qa),))
                tc(d, W / 2, 860, PHONE, F(FK, max(10, int(112 * min(1.05, q)))), BLUE + (int(255 * qa),))
                b = back((t - ss[6] - 0.6) / 0.4)
                if b > 0.01:
                    ba = min(1, b)
                    for i, (lab, col) in enumerate([("Anrufen", BLUE), ("WhatsApp", WA)]):
                        bx = 110 + i * 450; by = 1060 + 20 * (1 - ba)
                        d.rounded_rectangle([bx, by, bx + 410, by + 120], radius=60, fill=col + (int(255 * ba),))
                        tc(d, bx + 205, by + 30, lab, F(FK, 56), (255, 255, 255, int(255 * ba)))
                pulse = 1 + 0.03 * math.sin(t * 6)
                c = back((t - ss[6] - 1.2) / 0.4)
                if c > 0.01:
                    f = F(FK, int(52 * pulse))
                    txt = "Kostenlose Besichtigung"
                    w = d.textlength(txt, font=f)
                    d.rounded_rectangle([W / 2 - w / 2 - 30, 1230, W / 2 + w / 2 + 30, 1320], radius=45, fill=MINT + (int(255 * min(1, c)),))
                    tc(d, W / 2, 1245, txt, f, (255, 255, 255, int(255 * min(1, c))))

        # Untertitel (Phase 1 und 4)
        if ph in (1, 4):
            self.captions(d, t, 1470 if ph == 1 else 1330)

        img.alpha_composite(ov)
        return img.convert("RGB")

    def captions(self, d, t, y0):
        # Wortgruppen à max. 3 Woerter
        cur = None; grp = []
        groups = []
        for w in self.words:
            grp.append(w)
            if len(grp) >= 3 or w[0][-1] in ".,:!":
                groups.append(grp); grp = []
        if grp: groups.append(grp)
        for g in groups:
            if g[0][1] - 0.05 <= t <= g[-1][2] + 0.2:
                cur = g
        if not cur: return
        f = F(FK, 76); sp = 24
        tx = [w[0].upper() for w in cur]
        total = sum(d.textlength(x, font=f) for x in tx) + sp * (len(tx) - 1)
        while total > W - 120:
            f = F(FK, f.size - 6); total = sum(d.textlength(x, font=f) for x in tx) + sp * (len(tx) - 1)
        x = (W - total) / 2
        for i, w in enumerate(cur):
            tw = d.textlength(tx[i], font=f)
            act = w[1] - 0.03 <= t < (cur[i + 1][1] if i + 1 < len(cur) else w[2] + 0.2)
            if act:
                d.rounded_rectangle([x - 12, y0 - 6, x + tw + 12, y0 + f.size * 1.12], radius=16, fill=BLUE + (255,))
                d.text((x, y0), tx[i], font=f, fill=(255, 255, 255, 255))
            else:
                d.text((x, y0), tx[i], font=f, fill=(255, 255, 255, 255), stroke_width=7, stroke_fill=(0, 0, 0, 220))
            x += tw + sp


# ------------------------------------------------------------------ Pipeline
def main(engine, src, out):
    work = os.path.join(os.path.dirname(os.path.abspath(out)), "_work"); os.makedirs(work, exist_ok=True)
    vo, words = voice(engine, work)
    lead = 0.3
    words = [(w, a + lead, b + lead) for (w, a, b) in words]
    dur = R.audio_duration(vo) + lead + 2.8
    ad = Ad(words, dur)
    sdur = R.audio_duration(src)
    speed = sdur / (dur - 0.5)
    dec = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", src, "-an", "-vf",
                            f"setpts=PTS/{speed:.4f},fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
                            "eq=contrast=1.07:saturation=1.2:brightness=0.025,unsharp=5:5:0.6",
                            "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    silent = os.path.join(work, f"ad_{engine}_video.mp4")
    enc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                            "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
                            silent], stdin=subprocess.PIPE)
    last = None
    n = int(dur * FPS)
    for i in range(n):
        buf = dec.stdout.read(W * H * 3)
        if len(buf) == W * H * 3:
            last = Image.frombytes("RGB", (W, H), buf)
        enc.stdin.write(ad.draw(last, i / FPS).tobytes())
        if i == int(2.0 * FPS):
            cover_src = last
    enc.stdin.close(); enc.wait(); dec.kill()
    mu = os.path.join(work, "music.wav"); music(mu, dur)
    dg = os.path.join(work, f"ding_{engine}.wav"); dings(dg, dur, [0.15, ad.ss[4] + 0.6, ad.ss[6]])
    L = int(lead * 1000)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", vo, "-i", mu, "-i", dg, "-filter_complex",
                    f"[1:a]adelay={L}|{L},aresample={SR},asplit=2[vo][vsc];[2:a]volume=0.20[mu];[3:a]volume=0.18[dg];"
                    "[mu][vsc]sidechaincompress=threshold=0.05:ratio=5:attack=15:release=350[duck];"
                    "[vo][duck][dg]amix=inputs=3:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]",
                    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
                    "-shortest", "-movflags", "+faststart", out], check=True)
    print("fertig:", out, f"{dur:.1f}s", "speed", round(speed, 2), flush=True)
    return ad, cover_src


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3])
