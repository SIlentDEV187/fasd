import os, sys, unittest
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import clip

OK = {**dict.fromkeys(clip.PFLICHT, "x"), "szenen": [
    {"typ": "wort", "sagt": "Eins zwei drei vier. Fünf"}, {"typ": "stempel", "sagt": "a b", "zeile": "z", "stempel": "NEIN"},
    {"typ": "cta", "sagt": "Tschüss", "zeile": "z", "emoji": "🌙"}]}


class Clip(unittest.TestCase):
    def test_gueltig(self):
        clip.pruefe(OK)
        clip.pruefe({**OK, "affiliate": True, "tiktok": "Werbung | a", "yt_title": "Anzeige: a", "yt_desc": "Werbung"})

    def test_sperren(self):
        for v in ({**OK, "tiktok": "Voice: elevenlabs.io"}, {**OK, "affiliate": True}, {"slug": "x"}, {**OK, "szenen": []},
                  {**OK, "szenen": [{"typ": "tanz", "sagt": "a"}]}, {**OK, "szenen": [{"typ": "chat", "sagt": "a"}]},
                  {**OK, "szenen": [{"typ": "balken", "sagt": "a", "balken": [["a", 1, "😬"]]}]}):
            with self.assertRaises(ValueError):
                clip.pruefe(v)

    def test_zeitplan_und_bild(self):
        sz, dur = clip.plane(OK, [np.ones(clip.SR) * .1] * 3)
        self.assertAlmostEqual(sz[1]["start"], 1.06); self.assertAlmostEqual(dur, 4.28)
        self.assertEqual(sz[0]["gruppen"], [[0, 1, 2], [3], [4]])
        for t in (0, .5, 1.7, 4.2):
            self.assertEqual(clip.bild(sz, dur, True, int(t * clip.FPS)).size, (1080, 1920))


if __name__ == "__main__":
    unittest.main()
