import os, sys, tempfile, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import auslese as A


def team(*ids, rolle="content"):
    return {"agenten": [{"id": i, "rolle": rolle, "stil": "s", "status": "aktiv"} for i in ids]}


def noten(agent, *punkte, start=0):
    return [{"agent": agent, "aufgabe": f"t{start + n}", "punkte": p, "art": "pruefer"} for n, p in enumerate(punkte)]


def stand(t):
    return {a["id"]: a["status"] for a in t["agenten"]}


class Auslese(unittest.TestCase):
    def test_zu_wenig_noten_aendert_nichts(self):
        t = team("c1")
        self.assertEqual(A.auswerten(t, noten("c1", 10, 10, 10, 10)), [])

    def test_schwacher_bekommt_herausforderer_nur_einmal(self):
        t = team("c1"); n = noten("c1", *[40] * 5)
        self.assertEqual([x["was"] for x in A.auswerten(t, n)], ["herausforderer"])
        self.assertEqual(A.auswerten(t, n), [])
        neu = t["agenten"][1]
        self.assertEqual((neu["status"], neu["gegen"], neu["stil"]), ("herausforderer", "c1", None))

    def test_besserer_herausforderer_ersetzt(self):
        t = team("c1"); n = noten("c1", *[40] * 5); A.auswerten(t, n)
        h = t["agenten"][1]["id"]
        n += noten("c1", *[45] * 5, start=5) + noten(h, *[70] * 5, start=5)
        A.auswerten(t, n)
        self.assertEqual(stand(t), {"c1": "raus", h: "aktiv"})

    def test_schlechter_oder_gleicher_herausforderer_fliegt(self):
        t = team("c1"); n = noten("c1", *[50] * 5); A.auswerten(t, n)
        h = t["agenten"][1]["id"]
        n += noten("c1", *[50] * 5, start=5) + noten(h, *[52] * 5, start=5)
        A.auswerten(t, n)
        self.assertEqual(stand(t)[h], "raus")
        self.assertEqual(stand(t)["c1"], "aktiv")

    def test_duell_zaehlt_nur_gemeinsame_aufgaben(self):
        t = team("c1"); n = noten("c1", *[40] * 5); A.auswerten(t, n)
        h = t["agenten"][1]["id"]
        n += noten(h, *[90] * 5, start=50)
        A.auswerten(t, n)
        self.assertEqual(stand(t), {"c1": "aktiv", h: "herausforderer"})

    def test_guter_wird_einmal_verdoppelt_bis_obergrenze(self):
        t = team("c1"); n = noten("c1", *[90] * 5)
        self.assertEqual([x["was"] for x in A.auswerten(t, n)], ["verdoppelt"])
        self.assertEqual(A.auswerten(t, n), [])
        self.assertEqual(t["agenten"][1]["stil"], "s")
        k = t["agenten"][1]["id"]
        A.auswerten(t, n + noten(k, *[90] * 5))
        k2 = t["agenten"][2]["id"]
        A.auswerten(t, n + noten(k, *[90] * 5) + noten(k2, *[90] * 5))
        self.assertEqual(len(t["agenten"]), A.MAX_PRO_ROLLE)

    def test_pruefer_nimmt_nicht_teil(self):
        t = team("p1", rolle="pruefer")
        self.assertEqual(A.auswerten(t, noten("p1", *[10] * 9)), [])

    def test_echte_ergebnisse_zaehlen_mehr(self):
        n = noten("c1", 90) + [{"agent": "c1", "aufgabe": "t0", "punkte": 10, "art": "ergebnis"}]
        self.assertAlmostEqual(A.schnitt(n, "c1"), 30)

    def test_doppelte_note_ueberschreibt(self):
        n = noten("c1", 10) + noten("c1", 80)
        self.assertEqual(A.schnitt(n, "c1"), 80)

    def test_nutzer_kann_sofort_herausfordern(self):
        t = team("c1"); h = A.herausfordern(t, "c1", "neu")
        self.assertEqual((h["status"], h["gegen"], h["stil"]), ("herausforderer", "c1", "neu"))
        with self.assertRaises(ValueError):
            A.herausfordern(t, "c1", "nochmal")

    def test_ungueltige_eingaben(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "n.jsonl"); t = team("c1")
            for agent, punkte in (("gibtsnicht", 50), ("c1", 101), ("c1", float("nan"))):
                with self.assertRaises(ValueError):
                    A.note(p, t, agent, "x", punkte)
            A.note(p, t, "c1", "x", 50)
            self.assertEqual(len(A.lade_noten(p)), 1)


if __name__ == "__main__":
    unittest.main()
