#!/usr/bin/env python3
"""Rendert die TikToks: Voiceover (ElevenLabs, Fallback Piper), Wort-Untertitel,
animierter Hintergrund, Ambient-Musik, CTA. Ausgabe 1080x1920 @30fps.

Aufruf: python3 render.py OUTDIR [slug ...]
"""
import base64, json, math, os, random, re, subprocess, sys, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scripts import VIDEOS

W, H, FPS = 1080, 1920, 30
SR = 44100
ELEVEN_VOICE = os.environ.get("ELEVEN_VOICE", "nPczCjzI2devNBz1zQrb")  # Brian
PIPER_DIR = os.environ.get("PIPER_DIR", "")
F_BOLD = "/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf"
F_BLACK = "/usr/share/fonts/opentype/inter/InterDisplay-Black.otf"
F_MED = "/usr/share/fonts/opentype/inter/InterDisplay-Medium.otf"
if not os.path.exists(F_BLACK):
    F_BLACK = F_BOLD


def font(path, size, _c={}):
    k = (path, size)
    if k not in _c:
        _c[k] = ImageFont.truetype(path, size)
    return _c[k]


# ---------------------------------------------------------------- Voiceover
def sent_display(s):
    return s[0] if isinstance(s, tuple) else s


def sent_speak(s):
    return s[1] if isinstance(s, tuple) else s


def tts_eleven(text, out_mp3, out_align):
    import urllib.request
    body = json.dumps({
        "text": text,
        "model_id": "eleven_multilingual_v2",
        "language_code": "de",
        "voice_settings": {"stability": 0.45, "similarity_boost": 0.8, "style": 0.25, "use_speaker_boost": True},
    }).encode()
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{ELEVEN_VOICE}/with-timestamps?output_format=mp3_44100_128",
        data=body, headers={"xi-api-key": "proxy-injected", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=180) as r:
        d = json.load(r)
    open(out_mp3, "wb").write(base64.b64decode(d["audio_base64"]))
    json.dump(d["alignment"], open(out_align, "w"))


def words_from_alignment(al):
    chars = al["characters"]; st = al["character_start_times_seconds"]; en = al["character_end_times_seconds"]
    words, cur, s0, e0 = [], "", None, None
    for c, a, b in zip(chars, st, en):
        if c.isspace():
            if cur:
                words.append((cur, s0, e0)); cur = ""
            continue
        if not cur:
            s0 = a
        cur += c; e0 = b
    if cur:
        words.append((cur, s0, e0))
    return words


def tts_piper(sentences, out_wav):
    """Fallback: lokale Piper-Stimme, Satz fuer Satz, Wortzeiten geschaetzt."""
    model = os.path.join(PIPER_DIR, "de-thorsten-low.onnx")
    pieces, words, t = [], [], 0.0
    gap = np.zeros(int(0.32 * 22050), dtype=np.int16)
    for i, s in enumerate(sentences):
        tmp = out_wav + f".{i}.wav"
        subprocess.run([sys.executable, "-m", "piper", "-m", model, "-f", tmp, "--length-scale", "1.05"],
                       input=sent_speak(s).encode(), check=True, capture_output=True)
        with wave.open(tmp) as w:
            a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
        os.remove(tmp)
        dur = len(a) / 22050
        ws = sent_display(s).split()
        wt = [len(x) + 2 for x in ws]; tot = sum(wt); acc = 0
        for x, k in zip(ws, wt):
            words.append((x, t + 0.05 + dur * acc / tot, t + dur * (acc + k) / tot)); acc += k
        pieces += [a, gap]; t += dur + len(gap) / 22050
    with wave.open(out_wav, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(22050)
        w.writeframes(np.concatenate(pieces).tobytes())
    return words


def make_voice(v, work):
    mp3 = os.path.join(work, v["slug"] + "_voice.mp3")
    al = os.path.join(work, v["slug"] + "_align.json")
    text = " ".join(sent_display(s) for s in v["sentences"])
    if not os.environ.get("USE_PIPER"):
        try:
            if not (os.path.exists(mp3) and os.path.exists(al)):
                tts_eleven(text, mp3, al)
            return mp3, words_from_alignment(json.load(open(al)))
        except Exception as e:
            print("ElevenLabs fehlgeschlagen, nutze Piper:", e, file=sys.stderr)
    wav = os.path.join(work, v["slug"] + "_voice.wav")
    return wav, tts_piper(v["sentences"], wav)


def audio_duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                         capture_output=True, text=True).stdout
    return float(out.strip())


# ---------------------------------------------------------------- Musik
def make_music(path, dur, seed):
    rng = np.random.default_rng(seed)
    t = np.arange(int(dur * SR)) / SR
    # sanfte Moll-Progression (Am - F - C - G), je 4 s pro Akkord
    prog = [[220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [130.81, 196.0, 261.63], [196.0, 246.94, 293.66]]
    seg = 4.0
    out = np.zeros_like(t)
    for i in range(int(dur / seg) + 2):
        chord = prog[i % 4]
        s0 = i * seg - 1.0
        m = (t >= s0) & (t < s0 + seg + 2.0)
        tt = t[m] - s0
        env = np.sin(np.clip(tt / (seg + 2.0), 0, 1) * np.pi) ** 1.5
        for f in chord:
            for h, amp in ((1, 1.0), (2, 0.25), (0.5, 0.5)):
                det = 1 + rng.uniform(-0.002, 0.002)
                out[m] += amp * env * np.sin(2 * np.pi * f * h * det * tt + rng.uniform(0, 6.28))
    # leises Klavier-artiges Arpeggio
    notes = [440.0, 523.25, 659.25, 783.99, 659.25, 523.25]
    step = 0.5
    for k in range(int(dur / step)):
        f = notes[k % len(notes)] * (0.5 if (k // 12) % 2 else 1)
        s0 = k * step
        n = int(1.6 * SR); a = int(s0 * SR)
        if a + n > len(out):
            n = len(out) - a
        if n <= 0:
            break
        tt = np.arange(n) / SR
        out[a:a + n] += 0.35 * np.exp(-tt * 3.2) * (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(4 * np.pi * f * tt))
    # tiefer Herzschlag-Puls
    for k in range(int(dur / 1.0)):
        a = int(k * SR); n = int(0.25 * SR)
        if a + n > len(out):
            break
        tt = np.arange(n) / SR
        out[a:a + n] += 0.9 * np.exp(-tt * 18) * np.sin(2 * np.pi * 55 * tt)
    out /= np.max(np.abs(out)) + 1e-9
    fade = np.minimum(1, np.minimum(t / 2.0, (dur - t) / 2.5))
    out = (out * fade * 0.9 * 32767).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(out.tobytes())


def make_whoosh(path, dur):
    """Swoosh-Effekte als Akzente (Hook + CTA)."""
    rng = np.random.default_rng(7)
    n = int(dur * SR); out = np.zeros(n)
    for at in (0.0, dur - 4.6):
        a = int(max(0, at) * SR); m = int(0.8 * SR)
        noise = rng.standard_normal(m)
        tt = np.arange(m) / m
        env = np.sin(tt * np.pi) ** 2
        # einfacher Tiefpass mit steigender Grenzfrequenz
        y = np.zeros(m); acc = 0.0
        for i in range(m):
            alpha = 0.02 + 0.3 * tt[i]
            acc += alpha * (noise[i] - acc); y[i] = acc
        seg = out[a:a + m]
        seg += (y * env)[:len(seg)]
    out /= np.max(np.abs(out)) + 1e-9
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((out * 0.8 * 32767).astype(np.int16).tobytes())


# ---------------------------------------------------------------- Bild
def ease_out(x):
    x = min(max(x, 0.0), 1.0)
    return 1 - (1 - x) ** 3


def ease_back(x):
    x = min(max(x, 0.0), 1.0)
    c1, c3 = 1.70158, 2.70158
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2


class Scene:
    def __init__(self, v, words, dur):
        self.v, self.words, self.dur = v, words, dur
        self.acc, self.bg1, self.bg2 = [np.array(c, dtype=np.float32) for c in v["theme"]]
        rng = random.Random(v["nr"] * 101)
        self.orbs = [(rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(0.25, 0.5), rng.uniform(0.05, 0.15),
                      rng.uniform(0, 6.28), rng.choice([0, 1, 2])) for _ in range(6)]
        self.nodes = [(rng.uniform(-0.1, 1.1), rng.uniform(-0.05, 1.05), rng.uniform(0.2, 1.0), rng.uniform(0, 6.28),
                       rng.uniform(0.002, 0.006)) for _ in range(46)]
        self.chunks = self.make_chunks()
        self.cta_start = max(dur - 4.8, words[-1][2] - 3.6) if words else dur - 4
        yy, xx = np.mgrid[0:240, 0:135].astype(np.float32)
        self.yy, self.xx = yy / 240, xx / 135
        vig = np.clip(1 - 0.9 * (((self.xx - 0.5) * 1.4) ** 2 + ((self.yy - 0.5) * 1.0) ** 2), 0.25, 1)
        self.vig = vig[..., None]

    def make_chunks(self):
        chunks, cur = [], []
        for w in self.words:
            cur.append(w)
            end = re.search(r"[.!?:,]$", w[0]) is not None
            if len(cur) >= 4 or end or sum(len(x[0]) for x in cur) > 20:
                chunks.append(cur); cur = []
        if cur:
            chunks.append(cur)
        return chunks

    def background(self, t):
        g = self.yy[..., None]
        img = self.bg1 * (1 - g) + self.bg2 * g * 0.7 + self.bg1 * g * 0.3
        cols = [self.acc, self.bg2 * 1.6, np.array([255, 255, 255], np.float32) * 0.5]
        for (x, y, r, sp, ph, ci) in self.orbs:
            cx = x + 0.18 * math.sin(t * sp * 2 + ph)
            cy = y + 0.12 * math.cos(t * sp * 1.6 + ph)
            d2 = ((self.xx - cx) * 0.5625) ** 2 + (self.yy - cy) ** 2
            img += cols[ci] * (0.22 * np.exp(-d2 / (r * r * 0.18)))[..., None]
        img = np.clip(img * self.vig, 0, 255).astype(np.uint8)
        return Image.fromarray(img, "RGB").resize((W, H), Image.BILINEAR)

    def network(self, draw, t):
        acc = tuple(int(c) for c in self.acc)
        pts = []
        for (x, y, z, ph, sp) in self.nodes:
            px = (x + 0.03 * math.sin(t * 0.6 + ph)) * W
            py = ((y - t * sp * z) % 1.1 - 0.05) * H
            pts.append((px, py, z))
        for i in range(len(pts)):
            for j in range(i + 1, len(pts)):
                dx = pts[i][0] - pts[j][0]; dy = pts[i][1] - pts[j][1]
                d = math.hypot(dx, dy)
                if d < 260:
                    a = int(70 * (1 - d / 260) * min(pts[i][2], pts[j][2]))
                    draw.line([pts[i][:2], pts[j][:2]], fill=acc + (a,), width=2)
        for (px, py, z) in pts:
            r = 3 + 5 * z
            pulse = 0.6 + 0.4 * math.sin(t * 3 + px)
            draw.ellipse([px - r, py - r, px + r, py + r], fill=acc + (int(150 * z * pulse),))

    def text_center(self, draw, cx, y, txt, f, fill, stroke=0, sfill=(0, 0, 0)):
        w = draw.textlength(txt, font=f)
        draw.text((cx - w / 2, y), txt, font=f, fill=fill, stroke_width=stroke, stroke_fill=sfill)

    def frame(self, t):
        base = self.background(t).convert("RGBA")
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        self.network(d, t)
        acc = tuple(int(c) for c in self.acc)

        # Badge oben
        a = ease_out(t / 0.6)
        badge = f"PSYCHOLOGIE-FAKT #{self.v['nr']}"
        fb = font(F_BOLD, 40)
        bw = d.textlength(badge, font=fb) + 70
        bx, by = (W - bw) / 2, 190 - 40 * (1 - a)
        d.rounded_rectangle([bx, by, bx + bw, by + 78], radius=39, fill=(0, 0, 0, int(120 * a)),
                            outline=acc + (int(255 * a),), width=3)
        d.text((bx + 35, by + 16), badge, font=fb, fill=(255, 255, 255, int(255 * a)))

        # Titel: im Hook gross in der Mitte, danach oben
        hook_end = self.chunks[min(1, len(self.chunks) - 1)][-1][2] if self.chunks else 2.5
        lines = self.v["title"].split("\n")
        move = ease_out((t - hook_end) / 0.7)
        big = 118
        while big > 60 and max(d.textlength(l, font=font(F_BLACK, big)) for l in lines) > W - 110:
            big -= 4
        size = int(big - (big - 84) * move)
        y0 = (760 - 430 * move)
        pop = ease_back(t / 0.7)
        for i, ln in enumerate(lines):
            la = ease_out((t - 0.12 * i) / 0.5)
            fsz = max(10, int(size * (0.6 + 0.4 * pop)))
            f2 = font(F_BLACK, fsz)
            self.text_center(d, W / 2, y0 + i * size * 1.08, ln, f2,
                             (255, 255, 255, int(255 * la)) if i == 0 else acc + (int(255 * la),),
                             stroke=6, sfill=(0, 0, 0, int(160 * la)))
        # Trennlinie unter Titel
        ly = y0 + len(lines) * size * 1.08 + 24
        lw = 260 * ease_out((t - 0.4) / 0.8)
        d.rounded_rectangle([W / 2 - lw / 2, ly, W / 2 + lw / 2, ly + 8], radius=4, fill=acc + (230,))

        # pulsierende Ringe, reagieren auf jedes gesprochene Wort
        if move > 0 and getattr(self, 'rings', True):
            last = max([w[1] for w in self.words if w[1] <= t] or [-9])
            kick = math.exp(-(t - last) * 6)
            cx, cy = W / 2, 760
            for k in range(4):
                ph = (t * 0.45 + k / 4) % 1
                r = 70 + 260 * ph
                al = int(110 * (1 - ph) * move)
                d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=acc + (al,), width=4)
            r = (78 + 16 * kick) * move
            d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=acc + (int(60 + 120 * kick),))
            r2 = r * 0.62
            d.ellipse([cx - r2, cy - r2, cx + r2, cy + r2], fill=(255, 255, 255, int(200 * move)))
            fi = font(F_BLACK, int(64 * move) + 1)
            self.text_center(d, cx, cy - 40 * move, "?" if t < self.cta_start else "!", fi, acc + (255,))

        # Untertitel (nach dem Hook-Titel, vor CTA)
        if t < self.cta_start:
            self.captions(d, t, acc, show_y=1180 if move > 0.01 else 1240)
        else:
            self.cta(d, t - self.cta_start, acc)

        # Fortschrittsbalken
        p = min(1, t / self.dur)
        d.rectangle([0, H - 14, W, H], fill=(255, 255, 255, 40))
        d.rectangle([0, H - 14, W * p, H], fill=acc + (255,))

        base.alpha_composite(ov)
        return base.convert("RGB")

    def captions(self, d, t, acc, show_y):
        cur = None
        for ch in self.chunks:
            if ch[0][1] - 0.05 <= t <= ch[-1][2] + 0.35:
                cur = ch
        if cur is None:
            return
        fsz = 92
        while fsz > 50 and max(d.textlength(w[0].upper(), font=font(F_BLACK, fsz)) for w in cur) > W - 150:
            fsz -= 4
        f = font(F_BLACK, fsz)
        txts = [w[0].upper() for w in cur]
        # Umbruch auf max. 2 Zeilen
        space = d.textlength(" ", font=f) + 26
        lines, line, lw = [], [], 0
        for i, tx in enumerate(txts):
            w = d.textlength(tx, font=f)
            if line and lw + space + w > W - 140:
                lines.append(line); line, lw = [], 0
            line.append(i); lw += (space if lw else 0) + w
        if line:
            lines.append(line)
        appear = ease_back((t - cur[0][1] + 0.05) / 0.25)
        for li, ln in enumerate(lines):
            total = sum(d.textlength(txts[i], font=f) for i in ln) + space * (len(ln) - 1)
            x = (W - total) / 2
            y = show_y + li * fsz * 1.18 + 30 * (1 - appear)
            for i in ln:
                w0 = cur[i]
                active = w0[1] - 0.03 <= t < (cur[i + 1][1] if i + 1 < len(cur) else w0[2] + 0.35)
                spoken = t >= w0[1] - 0.03
                tw = d.textlength(txts[i], font=f)
                if active:
                    s = 1 + 0.12 * (1 - ease_out((t - w0[1]) / 0.18))
                    fa = font(F_BLACK, int(fsz * s))
                    tw2 = d.textlength(txts[i], font=fa)
                    d.rounded_rectangle([x - 14, y - 6, x + tw + 14, y + fsz * 1.12], radius=18,
                                        fill=acc + (235,))
                    d.text((x + (tw - tw2) / 2, y - (fsz * s - fsz) / 2), txts[i], font=fa, fill=(10, 10, 10, 255))
                else:
                    col = (255, 255, 255, 255) if spoken else (255, 255, 255, 150)
                    d.text((x, y), txts[i], font=f, fill=col, stroke_width=7, stroke_fill=(0, 0, 0, 200))
                x += tw + space

    def cta(self, d, tc, acc):
        a = ease_back(tc / 0.6)
        cw, chh = 900, 430
        cx, cy = (W - cw) / 2, 1000 + 120 * (1 - min(1, a))
        d.rounded_rectangle([cx, cy, cx + cw, cy + chh], radius=48, fill=(0, 0, 0, int(150 * min(1, a))),
                            outline=acc + (255,), width=5)
        f = font(F_BLACK, 62)
        for i, ln in enumerate(self.v["cta"].split("\n")):
            self.text_center(d, W / 2, cy + 70 + i * 80, ln, f, (255, 255, 255, 255))
        # pulsierender Pfeil nach unten + Folgen-Button
        bounce = 14 * math.sin(tc * 7)
        ax, ay = W / 2, cy + 270 + bounce
        d.polygon([(ax - 34, ay), (ax + 34, ay), (ax, ay + 40)], fill=acc + (255,))
        fb = font(F_BOLD, 46)
        txt = "Folgen für mehr Psychologie"
        bw = d.textlength(txt, font=fb) + 80
        b2 = ease_back((tc - 0.6) / 0.5)
        if b2 > 0:
            bx, by = (W - bw) / 2, cy + chh + 50
            d.rounded_rectangle([bx, by, bx + bw, by + 100], radius=50, fill=(254, 44, 85, int(255 * min(1, b2))))
            d.text((bx + 40, by + 22), txt, font=fb, fill=(255, 255, 255, int(255 * min(1, b2))))


# ---------------------------------------------------------------- Pipeline
def render(v, outdir, work):
    voice, words = make_voice(v, work)
    vdur = audio_duration(voice)
    lead = 0.4
    words = [(w, s + lead, e + lead) for (w, s, e) in words]
    dur = vdur + lead + 1.6
    sc = Scene(v, words, dur)
    music = os.path.join(work, v["slug"] + "_music.wav"); make_music(music, dur, v["nr"])
    whoosh = os.path.join(work, v["slug"] + "_whoosh.wav"); make_whoosh(whoosh, dur)
    silent = os.path.join(work, v["slug"] + "_video.mp4")
    n = int(dur * FPS)
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                          "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium",
                          "-crf", "20", "-pix_fmt", "yuv420p", silent], stdin=subprocess.PIPE)
    for i in range(n):
        p.stdin.write(sc.frame(i / FPS).tobytes())
    p.stdin.close(); p.wait()
    out = os.path.join(outdir, v["slug"] + ".mp4")
    subprocess.run([
        "ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", voice, "-i", music, "-i", whoosh,
        "-filter_complex",
        f"[1:a]adelay={int(lead*1000)}|{int(lead*1000)},aresample={SR},volume=1.0,asplit=2[vo][vsc];"
        f"[2:a]volume=0.16[mu];[3:a]volume=0.22[wh];"
        f"[mu][vsc]sidechaincompress=threshold=0.05:ratio=4:attack=20:release=400[duck];"
        f"[vo][duck][wh]amix=inputs=3:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]",
        "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
        "-shortest", "-movflags", "+faststart", out], check=True)
    # Cover-Bild
    sc.frame(2.2 if len(words) > 6 else 1.0).save(os.path.join(outdir, v["slug"] + "_cover.jpg"), quality=92)
    with open(os.path.join(outdir, v["slug"] + "_caption.txt"), "w") as fcap:
        fcap.write(v["caption"] + "\n")
    print("fertig:", out, f"{dur:.1f}s", flush=True)


if __name__ == "__main__":
    outdir = sys.argv[1]
    sel = sys.argv[2:]
    work = os.path.join(outdir, "_work"); os.makedirs(work, exist_ok=True)
    for v in VIDEOS:
        if not sel or v["slug"] in sel:
            render(v, outdir, work)
