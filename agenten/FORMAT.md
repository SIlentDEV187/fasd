# Videoformat „Clip“ (schnell geschnitten)

JSON-Felder: `slug`, `nr`, `stimme` (0–9, Standard 7), `affiliate`, `quellen`, `tiktok`, `yt_title`, `yt_desc`, `yt_tags`,
`cover` (2–4 Wörter) und `szenen` (8–12 Stück, zusammen 20–32 Sekunden, also etwa 60–85 Wörter).

Jede Szene hat `sagt` (gesprochener Text, 3–14 Wörter, Zahlen ausgeschrieben) und `typ`:

| typ | zeigt | weitere Felder |
|---|---|---|
| `wort` | riesige Wörter, einzeln eingeschlagen | `emoji` (optional), `betont`: Liste von Wörtern aus `sagt` |
| `gedanke` | Gesicht mit aufploppenden Gedankenblasen | `emoji`, `gedanken`: 2–3 Texte, je höchstens 22 Zeichen |
| `chat` | Handy-Chat | `name`, `nachrichten`: 2–3 Paare `["ich" oder "du", Text]`, je höchstens 45 Zeichen |
| `balken` | zwei wachsende Balken | `balken`: zwei Einträge `[Beschriftung ≤ 16 Zeichen, Höhe 0–100, Emoji]` |
| `stempel` | Behauptung, dann Stempel drauf | `zeile` (≤ 40 Zeichen), `stempel` (≤ 9 Zeichen, z. B. FALSCH) |
| `cta` | Schluss | `zeile` (≤ 40 Zeichen), `emoji` |

Kein Kalender-Emoji (📅 zeigt immer den 17. Juli).
Regeln: Szene 1 ist der Aufmacher und dauert unter drei Sekunden. Nie zwei gleiche Typen hintereinander außer `wort`.
Die Balken zeigen keine Zahlen und tragen den Hinweis „schematisch“. Letzte Szene ist `cta`.

**Nicht nach Schablone:** YouTube kann Serien, die nach Vorlage aussehen, von der Vergütung ausschließen. Reihenfolge und Auswahl
der Szenentypen deshalb deutlich anders als in den letzten beiden Videos unter `agenten/videos/`. Nicht jedes Video braucht Balken,
Stempel oder einen Chat als Pointe. Jedes Video hat einen eigenen Gedanken, der über die Studie hinausgeht und als eigener gekennzeichnet ist.
Auch der Schluss wechselt: nicht jedes Mal eigener Tipp, Rückgriff auf den Aufmacher, dann `cta`.
