# ChatGPT-Prompts für Flyer & Social Media
**Anzhelikas Gebäudereinigung & Wäscherei** · Stand 21.12.2026

## So funktioniert das (kurz gelernt)
- **GPT-6.3 Astra** ist ein *Denk-Modell*. Es zeichnet nicht selbst, sondern ruft das Bild-Werkzeug von ChatGPT auf (vermutlich „Images 2.6“). Du wählst also Astra aus und gibst ihm den Prompt, dann plant Astra das Layout und lässt das Bild erzeugen.
- **Text in „Anführungszeichen“** wird genau so geschrieben. Text ohne Anführungszeichen formuliert die KI eventuell um.
- **Kurze Zeilen** (unter 8 Wörter) und **insgesamt unter 50 Wörter** Text, sonst kommen Fehler.
- Am Ende immer **„No other text.“**, sonst erfindet die KI Kleingedrucktes oder falsche Webadressen.
- Für den **Druck**: höchste Qualität / 2K–4K einstellen (falls die Auswahl erscheint).
- **Immer kontrollieren:** Telefonnummer, E-Mail und Umlaute (ä, ü, ß) Buchstabe für Buchstabe prüfen!
- Wenn ein Detail falsch ist: nicht neu anfangen, sondern im gleichen Chat schreiben: *„Gleiches Bild, nur die Telefonnummer korrigieren zu "0152 0767 1890"“*.

---

## Prompt 1 – Flyer Vorderseite (A5 Hochformat)
```
Create a print-ready A5 portrait flyer (aspect ratio 2:3, highest quality, sharp text rendering) for a small local cleaning and laundry company in Bremen, Germany. It will be printed and handed to property managers, doctors' offices and shops.

Style: premium, calm, trustworthy, Scandinavian-minimal. Lots of white space. Colors: deep navy #0F2A47, fresh turquoise #2BB5B8, white, tiny mint accent. Modern bold sans-serif headline, clean sans-serif body.

Composition:
- Top 45%: realistic photo of a freshly cleaned, sunlit stairwell in a typical German apartment building (light stone steps, white walls, wooden handrail), spotless, soft morning light. Not an office tower, no skyscrapers.
- Below the photo, the headline block, then a list of five services, each with a thin turquoise line icon.
- A rounded turquoise box near the bottom, then the phone number very large in navy.

Render this German text exactly, with umlauts:
"Anzhelikas"
"Gebäudereinigung & Wäscherei"
"Bremen-Blumenthal"
"Büro & Praxis"
"Treppenhaus"
"Fenster & Glas"
"Bau-Endreinigung"
"Wäscheservice"
"Kostenlose Besichtigung"
"0152 0767 1890"

No other text. No logos, prices, ratings, website or QR code.
```

## Prompt 2 – Flyer Rückseite (A5 Hochformat)
```
Create the back side of the same A5 portrait flyer (aspect ratio 2:3, highest quality, sharp text rendering). Same colors (#0F2A47 navy, #2BB5B8 turquoise, white), same fonts, same calm premium style.

Composition:
- Top 30%: realistic close-up photo of hands in turquoise gloves wiping a large window streak-free, bright daylight, green trees outside.
- Middle: title, then five short lines, each with a turquoise checkmark.
- Bottom: navy box with white contact text.

Render this German text exactly:
"Warum Anzhelikas?"
"Kurze Wege in Bremen-Nord"
"Reinigung + Wäsche aus einer Hand"
"Persönlich, kein Callcenter"
"Feste Preise, festes Team"
"Ohne Umsatzsteuer"
"Jetzt anfragen:"
"0152 0767 1890"
"info@anzhelikas-reinigung.com"

No other text.
```
> Den Pflicht-Satz **„Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.“** danach in Canva klein unten einfügen – kleine Schrift macht die KI oft falsch.

## Prompt 3 – Instagram / Facebook Post (quadratisch)
```
Create a square 1:1 social media post (high quality, sharp text) for a local cleaning and laundry company. Bright, premium, minimal. Colors navy #0F2A47 and turquoise #2BB5B8 with white.

Background: realistic photo of a spotless, sunlit doctor's office reception in Germany with neatly folded white towels on the counter. Darker navy gradient at the bottom third for text.

Render this German text exactly:
"Sauber. Zuverlässig."
"Aus Bremen-Nord."
"Wir haben freie Termine!"
"0152 0767 1890"
Small at the top: "Anzhelikas Gebäudereinigung & Wäscherei"

No other text.
```

## Prompt 4 – Nur Hintergrundbild ohne Text (sicherste Variante)
```
Realistic, bright, premium advertising photo, portrait 2:3, highest quality. A freshly cleaned stairwell in a classic Bremen apartment building: light stone steps, white walls, wooden handrail, sunlight through a window, everything spotless with a subtle sparkle. Calm, trustworthy mood, small navy and turquoise accents (a turquoise cleaning bucket at the side). Leave the lower 50% calm and empty for text overlay. No text, no letters, no logos, no people's faces.
```
→ Bild herunterladen, in Canva hochladen und deinen Text darüberlegen. Dann stimmt jeder Buchstabe.

## Prompt 5 – Profi-Trick: Astra baut den Flyer als Code (Text 100 % fehlerfrei)
```
You are a senior graphic designer. Design a print-ready A5 portrait flyer (148 x 210 mm) as a single self-contained HTML file with inline CSS that I can open in a browser and print to PDF. Use the brand colors navy #0F2A47 and turquoise #2BB5B8, a modern Google font (e.g. "Plus Jakarta Sans"), generous white space and clean SVG line icons. Leave a placeholder area for a photo at the top. Use exactly this German text and nothing else:
"Anzhelikas" / "Gebäudereinigung & Wäscherei" / "Bremen-Blumenthal" / "Büro & Praxis" / "Treppenhaus" / "Fenster & Glas" / "Bau-Endreinigung" / "Wäscheservice" / "Kostenlose Besichtigung & Festpreis-Angebot" / "0152 0767 1890" / "info@anzhelikas-reinigung.com" / "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet."
Make it look like an award-winning local business flyer, not a template.
```
→ Weil der Text hier als Code geschrieben wird, gibt es **keine Tippfehler**. Laut Berichten ist Astra genau bei solchem code-basierten Design stark.

---
**Quellen:**
- [OpenAI – GPT-6.3 Astra Model](https://developers.openai.com/api/docs/models/gpt-6.3-astra)
- [Simon Willison – GPT-6.3 Astra](https://simonw.substack.com/p/gpt-63-astra-is-a-beast-at-video)
- [Medium – GPT-6.3 Astra Review](https://medium.com/@unfilteredai/gpt-6-3-astra-review-a-big-step-in-value-not-a-leap-in-smarts-0fd3fef99a8f)
- [Riccardo Wolf auf X – Zusammenfassung des OpenAI-Guides](https://x.com/WolfRiccardo/status/2118873640439517354)
- [nanoprompts – ChatGPT Image Prompting Guide](https://nanoprompts.net/guides/chatgpt-image-prompting-guide/)
- [aihowpath – Flyer mit ChatGPT](https://aihowpath.com/how-to-use-chatgpt-to-make-a-flyer/)
- [makifyai – GPT Image 2.6 Guide](https://makifyai.com/blog/gpt-image-2-6-guide)
- [note.com – Flyer-Tipps für ChatGPT Image](https://note.com/sactech/n/n90e97136b93f?hl=en)
