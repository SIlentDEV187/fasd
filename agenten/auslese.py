#!/usr/bin/env python3
"""Auslese: schwache Agenten bekommen einen Herausforderer, Verlierer fliegen, gute werden verdoppelt.

  auslese.py status
  auslese.py note AGENT AUFGABE PUNKTE [--art pruefer|ergebnis]
  auslese.py stil AGENT "Arbeitsweise"
  auslese.py herausfordern AGENT "Arbeitsweise"   (wenn der Nutzer unzufrieden ist)
  auslese.py auswerten
"""
import argparse, json, os
from datetime import date

HIER = os.path.dirname(os.path.abspath(__file__))
TEAM = os.path.join(HIER, "team.json")
NOTEN = os.path.join(HIER, "bewertungen.jsonl")

MIN_NOTEN = 5        # vorher wird nichts entschieden
FENSTER = 10         # nur die letzten Aufgaben zaehlen
SCHWACH, GUT = 60, 80
VORSPRUNG = 5        # so viel besser muss der Herausforderer sein
MAX_PRO_ROLLE = 3    # Obergrenze aktiver Agenten je Rolle (Verbrauch)
GEWICHT = {"pruefer": 1, "ergebnis": 3}  # echte Klicks/Verkaeufe zaehlen mehr
FEST = {"pruefer"}   # sonst wuerde ein nachsichtiger Pruefer belohnt


def pro_aufgabe(noten, agent):
    """{aufgabe: gewichtete Punkte}, in Reihenfolge; spaetere Note gleicher Art ersetzt fruehere."""
    arten = {}
    for n in noten:
        if n["agent"] == agent:
            arten.setdefault(n["aufgabe"], {})[n["art"]] = n["punkte"]
    return {a: sum(GEWICHT[k] * p for k, p in d.items()) / sum(GEWICHT[k] for k in d) for a, d in arten.items()}


def schnitt(noten, agent):
    w = list(pro_aufgabe(noten, agent).values())[-FENSTER:]
    return sum(w) / len(w) if w else None


def neuer(team, vorbild, status, stil, **extra):
    nr = 1 + sum(a["rolle"] == vorbild["rolle"] for a in team["agenten"])
    a = {"id": f"{vorbild['rolle']}-{nr}", "rolle": vorbild["rolle"], "stil": stil,
         "status": status, "seit": date.today().isoformat(), **extra}
    team["agenten"].append(a)
    return a


def raus(a, grund):
    a.update(status="raus", raus_am=date.today().isoformat(), grund=grund)


def auswerten(team, noten):
    """Aendert team und gibt die Liste der Entscheidungen zurueck."""
    log = []
    nach_id = {a["id"]: a for a in team["agenten"]}
    for h in [a for a in team["agenten"] if a["status"] == "herausforderer"]:
        alt = nach_id[h["gegen"]]
        ph, pa = pro_aufgabe(noten, h["id"]), pro_aufgabe(noten, alt["id"])
        beide = [x for x in ph if x in pa][-FENSTER:]
        if len(beide) < MIN_NOTEN:
            continue
        sh, sa = (sum(p[x] for x in beide) / len(beide) for p in (ph, pa))
        text = f"{h['id']} {sh:.0f} gegen {alt['id']} {sa:.0f}"
        if sh >= sa + VORSPRUNG:
            raus(alt, text); h["status"] = "aktiv"
            log.append({"was": "ersetzt", "agent": alt["id"], "neu": h["id"], "text": text})
        else:
            raus(h, text)
            log.append({"was": "herausforderer_raus", "agent": h["id"], "text": text})
    if log:
        return log  # nach einem Duell erst wieder neue Noten sammeln
    for a in [a for a in team["agenten"] if a["status"] == "aktiv" and a["rolle"] not in FEST]:
        s = schnitt(noten, a["id"])
        if len(pro_aufgabe(noten, a["id"])) < MIN_NOTEN:
            continue
        aktive = sum(b["rolle"] == a["rolle"] and b["status"] == "aktiv" for b in team["agenten"])
        duell = any(b["status"] == "herausforderer" and b["rolle"] == a["rolle"] for b in team["agenten"])
        if s < SCHWACH and not duell:
            n = neuer(team, a, "herausforderer", None, gegen=a["id"])
            log.append({"was": "herausforderer", "agent": a["id"], "neu": n["id"], "text": f"Schnitt {s:.0f}"})
        elif s >= GUT and not a.get("verdoppelt") and aktive < MAX_PRO_ROLLE:
            n = neuer(team, a, "aktiv", a["stil"], kopie_von=a["id"]); a["verdoppelt"] = True
            log.append({"was": "verdoppelt", "agent": a["id"], "neu": n["id"], "text": f"Schnitt {s:.0f}"})
    return log


def herausfordern(team, agent, stil):
    """Nutzer findet einen Agenten schwach: sofort Herausforderer, ohne auf Noten zu warten."""
    a = next((x for x in team["agenten"] if x["id"] == agent and x["status"] == "aktiv"), None)
    if a is None or a["rolle"] in FEST:
        raise ValueError(f"Kein herausforderbarer Agent: {agent}")
    if any(b["status"] == "herausforderer" and b["rolle"] == a["rolle"] for b in team["agenten"]):
        raise ValueError(f"In der Rolle {a['rolle']} laeuft schon ein Duell")
    return neuer(team, a, "herausforderer", stil, gegen=agent)


def lade_noten(pfad=NOTEN):
    if not os.path.exists(pfad):
        return []
    with open(pfad, encoding="utf-8") as f:
        return [json.loads(z) for z in f if z.strip()]


def note(pfad, team, agent, aufgabe, punkte, art="pruefer"):
    if agent not in {a["id"] for a in team["agenten"] if a["status"] != "raus"}:
        raise ValueError(f"Kein laufender Agent: {agent}")
    if not 0 <= punkte <= 100:
        raise ValueError("Punkte muessen zwischen 0 und 100 liegen")
    with open(pfad, "a", encoding="utf-8") as f:
        f.write(json.dumps({"datum": date.today().isoformat(), "agent": agent, "aufgabe": aufgabe,
                            "punkte": punkte, "art": art}, ensure_ascii=False) + "\n")


def lade_team():
    with open(TEAM, encoding="utf-8") as f:
        return json.load(f)


def sichere_team(team):
    with open(TEAM + ".neu", "w", encoding="utf-8") as f:
        json.dump(team, f, ensure_ascii=False, indent=2); f.write("\n")
    os.replace(TEAM + ".neu", TEAM)


def main():
    p = argparse.ArgumentParser(); s = p.add_subparsers(dest="cmd", required=True)
    s.add_parser("status"); s.add_parser("auswerten")
    n = s.add_parser("note"); n.add_argument("agent"); n.add_argument("aufgabe"); n.add_argument("punkte", type=float)
    n.add_argument("--art", choices=list(GEWICHT), default="pruefer")
    st = s.add_parser("stil"); st.add_argument("agent"); st.add_argument("text")
    hf = s.add_parser("herausfordern"); hf.add_argument("agent"); hf.add_argument("text")
    a = p.parse_args(); team = lade_team(); noten = lade_noten()
    if a.cmd == "note":
        try:
            note(NOTEN, team, a.agent, a.aufgabe, a.punkte, a.art)
        except ValueError as e:
            p.error(str(e))
    elif a.cmd == "herausfordern":
        try:
            print(herausfordern(team, a.agent, a.text)["id"])
        except ValueError as e:
            p.error(str(e))
        sichere_team(team)
    elif a.cmd == "stil":
        treffer = [x for x in team["agenten"] if x["id"] == a.agent]
        if not treffer:
            p.error(f"Unbekannt: {a.agent}")
        treffer[0]["stil"] = a.text; sichere_team(team)
    elif a.cmd == "auswerten":
        log = auswerten(team, noten); sichere_team(team)
        for x in log:
            print(json.dumps(x, ensure_ascii=False))
        print(f"{len(log)} Aenderung(en)")
    else:
        for x in team["agenten"]:
            sc = schnitt(noten, x["id"])
            print(f"{x['id']:<14}{x['status']:<16}{'–' if sc is None else round(sc):>4}  "
                  f"({len(pro_aufgabe(noten, x['id']))} Noten)  {x['stil'] or 'STIL FEHLT'}")


if __name__ == "__main__":
    main()
