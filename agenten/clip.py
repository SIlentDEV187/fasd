#!/usr/bin/env python3
"""Rendert schnell geschnittene Kurzvideos aus JSON (Format: FORMAT.md), Stimme lokal mit Supertonic 3.

  clip.py DATEI.json [--ausgabe ORDNER] [--stimme 0-9] [--bilder]   (--bilder: nur Kontrollbogen)
"""
import argparse, json, math, os, re, subprocess, sys, tarfile, urllib.request, wave
from functools import lru_cache
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HIER = os.path.dirname(os.path.abspath(__file__))
MODELL = "sherpa-onnx-supertonic-3-tts-int8-2026-05-11"
STIMMEN = os.path.join(HIER, ".stimmen")
URL = f"https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/{MODELL}.tar.bz2"
W, H, FPS, SR = 1080, 1920, 30, 44100
INTER = "/usr/share/fonts/opentype/inter/InterDisplay-Black.otf"
EMOJI = "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf"
SCHWARZ, WEISS, GELB, ROT = (14, 14, 18), (255, 255, 255), (255, 222, 40), (255, 45, 70)
# Hintergrund, zweiter Ton, Textfarbe, Betonung
FARBEN = [((255, 214, 10), (255, 190, 0), SCHWARZ, ROT), ((88, 60, 255), (72, 44, 228), WEISS, GELB),
          ((255, 70, 110), (236, 48, 92), WEISS, GELB), ((0, 200, 150), (0, 180, 134), SCHWARZ, WEISS),
          ((20, 20, 28), (34, 34, 46), WEISS, GELB)]
PFLICHT = ["slug", "nr", "szenen", "cover", "tiktok", "yt_title", "yt_desc", "yt_tags"]


def pruefe(v):
    fehlt = [k for k in PFLICHT if k not in v]
    if fehlt:
        raise ValueError(f"Felder fehlen: {fehlt}")
    if "elevenlabs" in json.dumps(v).lower():
        raise ValueError("ElevenLabs gehoert nicht in kommerzielle Videos")
    if v.get("affiliate"):
        for k in ("tiktok", "yt_title", "yt_desc"):
            if not v[k].lstrip().lower().startswith(("werbung", "anzeige")):
                raise ValueError(f"Affiliate-Video: '{k}' muss mit 'Werbung' oder 'Anzeige' beginnen")
    felder = {"wort": [], "gedanke": ["emoji", "gedanken"], "chat": ["name", "nachrichten"],
              "balken": ["balken"], "stempel": ["zeile", "stempel"], "cta": ["zeile", "emoji"]}
    if not v["szenen"]:
        raise ValueError("Keine Szenen")
    for i, s in enumerate(v["szenen"], 1):
        if s.get("typ") not in felder:
            raise ValueError(f"Szene {i}: unbekannter Typ {s.get('typ')}")
        for k in ["sagt"] + felder[s["typ"]]:
            if not s.get(k):
                raise ValueError(f"Szene {i}: '{k}' fehlt")
        if s["typ"] == "balken" and len(s["balken"]) != 2:
            raise ValueError(f"Szene {i}: genau zwei Balken")


# ------------------------------------------------------------------ Stimme
def modell():
    try:
        import sherpa_onnx  # noqa: F401
    except ImportError:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", "sherpa-onnx"], check=True)
    d = os.path.join(STIMMEN, MODELL)
    if not os.path.exists(os.path.join(d, "voice.bin")):
        os.makedirs(STIMMEN, exist_ok=True)
        with urllib.request.urlopen(URL, timeout=300) as r, tarfile.open(fileobj=r, mode="r|bz2") as t:
            t.extractall(STIMMEN, filter="data")
    import sherpa_onnx as s
    p = lambda n: os.path.join(d, n)
    m = s.OfflineTtsSupertonicModelConfig(p("duration_predictor.int8.onnx"), p("text_encoder.int8.onnx"),
                                          p("vector_estimator.int8.onnx"), p("vocoder.int8.onnx"), p("tts.json"),
                                          p("unicode_indexer.bin"), p("voice.bin"))
    return s, s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(supertonic=m, num_threads=4)))


def sprich(texte, sid, tempo=1.12):
    s, tts = modell(); out = []
    for t in texte:
        g = s.GenerationConfig(); g.sid = sid; g.num_steps = 12; g.speed = tempo; g.extra = {"lang": "de"}
        a = tts.generate(t, g); y = np.array(a.samples, dtype=np.float64)
        laut = np.flatnonzero(np.abs(y) > 0.015)          # Stille vorn und hinten weg: straffer Schnitt
        if not len(laut):
            raise RuntimeError(f"Stimme blieb stumm bei: {t}")
        y = y[max(0, laut[0] - 600):laut[-1] + 1800]
        n = int(len(y) * SR / a.sample_rate)
        out.append(np.interp(np.linspace(0, len(y) - 1, n), np.arange(len(y)), y))
    return out


# ------------------------------------------------------------------ Klang
def ton(f, d, ab=12, f2=None):
    t = np.arange(int(d * SR)) / SR
    fr = np.linspace(f, f2 or f, len(t))
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t * ab) * np.minimum(1, t / 0.003)


def misch(ziel, y, t, g=1.0):
    a = int(t * SR)
    if 0 <= a < len(ziel):
        y = y[:len(ziel) - a]; ziel[a:a + len(y)] += g * y


def beat(dur, rng):
    n = int(dur * SR); kick, rest = np.zeros(n), np.zeros(n); sch = 60 / 122
    k = ton(140, 0.28, 14, 42)
    rausch = lambda d, ab: np.diff(rng.standard_normal(int(d * SR) + 1)) * np.exp(-np.arange(int(d * SR)) / SR * ab)
    bass = [55, 55, 65.41, 49]
    for i in range(int(dur / sch) + 1):
        misch(kick, k, i * sch, 0.9)
        misch(rest, rausch(0.05, 90), (i + .5) * sch, 0.13)
        if i % 2:
            misch(rest, rausch(0.16, 28), i * sch, 0.16)
        f = bass[(i // 4) % 4]
        for q in (.5, .75):
            misch(rest, np.tanh(3 * ton(f, 0.2, 9)), (i + q) * sch, 0.3)
        misch(rest, ton(f * [8, 12, 9.5, 12][i % 4], 0.22, 16), (i + .25) * sch, 0.09)
    pump = 1 - 0.6 * np.exp(-(np.arange(n) / SR % sch) * 9)
    return kick * 0.7 + rest * pump


EFFEKT = {
    "plopp": lambda r: ton(420, 0.12, 30, 900), "wumm": lambda r: ton(110, 0.4, 9, 38) + 0.25 * r.standard_normal(int(.4 * SR)) * np.exp(-np.arange(int(.4 * SR)) / SR * 40),
    "ding": lambda r: ton(1180, 0.35, 11) + 0.6 * ton(1770, 0.35, 13),
    "wusch": lambda r: np.convolve(r.standard_normal(int(.26 * SR)), np.ones(14) / 14, "same") * np.sin(np.linspace(0, np.pi, int(.26 * SR))) ** 2 * 2,
}


# ------------------------------------------------------------------ Bild
@lru_cache(None)
def schrift(g):
    return ImageFont.truetype(INTER, g)


@lru_cache(None)
def emoji(z, g):
    im = Image.new("RGBA", (160, 160)); f = ImageFont.truetype(EMOJI, 109)
    ImageDraw.Draw(im).text((80, 80), z, font=f, embedded_color=True, anchor="mm")
    im = im.crop(im.getbbox() or (0, 0, 160, 160))
    return im.resize((max(1, round(im.width * g / im.height)), g), Image.LANCZOS)


def passt(text, breite, start):
    g = start
    while g > 30 and max(schrift(g).getlength(z) for z in text.split("\n")) > breite:
        g -= 4
    return g


def umbruch(text, g, breite):
    zeilen = [""]
    for w in text.split():
        n = (zeilen[-1] + " " + w).strip()
        if schrift(g).getlength(n) > breite and zeilen[-1]:
            zeilen.append(w)
        else:
            zeilen[-1] = n
    return "\n".join(zeilen)


@lru_cache(256)
def wortbild(text, g, farbe, rand=None, dicke=0):
    b = ImageDraw.Draw(Image.new("L", (1, 1))).multiline_textbbox((0, 0), text, font=schrift(g), stroke_width=dicke, align="center", spacing=g * .12)
    im = Image.new("RGBA", (int(b[2] - b[0]) + 8, int(b[3] - b[1]) + 8))
    ImageDraw.Draw(im).multiline_text((4 - b[0], 4 - b[1]), text, font=schrift(g), fill=farbe, stroke_width=dicke, stroke_fill=rand, align="center", spacing=g * .12)
    return im


SYMBOL = re.compile("[\u2600-\u27bf\U0001f000-\U0001faff]\ufe0f?")


@lru_cache(256)
def textbild(text, g, farbe):
    """Wie wortbild, aber mit farbigen Emojis im Text."""
    if not SYMBOL.search(text):
        return wortbild(text, g, farbe)
    zeilen = []
    for z in text.split("\n"):
        teile = [t for t in re.split(f"({SYMBOL.pattern})", z) if t]
        zeilen.append([emoji(t, g) if SYMBOL.fullmatch(t) else t for t in teile])
    lg = lambda t: t.width if isinstance(t, Image.Image) else schrift(g).getlength(t)
    hoehe = round(g * 1.2); breite = [sum(map(lg, z)) for z in zeilen]
    im = Image.new("RGBA", (round(max(breite)) + 8, hoehe * len(zeilen))); d = ImageDraw.Draw(im)
    for i, (z, b) in enumerate(zip(zeilen, breite)):
        x = (im.width - b) / 2
        for t in z:
            if isinstance(t, Image.Image):
                im.alpha_composite(t, (round(x), i * hoehe + round(g * .1)))
            else:
                d.text((x, i * hoehe + g * .98), t, font=schrift(g), fill=farbe, anchor="ls")
            x += lg(t)
    return im


@lru_cache(256)
def karte(text, g, breite, fuell, farbe, rund=44, rand=None):
    t = textbild(umbruch(text, g, breite), g, farbe)
    im = Image.new("RGBA", (t.width + 80, t.height + 64)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((3, 3, im.width - 4, im.height - 4), rund, fuell, rand, 8 if rand else 0)
    im.alpha_composite(t, (40, 32)); return im


def setz(b, im, x, y, s=1.0, dreh=0.0):
    if s <= 0.02:
        return
    if abs(s - 1) > .004:
        im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.BILINEAR)
    if abs(dreh) > .2:
        im = im.rotate(dreh, Image.BICUBIC, expand=True)
    b.paste(im, (round(x - im.width / 2), round(y - im.height / 2)), im)


def plopp(t, d=0.22):
    if t <= 0:
        return 0.0
    x = min(1, t / d)
    return 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2


@lru_cache(None)
def strahlen(i):
    a, z, _, _ = FARBEN[i]; g = 2400
    im = Image.new("RGB", (g, g), a); d = ImageDraw.Draw(im)
    for k in range(12):
        d.pieslice((-600, -600, g + 600, g + 600), k * 30, k * 30 + 15, fill=z)
    return im


def hintergrund(i, t):
    im = strahlen(i).rotate(t * 14, Image.NEAREST)
    return im.crop((660, 240, 660 + W, 240 + H))


def rein(w):
    return re.sub(r"[^\wäöüß]", "", w.lower())


def untertitel(b, s, t, y=1500):
    w = [x for x in s["zeiten"] if x[1] <= t + 0.04]
    if not w:
        return
    k = (len(w) - 1) // 3 * 3; teil = s["zeiten"][k:k + 3]
    g = passt(" ".join(x[0] for x in teil), 940, 92); luecke = g * .26
    br = [schrift(g).getlength(x[0]) for x in teil]; x = W / 2 - (sum(br) + luecke * (len(br) - 1)) / 2
    for i, (z, a, e) in enumerate(teil):
        if a <= t + 0.04:
            aktiv = k + i == len(w) - 1
            setz(b, wortbild(z, g, GELB if aktiv else WEISS, SCHWARZ, 12), x + br[i] / 2, y, 0.8 + 0.2 * plopp(t - a + 0.04, .12))
        x += br[i] + luecke


def zeichne(s, t):
    """Eine Szene zum Zeitpunkt t (Sekunden seit Szenenbeginn)."""
    fi = s["farbe"]; _, _, tf, bf = FARBEN[fi]; b = hintergrund(fi, t + s["start"]); typ = s["typ"]
    if typ == "wort":
        w = s["zeiten"]; betont = {rein(x) for z in s.get("betont", []) for x in z.split()}
        gruppen = s["gruppen"]; gi = max([i for i, g in enumerate(gruppen) if w[g[0]][1] <= t + .04], default=0)
        zeilen = gruppen[gi]; my = 1010 if s.get("emoji") else 900
        bilder = [wortbild(w[i][0].upper(), passt(w[i][0].upper(), 960, 210), bf if rein(w[i][0]) in betont else tf) for i in zeilen]
        ges = sum(x.height + 36 for x in bilder) - 36; y = my - ges / 2
        for i, im in zip(zeilen, bilder):
            setz(b, im, W / 2, y + im.height / 2, plopp(t - w[i][1] + .05, .14), -3 if i % 2 else 2); y += im.height + 36
        if s.get("emoji"):
            setz(b, emoji(s["emoji"], 380), W / 2, 480, plopp(t, .25) * (1 + .05 * math.sin(t * 9)), 9 * math.sin(t * 6))
    elif typ == "gedanke":
        setz(b, emoji(s["emoji"], 520), W / 2 + 10 * math.sin(t * 23), 1130, plopp(t, .2))
        for i, (z, a) in enumerate(zip(s["gedanken"], s["punkte"])):
            setz(b, karte(z, 62, 620, WEISS, SCHWARZ), [360, 700, 480][i % 3], [330, 540, 750][i % 3] + 8 * math.sin(t * 4 + i), plopp(t - a), [-5, 4, -2][i % 3])
    elif typ == "chat":
        d = ImageDraw.Draw(b); d.rounded_rectangle((90, 230, 990, 1390), 80, SCHWARZ); d.rounded_rectangle((112, 252, 968, 1368), 62, (236, 229, 221))
        d.rounded_rectangle((112, 252, 968, 392), 62, (18, 140, 126)); d.rectangle((112, 330, 968, 392), fill=(18, 140, 126))
        n = wortbild(s["name"], 60, WEISS); b.paste(n, (180, 296), n); y = 440
        for i, ((wer, z), a) in enumerate(zip(s["nachrichten"], s["punkte"])):
            im = karte(z, 68, 600, (200, 250, 190) if wer == "ich" else WEISS, SCHWARZ, 36)
            if t < a and t > a - .45 and wer != "ich":
                setz(b, karte("• • •", 68, 600, WEISS, (150, 150, 150), 36), 270, y + 50)
            setz(b, im, 940 - im.width / 2 if wer == "ich" else 140 + im.width / 2, y + im.height / 2, plopp(t - a, .16)); y += im.height + 34
    elif typ == "balken":
        d = ImageDraw.Draw(b)
        for i, ((z, h, em), a) in enumerate(zip(s["balken"], s["punkte"])):
            x = 310 + i * 460; p = 1 - (1 - min(1, max(0, (t - a) / .5))) ** 3; o = 1220 - 760 * h / 100 * p
            d.rounded_rectangle((x - 130, min(o, 1210), x + 130, 1225), 30, tf if i == 0 else bf, SCHWARZ, 8)
            setz(b, emoji(em, 190), x, o - 120, plopp(t - a, .2), 6 * math.sin(t * 7 + i))
            setz(b, wortbild(umbruch(z, 54, 400), 54, tf), x, 1300, plopp(t - a, .2))
        n = wortbild("schematisch", 34, tf); b.paste(n, (W // 2 - n.width // 2, 1400), n)
    elif typ == "stempel":
        setz(b, karte(s["zeile"], 92, 760, WEISS, SCHWARZ), W / 2, 640, plopp(t, .2), -2)
        a = s["punkte"][0]
        if t >= a:
            im = karte(s["stempel"], passt(s["stempel"], 760, 190), 900, WEISS, ROT, 30, ROT)
            setz(b, im, W / 2, 1090, 1 + 1.6 * max(0, 1 - (t - a) / .1), 12)
    else:
        setz(b, emoji(s["emoji"], 420), W / 2, 560, plopp(t, .25) * (1 + .07 * math.sin(t * 10)), 8 * math.sin(t * 6))
        g = 104; setz(b, wortbild(umbruch(s["zeile"], g, 920), g, tf), W / 2, 1000, plopp(t - .1))
        setz(b, karte("Folgen für mehr", 58, 800, ROT, WEISS, 60), W / 2, 1340, plopp(t - .5) * (1 + .03 * math.sin(t * 12)))
    if typ not in ("wort", "cta"):
        untertitel(b, s, t)
    return b


def bild(szenen, dur, werbung, i):
    t = i / FPS; s = next((x for x in reversed(szenen) if x["start"] <= t + 1e-6), szenen[0]); u = t - s["start"]
    b = zeichne(s, u)
    # Kamera: beim Schnitt rein, dann langsamer Zoom, Schlag bei Akzenten
    z = 1 + .10 * max(0, 1 - u / .16) + .035 * u / max(1, s["dauer"]) + sum(.05 * max(0, 1 - (u - p) / .12) for p in s["punkte"] if u >= p)
    ruck = 14 * max(0, 1 - (u - s["punkte"][0]) / .2) * math.sin(u * 90) if s["typ"] == "stempel" and u >= s["punkte"][0] else 0
    bw, bh = W / z, H / z; x0 = (W - bw) / 2 + ruck / z * (0 if z < 1.02 else 1); y0 = (H - bh) / 2
    b = b.resize((W, H), Image.BILINEAR, (max(0, x0), y0, min(W, max(0, x0) + bw), y0 + bh))
    d = ImageDraw.Draw(b); d.rectangle((0, H - 14, W * t / dur, H), fill=ROT)
    if werbung:
        k = karte("Werbung", 44, 400, SCHWARZ, WEISS, 24); b.paste(k, (40, 120), k)
    return b


_G = {}


def _start(*a):
    _G["a"] = a


def _roh(i):
    return bild(*_G["a"], i).tobytes()


def plane(v, stimmen, pause=0.06):
    """Szenen mit Zeiten versehen; Rueckgabe Szenen und Gesamtdauer."""
    t = 0.0; szenen = []
    for i, (s, y) in enumerate(zip(v["szenen"], stimmen)):
        s = dict(s); spr = len(y) / SR; s["start"] = t; s["farbe"] = i % len(FARBEN)
        s["dauer"] = spr + pause + (1.1 if i == len(v["szenen"]) - 1 else .7 if s["typ"] == "chat" else 0)  # Pointe lesen lassen
        ws = s["sagt"].split(); g = [len(w) + 2 + (4 if w[-1] in ".,!?:" else 0) for w in ws]; acc = 0; s["zeiten"] = []
        for w, k in zip(ws, g):
            s["zeiten"].append((w.strip(".,:;„“\"") or w, spr * acc / sum(g), spr * (acc + k) / sum(g))); acc += k
        # hoechstens drei Woerter gleichzeitig, Satzende trennt
        gr = [[]]
        for j, w in enumerate(ws):
            gr[-1].append(j)
            if (len(gr[-1]) == 3 or w[-1] in ".!?:") and j < len(ws) - 1:
                gr.append([])
        s["gruppen"] = gr
        n = {"gedanke": len(s.get("gedanken", [])), "chat": len(s.get("nachrichten", [])), "balken": 2}.get(s["typ"], 0)
        s["punkte"] = [spr * .55] if s["typ"] == "stempel" else [.12 + k * spr * .8 / n for k in range(n)]
        szenen.append(s); t += s["dauer"]
    return szenen, t


def tonspur(szenen, stimmen, dur, pfad):
    rng = np.random.default_rng(1); n = int(dur * SR); st, fx = np.zeros(n), np.zeros(n)
    for i, (s, y) in enumerate(zip(szenen, stimmen)):
        misch(st, y / (np.sqrt((y ** 2).mean()) + 1e-9) * .13, s["start"])
        if i:
            misch(fx, EFFEKT["wusch"](rng), max(0, s["start"] - .12), .35)
        art = {"chat": "ding", "stempel": "wumm"}.get(s["typ"], "plopp")
        for p in s["punkte"]:
            misch(fx, EFFEKT[art](rng), s["start"] + p, {"ding": .10, "wumm": .55}.get(art, .2))
    huell = np.convolve(np.abs(st), np.ones(4410) / 4410, "same"); duck = 1 - .5 * np.clip(huell / .06, 0, 1)
    mix = st + fx + beat(dur, rng) * .13 * duck; mix[-int(.4 * SR):] *= np.linspace(1, 0, int(.4 * SR))
    mix = np.tanh(mix * 1.1)
    with wave.open(pfad, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix / max(1e-9, np.abs(mix).max()) * .95 * 32767).astype(np.int16).tobytes())


def main():
    p = argparse.ArgumentParser(); p.add_argument("datei"); p.add_argument("--stimme", type=int, choices=range(10))
    p.add_argument("--ausgabe", default=os.path.join(HIER, "videos", "out")); p.add_argument("--bilder", action="store_true")
    a = p.parse_args(); v = json.load(open(a.datei, encoding="utf-8")); pruefe(v); os.makedirs(a.ausgabe, exist_ok=True)
    sid = a.stimme if a.stimme is not None else v.get("stimme", 7)
    stimmen = sprich([s["sagt"] for s in v["szenen"]], sid); szenen, dur = plane(v, stimmen)
    ziel = os.path.join(a.ausgabe, v["slug"]); arg = (szenen, dur, bool(v.get("affiliate")))
    print(f"{len(szenen)} Szenen, {dur:.1f} s, Stimme {sid}")
    kb = [bild(*arg, int((s["start"] + s["dauer"] * .85) * FPS)).resize((270, 480)) for s in szenen]
    sp = 6; bogen = Image.new("RGB", (270 * sp, 480 * math.ceil(len(kb) / sp)))
    for i, k in enumerate(kb):
        bogen.paste(k, (i % sp * 270, i // sp * 480))
    bogen.save(ziel + "_kontrolle.jpg", quality=88)
    if a.bilder:
        return
    tonspur(szenen, stimmen, dur, ziel + ".wav")
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                           "-i", ziel + ".wav", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-af", "loudnorm=I=-14:TP=-1.5",
                           "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-shortest", "-movflags", "+faststart", ziel + ".mp4"], stdin=subprocess.PIPE)
    with Pool(os.cpu_count(), _start, arg) as pool:
        for roh in pool.imap(_roh, range(int(dur * FPS)), chunksize=8):
            ff.stdin.write(roh)
    ff.stdin.close()
    if ff.wait():
        sys.exit("ffmpeg fehlgeschlagen")
    os.remove(ziel + ".wav")
    c = hintergrund(1, 0); setz(c, emoji(next((s["emoji"] for s in szenen if s.get("emoji")), "🧠"), 460), W / 2, 520)
    t = umbruch(v["cover"].upper(), 190, 980); setz(c, wortbild(t, passt(t, 980, 190), WEISS, SCHWARZ, 14), W / 2, 1120, 1, 3); c.save(ziel + "_cover.jpg", quality=92)
    with open(ziel + "_posting.md", "w", encoding="utf-8") as f:
        f.write(f"# Posting-Paket\n\n## TikTok\n{v['tiktok']}\n\n## YouTube Shorts\n**Titel:** {v['yt_title']}\n\n{v['yt_desc']}\n\n**Tags:** {v['yt_tags']}\n")
    print("fertig:", ziel + ".mp4")


if __name__ == "__main__":
    main()
