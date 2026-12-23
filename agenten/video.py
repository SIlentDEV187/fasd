#!/usr/bin/env python3
"""Rendert ein Video aus agenten/videos/<slug>.json mit der lokalen Stimme (keine ElevenLabs).

  video.py <slug> [--ausgabe ORDNER]
"""
import argparse, json, os, subprocess, sys, tarfile, urllib.request

HIER = os.path.dirname(os.path.abspath(__file__))
STIMMEN = os.path.join(HIER, ".stimmen")
URL = "https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-de-thorsten-low.tar.gz"
PFLICHT = ["slug", "nr", "title", "theme", "shapes", "sentences", "cta", "thumb", "thumb_hl",
           "tiktok", "yt_title", "yt_desc", "yt_tags"]


def pruefe(v):
    fehlt = [k for k in PFLICHT if k not in v]
    if fehlt:
        raise ValueError(f"Felder fehlen: {fehlt}")
    if "elevenlabs" in json.dumps(v).lower():
        raise ValueError("ElevenLabs-Hinweis gehoert nicht in kommerzielle Videos")
    if any(len(z) > 28 for z in v["cta"].split("\n")):
        raise ValueError("'cta': hoechstens 28 Zeichen pro Zeile, sonst ragt der Text aus dem Kasten")
    if v.get("affiliate"):
        for k in ("tiktok", "yt_title", "yt_desc"):
            if not v[k].lstrip().lower().startswith(("werbung", "anzeige")):
                raise ValueError(f"Affiliate-Video: '{k}' muss mit 'Werbung' oder 'Anzeige' beginnen")


def stimme():
    try:
        import piper  # noqa: F401
    except ImportError:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", "piper-tts"], check=True)
    if not os.path.exists(os.path.join(STIMMEN, "de-thorsten-low.onnx")):
        os.makedirs(STIMMEN, exist_ok=True)
        with urllib.request.urlopen(URL, timeout=300) as r, tarfile.open(fileobj=r, mode="r|gz") as t:
            t.extractall(STIMMEN, filter="data")


def main():
    p = argparse.ArgumentParser(); p.add_argument("slug"); p.add_argument("--ausgabe", default=os.path.join(HIER, "videos", "out"))
    a = p.parse_args()
    with open(os.path.join(HIER, "videos", a.slug + ".json"), encoding="utf-8") as f:
        v = json.load(f)
    pruefe(v); v["theme"] = tuple(map(tuple, v["theme"]))
    stimme()
    os.environ.update(USE_PIPER="1", PIPER_DIR=STIMMEN)
    sys.path.insert(0, os.path.join(HIER, "..", "tiktoks"))
    import render3d
    work = os.path.join(a.ausgabe, "_work"); os.makedirs(work, exist_ok=True)
    render3d.render3d(v, a.ausgabe, work)


if __name__ == "__main__":
    main()
