# Agenten-Team für Affiliate-Marketing und Sales – Design

**Status:** freigegeben am 2026-12-23.

## Zweck
Ein Chef-Agent läuft nach Zeitplan rund um die Uhr, verteilt Arbeit an Unter-Agenten und
soll Einnahmen über Affiliate-Inhalte (Psychologie-Videos) bringen.

**Änderung vom 2026-12-23 (Nutzer):** Gmail und die Gebäudereinigung gehören nicht dazu.
Kein Agent greift auf ein Postfach zu.

## Rollen
Scout (Partnerprogramme), Content (Skripte, Videos, Posting-Texte), Sales (Link-Seite,
Verkaufstexte, Antwortvorlagen für Kommentare), Prüfer (Kennzeichnung, Fakten, Rechte), Auswertung (Zahlen, Bericht).

## Takt
Alle sechs Stunden ein Arbeitsschritt: Scout, Content, Sales, Auswertung mit Morgenbericht und
Freigabeliste. Stündlich entfällt, weil es ohne Postfach keine Anfragen zu prüfen gibt.

## Auslese (Wunsch des Nutzers)
- Schwacher Agent: Ein Herausforderer mit anderer Arbeitsweise läuft parallel auf denselben Aufgaben.
- Herausforderer besser: Der alte wird entfernt. Sonst fliegt der Herausforderer.
- Gute Agenten werden verdoppelt.
- Annahmen: Entscheidung erst ab einer Mindestzahl Bewertungen; Obergrenze pro Rolle, damit
  der Verbrauch nicht explodiert; der Prüfer nimmt nicht teil, denn sonst würde Nachsicht belohnt.
  Entfernte Agenten werden archiviert, nicht gelöscht.

## Grenzen
- Ohne Ja des Nutzers wird nichts gepostet, verschickt oder bezahlt. Kein Zugriff auf Gmail, Kalender oder Drive.
- Keine Kaltakquise. Affiliate-Inhalte sind als Werbung gekennzeichnet.
- Keine ElevenLabs-Free-Stimme in kommerziellen Inhalten.
- Keine erfundenen Zahlen, Bewertungen oder Links. Keine Kundendaten im Repo.

## Ansätze
1. **Claude-Code-Agenten plus Zeitplan (gewählt):** nutzt vorhandene Zugänge, kein Server.
2. Eigener Server mit API: flexibler, kostet aber Hosting und API-Guthaben und braucht Wartung.
3. No-Code-Werkzeug: schnell verdrahtet, aber die Auslese lässt sich schlecht abbilden.
