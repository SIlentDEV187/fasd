import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import video

OK = dict.fromkeys(video.PFLICHT, "x")


class Pruefe(unittest.TestCase):
    def test_ok(self):
        video.pruefe(OK)
        video.pruefe({**OK, "affiliate": True, "tiktok": "Werbung | a", "yt_title": "Anzeige: a", "yt_desc": "Werbung\na"})

    def test_sperren(self):
        for v in ({**OK, "tiktok": "Voice: elevenlabs.io"}, {**OK, "affiliate": True}, {"slug": "x"}, {**OK, "cta": "a" * 29}):
            with self.assertRaises(ValueError):
                video.pruefe(v)


if __name__ == "__main__":
    unittest.main()
