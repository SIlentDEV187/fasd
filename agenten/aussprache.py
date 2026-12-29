#!/usr/bin/env python3
"""Hoerprobe per Spracherkennung: vergleicht das fertige Video mit seinem Skript.

  aussprache.py <slug>      (dauert rund eine Minute je Video, Stuecke von hoechstens 12 s)
"""
import difflib, json, os, re, subprocess, sys, tarfile, urllib.request
import numpy as np

HIER = os.path.dirname(os.path.abspath(__file__))
NAME = "sherpa-onnx-whisper-small"
ORDNER = os.path.join(HIER, ".stimmen", NAME)
URL = f"https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/{NAME}.tar.bz2"


def erkenner():
    if not os.path.exists(os.path.join(ORDNER, "small-tokens.txt")):
        os.makedirs(os.path.dirname(ORDNER), exist_ok=True)
        with urllib.request.urlopen(URL, timeout=300) as r, tarfile.open(fileobj=r, mode="r|bz2") as t:
            t.extractall(os.path.dirname(ORDNER), filter="data")
    import sherpa_onnx
    p = lambda n: os.path.join(ORDNER, n)
    return sherpa_onnx.OfflineRecognizer.from_whisper(
        encoder=p("small-encoder.int8.onnx"), decoder=p("small-decoder.int8.onnx"), tokens=p("small-tokens.txt"),
        language="de", num_threads=4)


def woerter(t):
    return re.findall(r"[\wäöüß]+", t.lower())


def main():
    slug = sys.argv[1]
    v = json.load(open(os.path.join(HIER, "videos", slug + ".json"), encoding="utf-8"))
    roh = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", os.path.join(HIER, "videos", "out", slug + ".mp4"),
                          "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    a = np.frombuffer(roh, np.float32); r = erkenner(); text = ""; i = 0
    while i < len(a):
        ende = min(len(a), i + 12 * 16000)
        if ende < len(a):  # an der leisesten Stelle der letzten 3 s schneiden
            f = np.convolve(a[ende - 48000:ende] ** 2, np.ones(1600), "same"); ende = ende - 48000 + int(f.argmin())
        st = r.create_stream(); st.accept_waveform(16000, a[i:ende]); r.decode_stream(st)
        text += " " + st.result.text; i = ende
    A, B = woerter(" ".join(s["sagt"] for s in v["szenen"])), woerter(text)
    print(f"{slug}: {len(A)} Woerter. Abweichungen (Skript -> verstanden), Zahlen und Schreibweisen ignorieren:")
    for o, x, y, m, n in difflib.SequenceMatcher(None, A, B, autojunk=False).get_opcodes():
        if o != "equal":
            print("  ", " ".join(A[x:y]) or "–", "->", " ".join(B[m:n]) or "–")


if __name__ == "__main__":
    main()
