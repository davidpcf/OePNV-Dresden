# Fahrten von Straßenbahn und S-Bahn Dresden

Sammelt ohne Pause aus der EFA-Schnittstelle des VVO (`efa.vvo-online.de/std3`) alle Fahrten der Dresdner Straßenbahn
und der S-Bahn mit Soll- und Ist-Zeit je Halt. Daraus entsteht die Abfahrtspünktlichkeit (Ist-Abfahrt minus Soll-Abfahrt).
Die Seite `strassenbahn-dresden-live.html` lädt die Daten über `raw.githubusercontent.com`.

Genauigkeit: Die EFA liefert die Straßenbahn auf 6 Sekunden genau, die S-Bahn nur in ganzen Minuten. Ankunft und Abfahrt
sind an jedem Halt dieselbe Zeit, deshalb gibt es keine Haltezeiten.

**Code (Zweig `main`)**
- `collector/collect.mjs`: Ein Aufruf läuft 14 Minuten und arbeitet jede Minute. Alle 10 Minuten liest er die Abfahrtstafeln
  von Knoten, Endstellen und S-Bahn-Stationen und merkt sich neue Fahrten. Laufende Fahrten ruft er etwa alle 5 Minuten ab
  und noch einmal kurz nach ihrem Ende, denn die EFA löscht die Echtzeitwerte wenige Minuten nach Fahrtende. Eine Zeit gilt
  als gemessen, sobald sie vor dem Abruf liegt; Prognosen zählen nicht.
- `collector/efa.mjs`: Zugriff auf die EFA, Liste der Tafeln, Betriebstag (3 bis 3 Uhr).
- `collector/build.mjs`: fasst die Tagesverteilungen der letzten 56 Betriebstage zu `stats.json` zusammen.
- `collector/cover.mjs`: merkt sich jeden Lauf (`runs.json`) und entscheidet, welche Stunden und Betriebstage lückenlos
  erfasst sind. Nur diese gehen in Statistik und Simulation ein.
- `.github/workflows/collect.yml`: Ein Lauf sammelt rund 5 h 40 min lang, speichert alle 15 Minuten und startet dann selbst
  den nächsten. Der GitHub-Zeitplan dient nur als Rückfallebene. Anhalten: laufenden Lauf mit „Cancel workflow“ abbrechen;
  neu starten über „Run workflow“.

**Daten (Zweig `data`, wird bei jedem Speichern als einzelner Commit ersetzt, damit das Repo nicht wächst)**
- `stats.json`: Verteilung der Abfahrtsverspätung in Sekunden (`p`) je `Haltestelle (EFA-ID) | Linie | nächster Halt | Stunde der Soll-Abfahrt`, dazu `hc` (lückenlos erfasste Tage je Stunde).
- `daily/<Betriebstag>.json`: dieselben Verteilungen je Tag.
- `trips/<Betriebstag>.json`: jede Fahrt `[Linie, Richtungstext, [[Haltestelle, Soll an, Soll ab, Ist an, Ist ab], …]]` in
  Sekunden seit 0 Uhr des Betriebstags, 30 Tage lang; `trips/index.json` listet die Tage. Daraus spielt die Seite im Modus
  Simulation vergangene Tage ab.
- `runs.json`: erfasste Zeiträume. `state.json`: vorgemerkte und laufende Fahrten.

Das Repository muss öffentlich sein: Dann sind die Actions-Minuten frei und die Seite kann die Daten ohne Anmeldung laden.
