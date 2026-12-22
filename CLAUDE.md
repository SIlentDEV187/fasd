# Betriebszentrale – CRM/ERP für Gebäudereinigung, Wäscherei, Entrümpelung

Next.js 16 (App Router), React 19, TypeScript strict, PostgreSQL 16 + Drizzle, Better Auth, Tailwind 4. Oberfläche und Fachbegriffe deutsch, Tabellen/Code englisch.

## Befehle
`npm run dev` · `npm run typecheck` · `npm test` (Unit + Integration, eigene DB `crm_test`) · `npm run test:e2e` (braucht Build + Demodaten) · `npm run db:reset` (nur lokal: leeren, migrieren, Demodaten) · `npm run db:generate -- --name x` · `npm run worker`

## Architektur in fünf Sätzen
1. **Ressource** (`defineResource`, `src/lib/server/resource.ts`): Tabelle + Felder ⇒ Liste, Formular, Detailseite, REST, CSV, Suche, OpenAPI entstehen automatisch unter `/<slug>`.
2. **Befehl** (`defineCommand`, `src/lib/server/command.ts`): jede fachliche Zustandsänderung; ein Weg für UI, API, Offline-Sync, Automatisierung, Tests. Aufruf im Browser: `runCommand(name, input)`.
3. **Modul** (`src/modules/<m>/index.ts`): exportiert `{ resources, commands, orderGuards, dailyJobs, eventHandlers }`, registriert in `src/modules/registry.ts`. Fachlogik in `service.ts` (nimmt `tx, ctx`), Detailseiten-Panels in `panels.tsx`.
4. **Eigene Seite**: `src/app/(app)/<slug>/page.tsx` überschreibt die generische Route; `RecordPage`, `DataTable`, `ActionBar` wiederverwenden.
5. **Ereignis**: `emit(tx, ctx, "typ", tabelle, id, payload, dedupeKey?)` in derselben Transaktion; Worker verarbeitet Regeln und `eventHandlers`.

## Verbindliche Regeln
- Mandantendaten nur über `withTenant(ctx, tx => …)`. Nie `rawDb()` für Fachdaten, nie die Eigentümerrolle zur Laufzeit.
- `ctx` immer aus `requireCtx`/`apiCtx` (Seiten/Routen) bzw. `loadCtx`. Rechte: `requireCtx("x:view")`, `can(ctx, …)`, `scopeOf`. Umfang `own/team/branch` stets berücksichtigen (`src/lib/server/scopes.ts`); Ressourcen ohne `branchId` brauchen `scope` oder `shared: true`, sonst wird verweigert.
- Kunden (`ctx.customerId`) dürfen nur Befehle mit `audience: "portal"`; jede Portalabfrage filtert auf `customerId` und Freigabe (`portalVisible`).
- Interne Kosten/Margen: Recht `margins:view`; nie auf Kundendokumenten oder im Portal.
- Geld: `src/lib/money.ts` (Decimal), DB `numeric`; Werte sind Strings. Keine Floats.
- Datum: fachliche Tage als `YYYY-MM-DD`, Zeitpunkte `timestamptz`; lokale Zeit immer `Europe/Berlin` (`luxon`, `format.ts`).
- Sperren: Zustandswechsel liest mit `.for("update")`. Eindeutigkeit über DB-Constraint, nicht nur im Code.
- Fachfehler: `AppError`/`conflict`/`notFound` mit deutscher, handlungsleitender Meldung; Feldfehler über `fields`.
- Statuswerte sind Drizzle-Text-Enums (CHECK wird automatisch erzeugt); Bezeichnung und Farbe in `src/lib/labels.ts` ergänzen.
- Neue Tabelle: `base()` verwenden, `db:generate`, `db:migrate` (Härtung setzt RLS, zusammengesetzte FKs, Audit automatisch).
- Nichts versenden: E-Mails entstehen als Entwurf mit Freigabe; ohne SMTP Status „simuliert“. Keine vorgetäuschten Integrationen, Kennzahlen oder Buttons ohne Funktion.
- Keine personenbezogenen Daten in Logs. Keine Diagnosen bei Abwesenheiten.

## Oberfläche
Bausteine: `components/layout` (PageHeader, Panel, Facts, Ledger, Notice, Empty, Table), `ui` (Button, Input, Select, FormField, Dialog, Menu, Tabs, StatusBadge, DivisionMark), `button-style` (Links als Schaltfläche, auch in Serverkomponenten), `actions` (ActionBar, ActionButton, useAction), `data-table`, `field-input`, `relation-picker`, `record-extras` (Upload), `charts`. Farben nur über Tokens (`bg-surface`, `text-muted`, `text-crit` …), nie feste Farbwerte. Kein Großschreiben von Labels, keine Pfeile in Buttontexten, keine KPI-Kachelwände. Jede Seite: 390 px und 1440 px, Tastatur, Leer-/Lade-/Fehlerzustand, Dark Mode.

## Tests
Integration: `tests/integration/<modul>.test.ts` mit `makeTenant()` und `run(befehl, ctx, input)` aus `harness.ts`. Abnahmetests tragen ihre Kennung (T01–T24) im Namen. Tests nie abschwächen.
