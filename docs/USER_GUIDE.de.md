# Anleitung — Codescry

Codescry richtet ein **Modell auf deinem Gerät** auf einen Ordner voller Projekte, bewertet
jedes in fünf Bereichen und macht dann aus einem Profil „Über mich“ persönliche
Projektideen. Es gibt kein Konto und keinen Server: Scannen, Analyse, Ergebnisse und dein
Profil bleiben alle auf diesem Rechner.

- [Bevor du anfängst](#before-you-start)
- [Erster Start](#first-run)
- [Dein erster Scan](#your-first-scan)
- [Einen Bericht lesen](#reading-a-report)
- [Erledigen und zurückstellen](#resolve-and-snooze)
- [Die fünf Bereiche](#the-five-axes)
- [Offline-Modus](#offline-mode)
- [Exportieren](#exporting)
- [Ideen-Generator](#idea-generator)
- [Wo deine Daten liegen](#where-your-data-lives)
- [Sichern und wiederherstellen](#back-up-and-restore)
- [Wenn etwas nicht geht](#troubleshooting)

---

## Bevor du anfängst

Die Analyse macht Codescry selbst, für das Modell braucht es aber eine **lokale
Modell-Engine**: Installiere [Ollama](https://ollama.com) und lass es laufen. Codescry spricht
nur über `127.0.0.1:11434` mit ihm — das Modell lädt es *über* die Engine herunter, du musst
also keines von Hand holen.

Codescry gibt es auf Englisch und Deutsch. Es folgt der Sprache deines Systems; ändern kannst
du sie unter **Einstellungen → Darstellung → Sprache** (Automatisch, English oder Deutsch).
Ergebnisse früherer Scans behalten die Sprache, in der sie gescannt wurden.

Grob braucht das Standardmodell 8 GB Arbeitsspeicher (~6 GB frei für das Modell) und ~4 GB
Speicherplatz. Eine GPU ist freiwillig — alles läuft auch auf der CPU, nur langsamer. Grössere
Modelle brauchen mehr (siehe die Tabelle unter [Erster Start](#first-run)).

## Erster Start

Die Einrichtung hat vier Schritte — **Willkommen → Ordner → Modell → Bereiche**. Über die
Schrittanzeige oben springst du zu einem erledigten Schritt zurück; später lässt sich alles
nochmals durchlaufen unter **Einstellungen → Ordner und Scannen → Einrichtung nochmals
durchlaufen**.

### 1. Willkommen

Was die App tut, und der Punkt, den man wiederholen darf: Alles läuft auf deinem Rechner,
nichts wird hochgeladen. Klicke auf **Projektordner wählen**.

### 2. Hauptordner wählen

Zeig Codescry den Ordner, der deine Projekte *enthält* — nicht ein einzelnes Projekt.
**Jeder Unterordner der ersten Ebene gilt als ein Projekt.**

Die `Scan-Tiefe` bestimmt, wie weit hinunter gesucht wird:

| Tiefe | Verhalten |
|---|---|
| **Nur erste Ebene** | Jeder direkte Unterordner des Hauptordners ist ein Projekt |
| **2 Ebenen** | Geht auch in einen Unterordner hinein, wenn er unbestimmt wirkt und kein `.git` hat — für Hauptordner wie `code/web/my-app`, `code/games/my-game` |

Codescry erkennt den Projekttyp an dem, was auf der Festplatte liegt — Node, Python, Rust,
.NET, Godot, Go, Java oder `generic`, wenn nichts passt. Vom Typ hängt ab, was „fehlt“ und
„veraltet“ überhaupt heisst; ein Rust-Projekt wird also nicht an einer Node-Liste gemessen.
Vor dem Weitergehen siehst du, wie viele Projekte gefunden wurden; lässt sich der Ordner nicht
lesen, wähle einen anderen.

### 3. Modell bestätigen

Codescry prüft, ob die Engine läuft und das Modell da ist:

- **Modell bereit** — weiter.
- **Modell nicht installiert** — klicke auf **Modell herunterladen**. Fortschritt und
  Datenmenge laufen live mit, danach wird die Prüfsumme kontrolliert. Bis das fertig ist, kann
  keine Analyse starten.
- **Die lokale Modell-Engine (Ollama) läuft nicht** — starte oder installiere Ollama und
  versuche es nochmals.

Die Auswahl:

| Modell | Grösse | RAM | Hinweise |
|---|---|---|---|
| `gemma3:4b` | ~3,3 GB | 6 GB | **Standard** — ausgewogen und versteht Bilder, der UI-Bereich geht also |
| `qwen3:4b` | ~2,6 GB | 6 GB | Versteht Code besser, keine Bilder → UI-Bereich nicht verfügbar |
| `gemma3:12b` | ~8,1 GB | 12 GB | Langsamer, bessere Befunde; braucht einen stärkeren Rechner |
| `llama3.2:3b` | ~2,0 GB | 4 GB | Am kleinsten und schnellsten, einfachere Befunde, keine Bilder |

Wähle ein Modell mit Bildverständnis, wenn dir der UI-Bereich wichtig ist. Wechseln, testen
oder löschen kannst du Modelle später unter **Einstellungen → Lokales Modell**.

> **Modellsperre.** Ohne bereites Modell kein Scan: „Starten“ und jeder Knopf für einen
> einzelnen Bereich bleiben gesperrt, mit einem Hinweis auf die Einstellungen.

### 4. Standard-Bereiche der Analyse

Alle fünf Bereiche sind eingeschaltet. Schalte hier oder später unter **Einstellungen →
Analyse-Bereiche** ab, was du nicht willst — ein abgeschalteter Bereich wird bei jedem Scan
übersprungen. Beachte den einen Netz-Hinweis bei „Veraltete Technik“ (siehe
[Offline-Modus](#offline-mode)).

**Fertig, zur Übersicht.** Die Übersicht zeigt deine Projekte als gefunden, aber noch nicht
geprüft.

## Dein erster Scan

Klicke in der Übersicht auf **Ersten Scan starten**, auf eine Kachel im **Schnellstart** oder
auf **Starten** in der Navigation — den Knopf gibt es auf jeder Seite. Du wählst **Umfang ×
Bereich**.

| | |
|---|---|
| **Umfang** | Alle Projekte · Ein Projekt (durchsuchbare Liste) |
| **Bereich** | Alle Bereiche · ein einzelner Bereich |
 
„Veraltete Pakete überall“ und „alles zu diesem einen Projekt“ sind also derselbe Knopf.

Während ein Scan läuft, zeigt die Seite **Live-Scan** die Warteschlange:

- **Pause / Fortsetzen** — hält zwischen zwei Arbeitsschritten an, alles Fertige bleibt.
- **Scan abbrechen** — entweder **Nach diesem Projekt stoppen** oder **Sofort stoppen**.
  Fertige Ergebnisse bleiben in beiden Fällen.
- **Restliche Bereiche dieses Projekts überspringen** / **Projekt überspringen** — für das
  eine Repo, das bremst.
- Stand pro Projekt (`wartet`, `wird gerade geprüft`, `fertig`, `fehlgeschlagen`,
  `übersprungen`), eine grobe Restzeit und eine laufende Protokollzeile des aktuellen Bereichs.

Der erste ganze Durchlauf dauert eine Weile — ein lokales Modell arbeitet wirklich pro Projekt
und Bereich, das ist keine Anfrage ins Netz. Bei grossen Projekten steht „arbeitet noch“, damit
es nicht wie hängengeblieben aussieht. Am Ende meldet die App `Scan fertig` und verlinkt den
Portfolio-Bericht.

## Einen Bericht lesen

Öffne ein Projekt aus der Übersicht oder unter **Projekte**.

### Zustandswert

Eine Zahl von 0 bis 100, nur aus **offenen** Befunden berechnet — erledigte und gerade
zurückgestellte zählen nicht:

```
Zustand = 100 − (15 × kritisch + 5 × empfohlen + 1 × optional)     begrenzt auf 0…100
```

| Wert | Stufe |
|---|---|
| 80–100 | **Gesund** |
| 50–79 | **Mittel** |
| 0–49 | **Gefährdet** |

Die Veränderung daneben (`▲ +7 seit dem letzten Scan`) vergleicht mit dem vorherigen Scan des
Projekts.

### Schweregrade

- **kritisch** — kaputt oder wirklich riskant; kostet 15 Punkte.
- **empfohlen** — sollte behoben werden, eilt aber nicht; 5 Punkte.
- **optional** — schön zu haben; 1 Punkt.

### Die fünf Bereiche im Bericht

Jeder Bereich hat seinen eigenen Abschnitt: bei den meisten Befunde, bei „Veraltete Technik“
eine Tabelle der Abhängigkeiten, bei „UI-Beurteilung“ die Bewertung eines Screenshots. Ein
Bereich, der noch nie lief, sagt `Noch nicht geprüft` und hat einen Knopf nur für ihn; ein
fehlgeschlagener zeigt `Analyse unvollständig` und lässt sich nochmals prüfen. Jeder Befund hat
Titel, Erklärung, eine konkrete Empfehlung und, wo vorhanden, Dateiangaben.

### Portfolio

Der **Portfolio-Bericht** fasst alle Projekte zusammen: Anzahl geprüft, durchschnittlicher
Zustand, Anzahl kritischer Befunde, häufigstes Problem, eine **Heatmap der technischen
Schulden** (Projekt × Bereich, gefärbt nach dem höchsten offenen Schweregrad — ein Klick auf
eine Spalte filtert) und eine **Aufgabenliste über alle Projekte**, sortiert danach, was
wirklich am meisten schadet, mit `in N Projekten` bei wiederkehrenden Problemen.

### Verlauf

Der **Scan-Verlauf** braucht zwei Scans eines Projekts, um etwas Nützliches zu zeigen. Danach
siehst du den Verlauf des Zustandswerts und pro Scan die Änderungen: Jeder Befund ist `neu`,
`bleibt` oder `erledigt` — der Unterschied, den du zwischen zwei Durchläufen wirklich behoben
hast.

## Erledigen und zurückstellen

Jeder Befund bekommt einen festen **Fingerabdruck** aus Projekt, Bereich, Art und Ziel. Daran
hängt der Stand über neue Scans hinweg.

Auf jedem Befund:

- **✓ Als erledigt markieren** — fällt aus den offenen Befunden; der Zustandswert steigt sofort.
- **◷ 30 Tage zurückstellen** — 30 Tage verborgen und ohne Wirkung auf den Wert, dann kommt er
  von selbst zurück.
- **↩ Wieder öffnen** — macht beides rückgängig.

Was beim nächsten Scan passiert:

| Du hast | Befund noch vorhanden | Ergebnis |
|---|---|---|
| erledigt | nein | bleibt erledigt, zählt im Verlauf als behoben |
| erledigt | ja | wird wieder geöffnet, mit **wieder offen** — du hast ihn abgehakt, aber er ist noch da |
| zurückgestellt, Frist läuft | ja | bleibt zurückgestellt und ausserhalb des Werts |
| zurückgestellt, Frist vorbei | ja | wieder offen |

„Erledigt“ ist eine Entscheidung, keine Reparatur: Es heisst „darüber habe ich entschieden“ —
genau dafür gibt es das Kennzeichen `wieder offen`.

## Die fünf Bereiche

| Bereich | Frage, die er beantwortet |
|---|---|
| **Fehlende Teile** | Was ein Projekt dieses Typs haben sollte, aber nicht hat |
| **Funktionsvorschläge** | Ergänzungen, die zum Projekt passen |
| **Veraltete Technik** | Installierte Versionen gegen die neusten aus den Paketregistrys |
| **UI-Beurteilung** | Wie die laufende App wirklich aussieht |
| **Ballast** | Dateien, Abhängigkeiten und Funktionen, die nur Gewicht sind |

Feste Fakten misst die App selbst; das Modell bewertet und erklärt. Die Ausgabe des Modells
folgt immer einem festen Schema — freier Text landet nie ungeprüft in der Oberfläche.

### Fehlende Teile

Zwei Durchgänge. Zuerst eine **Prüfung auf Vorhandensein** gegen die erwarteten Teile des
erkannten Typs — README, LICENSE, `.gitignore`, Tests, CI — jeweils mit festem Schweregrad und
einer genauen Empfehlung. Dann ein **Durchgang des Modells** für bis zu 3 tiefere Lücken, die
eine Dateiliste nicht zeigt: fehlende Fehlerbehandlung bei Aufrufen nach aussen, kein
`.env.example`, keine Prüfung von Eingaben, kein Lockfile, keine Anleitung zum Aufsetzen.

Bei „Fehlende Teile“, „Funktionsvorschläge“ und „Ballast“ sieht das Modell auch ein paar kurze
**Auszüge aus dem Quellcode** (zusammen etwa 6 KB). Codescry wählt sie auf deinem Rechner nach
Stichwörtern aus — kein zusätzliches Modell, kein weiterer Download, nichts verlässt den
Computer. Zeilen, die nach Zugangsdaten aussehen, werden so gut wie möglich weggelassen, und
Dateien, die wie Zugangsdaten oder Datenabzüge heissen, werden übersprungen. Codescry liest
`.gitignore` nicht; eine lokale Datei mit Zugangsdaten und unauffälligem Namen kann also
trotzdem dabei sein. Welche Dateien das Modell gelesen hat, steht beim Ergebnis des Bereichs
(`source_files_read`).

### Funktionsvorschläge

Ein reiner Durchgang des Modells über Dateibaum, README, Manifest und ein paar
Quellcode-Auszüge: 2–4 konkrete Ergänzungen, die zu dem passen, was das Projekt *ist*, jede mit
Begründung und Aufwandschätzung (S / M / L) in der Erklärung. Die Schweregrade sind meist
empfohlen oder optional — kritisch nur, wenn das Projekt ohne sie unbrauchbar ist.

### Veraltete Technik

Der einzige Bereich, der das Netz braucht. Er liest die Listen der Abhängigkeiten (npm, PyPI,
NuGet), fragt die öffentlichen Registrys nach der neusten Version jedes Pakets und vergleicht:

| Rückstand | Schweregrad |
|---|---|
| 2 oder mehr Hauptversionen | **kritisch** |
| 1 Hauptversion | **empfohlen** |
| 5 oder mehr Nebenversionen | **empfohlen** |
| weniger Nebenversionen / nur Patches | **optional** |

Das Ergebnis ist eine Tabelle von installiert → neuste. Gibt es nichts zu vergleichen (keine
unterstützte Liste), wird der Bereich übersprungen, statt Befunde zu erfinden; ist alles aktuell,
steht `Alles ist aktuell`. Versionsangaben, die sich nicht in eine Zahl auflösen lassen —
`workspace:`, Git-Adressen, `*`, `latest` — werden übersprungen, nicht geraten.

Offline oder bei unerreichbaren Registrys hält der Bereich deine installierten Versionen ohne
Vergleich fest und zeigt `Offline – die neusten Versionen sind nicht abrufbar` mit **Online
nochmals versuchen**. Er erfindet nie eine „neuste“ Version, die er nicht abrufen konnte.

### UI-Beurteilung

Aus dem Quellcode allein lässt sich keine Oberfläche beurteilen, darum braucht dieser Bereich
ein Bild. **Screenshot anhängen** im UI-Abschnitt, und das Modell beurteilt das Bild lokal — es
wird in den Ergebnisordner kopiert und nirgends hochgeladen. Du bekommst:

- ein Urteil — **modern / in Ordnung / veraltet**,
- eine Zusammenfassung in einem Absatz,
- Notizen zu **Aktualität, Layout, Abständen, Kontrast, Schrift**,
- 1–4 konkrete Befunde.

Dafür braucht es ein Modell mit Bildverständnis (`gemma3:4b` oder `gemma3:12b`). *Lauffähige
Web-Projekte automatisch aufnehmen* ist erst ein Vorschau-Schalter — die Aufnahme selbst kommt
in einer späteren Version; häng vorerst einen Screenshot an.

### Ballast

Zuerst messen, dann urteilen. Ordner über 30 MB und Dateien über 10 MB werden mit ihrer echten
Grösse gemeldet und damit, wie viel du freimachen könntest; `.git`, `node_modules`, `venv`,
`.venv` und `target` sind ausgenommen — das sind normale Entwicklungsdateien, kein Ballast. Bei
Node-Projekten gleicht die App auch die eingetragenen `dependencies` mit den tatsächlichen
Importen ab und meldet die, die nirgends importiert werden. Dann ergänzt ein Durchgang des
Modells bis zu 3 Dinge, die man so nicht sieht: toter Code, eingecheckte erzeugte Dateien,
doppelte Dateien, alte Konfigurationen. Das Modell darf keine Grössen erfinden — jede Zahl in
Bytes, die du siehst, wurde gemessen.

## Offline-Modus

Codescry arbeitet von Haus aus lokal. Genau zwei Dinge verlassen den Rechner, beide
eingeschaltet, bis du sie abstellst:

1. **Versionsabfragen bei den Registrys** für „Veraltete Technik“ (npm · PyPI · NuGet) — nur
   Paketnamen, kein Code, nichts über dich.
2. **Eine Update-Prüfung pro Start** bei GitHub, ob es eine neuere Version gibt. Codescry lädt
   und installiert nie von sich aus ein Update. Klicke auf **Update installieren**, und es lädt
   den signierten Installer aus seinem Download-Repository auf GitHub, installiert ihn und
   startet neu — ein laufender Scan wird vorher pausiert, und nach dem Neustart fragt Codescry,
   ob er weiterlaufen soll. **Von Hand herunterladen** öffnet stattdessen die Download-Seite im
   Browser.

**Einstellungen → Daten und Datenschutz → „Ganz offline gehen“** stoppt beides. „Veraltete
Technik“ listet dann deine installierten Versionen ohne Vergleich; alles andere — die vier
anderen Bereiche, die Zustandswerte, der Portfolio-Bericht, der Ideen-Generator — funktioniert
genau gleich, weil nichts davon je das Netz gebraucht hat. **Registry-Abfragen wieder erlauben**
schaltet es zurück.

Das geschieht auch von selbst: Sind die Registrys nicht erreichbar, gilt dieser Durchlauf als
offline, statt zu scheitern, mit der Meldung `Abfrage der Registry fehlgeschlagen`.

## Exportieren

Drei Exporte, alle schreiben normale Dateien dorthin, wohin du im Speicherdialog zeigst.

| Wo | Was | Dateien |
|---|---|---|
| **Bericht → Exportieren** | Ein Projekt: Kopf, Zustand, alle Bereiche, alle Befunde | `codescry-<project>.md` oder `.json` |
| **Portfolio → Aufgabenliste exportieren** | Aufgabenliste über alle Projekte, sortiert | `codescry-priorities.md` oder `.json` |
| **Einstellungen → Daten und Datenschutz → Alle Daten exportieren** | Alles (siehe unten) | `codescry-export.json` |

Markdown ist zum Lesen und Einfügen in eine Aufgabenverwaltung, JSON für andere Werkzeuge.

`codescry-export.json` enthält einen Zeitstempel `exported_at`, deine `settings` und den
eingerichteten `root`, `reports` (jedes Projekt mit Befunden, Zustandswert und Scan-Verlauf),
dein `profile` und deine `favorite_ideas`. Es ist die durchsuchbare, vergleichbare Aufzeichnung —
lesbar auch ohne Codescry.

Zwei Grenzen:

- **Es gibt keinen Import.** Exporte sind zum Lesen, Archivieren und Weiterverarbeiten. Um
  Ergebnisse wieder *in* Codescry zu bringen, stelle den Ordner wieder her
  ([unten](#back-up-and-restore)).
- **Screenshots sind nicht eingebettet** — der Export verweist auf sie; die Bilder liegen in
  `screenshots/` im Ergebnisordner.

## Ideen-Generator

Das zweite Modul. Es liest ein Profil, das du schreibst, und schlägt persönliche Projekte vor —
auf deinem Gerät, mit demselben Modell und derselben Privatsphäre.

### 1. Über mich

Sechs Schritte, laufend gespeichert, jederzeit weiterzuführen:

| Schritt | Wozu er dient |
|---|---|
| **Können** | Sprachen und Frameworks, je mit Stufe — Anfänger / sicher / Profi |
| **Interessen** | Freier Text; gibt den Ideen ihre Richtung |
| **Werkzeuge** | Geräte und Werkzeuge, die du wirklich hast — so bauen die Ideen darauf auf |
| **Ziele** | Aus einer Liste wählen, dazu Genaueres in deinen Worten |
| **Zeit** | Stunden pro Woche, die du realistisch hast; die Ideen halten sich daran |
| **Themen** | Die Gebiete, zu denen du Ideen willst — sie werden zu den Kategorien |

Mindestens nötig: **dein Können und ein Thema**.

### 2. Erzeugen

**Ideen erzeugen** liefert **9 Ideen**, verteilt auf deine Themen, auf deinem Rechner. Jede
Karte hat Titel, Beschreibung, Kategorie (eines deiner Themen), **Aufwand** und **Nutzen** und
sagt, welche deiner Werkzeuge und Fähigkeiten sie nutzt:

| Aufwand | Bedeutet |
|---|---|
| **S** | Ein Wochenende |
| **M** | Ein paar Wochen Freizeit |
| **L** | Ein längeres Vorhaben |

Der Nutzen ist **tief / mittel / hoch**. Filtere nach Thema, sortiere nach Aufwand oder Nutzen
und markiere mit einem Stern, was du behalten willst.

Das sind persönliche Projekte für dich selbst — der Generator hat die ausdrückliche Anweisung,
nie Märkte, Geldverdienen, Start-ups oder Kundschaft vorzuschlagen.

### 3. Behalten, verfeinern, neu erzeugen

- **★** auf einer Karte legt sie zu den Favoriten. **Erzeugte Ideen sind vergänglich — nur
  Favoriten bleiben.**
- **↻** auf einer Karte ersetzt nur diese durch eine neue Idee derselben Kategorie, die sich von
  allen angezeigten unterscheidet.
- **↻ Neu erzeugen** baut alles neu: **Favoriten behalten** lässt die gemerkten stehen, **Alles
  neu** löscht auch sie.
- **Profil verfeinern** führt zurück zu „Über mich“. Besseres Profil, bessere Ideen — das Modell
  weiss nur, was du ihm gesagt hast.

Scheitert das Erzeugen, bleiben deine bisherigen Ideen unverändert.

## Wo deine Daten liegen

Jedes Projekt, jeder Scan, Befund, jede Notiz und jeder Screenshot liegt in einem Ordner auf
deinem Rechner. Es gibt kein Konto und keine Kopie auf einem Server, **dieser Ordner ist also
deine einzige Kopie** — sichere ihn wie jeden anderen Dokumentordner.

Der Ergebnisspeicher ist der Datenordner der App mit der Kennung `org.helveticlabs.codescry`:

| System | Pfad |
|---|---|
| Windows | `%APPDATA%\org.helveticlabs.codescry` — also `C:\Users\<du>\AppData\Roaming\org.helveticlabs.codescry` |
| macOS | `~/Library/Application Support/org.helveticlabs.codescry` |
| Linux | `$XDG_DATA_HOME/org.helveticlabs.codescry`, sonst `~/.local/share/org.helveticlabs.codescry` |

Die App zeigt den genauen Pfad für deinen Rechner unter **Einstellungen → Daten und
Datenschutz** bei „Ergebnisse gespeichert unter“. Kopiere ihn von dort, statt die Tabelle
abzutippen.

Was darin liegt:

| Eintrag | Was es ist |
|---|---|
| `codescry.db` | SQLite-Datenbank — Hauptordner, Projekte, Scans, Befunde, Erledigt/Zurückgestellt, Verlauf, Einstellungen, Profil „Über mich“, gemerkte Ideen |
| `codescry.db-wal`, `codescry.db-shm` | Begleitdateien der Datenbank. Da, solange die App läuft (manchmal auch danach). Sie gehören dazu — kopiere `codescry.db` nie ohne sie |
| `screenshots/` | Die Screenshots, die du angehängt hast, hineinkopiert, damit die Ergebnisse vollständig sind |
| `logs/` | Lokales Absturzprotokoll — `codescry.log` und bis zu drei ältere Dateien. Eine JSON-Zeile pro unerwartetem Fehler der Oberfläche (Meldung, Stack, Seite, App-Version), damit du sie lesen kannst; nichts wird verschickt |

Sonst liegt nirgends auf dem System etwas von deinen Ergebnissen. Beim Deinstallieren
verschwindet das Programm, der Ordner bleibt; löschst du ihn, bleibt keine Spur deiner Daten —
siehe [Alles löschen](#delete-everything) weiter unten und [PRIVACY.md](../PRIVACY.md) für alle
Einzelheiten (auch zum Zwischenspeicher der Webansicht unter derselben Kennung und zu den
Modelldateien, die Ollama gehören, nicht Codescry; auf Englisch).

**Einstellungen → Daten und Datenschutz → Ergebnisse und Verlauf löschen** entfernt
Scan-Ergebnisse, Befunde und Verlauf, Projekte und Einstellungen bleiben.

## Sichern und wiederherstellen

### Sichern

1. **Beende Codescry.** Wer die Datenbank während eines Scans kopiert, erwischt vielleicht einen
   halb geschriebenen Stand. Beim Beenden wird sie sauber abgeschlossen.
2. **Kopiere den ganzen Ordner** an deinen Sicherungsort — externe Platte, anderes Verzeichnis,
   synchronisierter Ordner. Kopiere den Ordner selbst, nicht einzelne Dateien: Die Dateien
   `-wal`/`-shm` und `screenshots/` gehören zum selben Stand.

```bash
# macOS
cp -R ~/Library/Application\ Support/org.helveticlabs.codescry ~/Backups/codescry-2026-09-03

# Linux
cp -R ~/.local/share/org.helveticlabs.codescry ~/Backups/codescry-2026-09-03
```

```powershell
# Windows (PowerShell)
Copy-Item -Recurse "$env:APPDATA\org.helveticlabs.codescry" "$HOME\Backups\codescry-2026-09-03"
```

Gib den Kopien ein Datum; der Speicher führt selbst keine alten Stände.

### Wiederherstellen

1. Beende Codescry.
2. Schieb den jetzigen Ordner zur Seite (umbenennen, nicht löschen — das ist dein Rückweg).
3. Kopiere den gesicherten Ordner an genau den Pfad aus der Tabelle oben.
4. Starte neu. Die App öffnet die Datenbank, die dort liegt; einen Import braucht es nicht.

### Auf einem anderen Rechner oder Benutzerkonto

Das geht, mit einer Einschränkung: Die Datenbank speichert **vollständige Pfade**. Ein Projekt
merkt sich `C:\Users\alice\code\my-app`, und jeder Screenshot zeigt auf den alten Pfad in
`screenshots/`. Stellst du auf einem Rechner wieder her, wo diese Pfade nicht stimmen:

- erscheinen die Projekte trotzdem, mit Werten, Befunden und Verlauf,
- ihre Ordner gelten aber als fehlend, bis du den Hauptordner am neuen Ort wählst, und
- die Vorschaubilder der Screenshots laden nicht.

Auch „Ergebnisse gespeichert unter“ behält den Pfad vom alten Rechner — das ist ein gemerkter
Wert, keine Live-Abfrage, und die App füllt ihn nur, wenn er leer ist. Rein kosmetisch; benutzt
wird immer die Datenbank im Datenordner der App.

Also: gleicher Rechner, gleiche Pfade → eine Ordnerkopie stellt alles getreu wieder her.
Anderer Rechner → den Hauptordner neu wählen.

Praktisch: die Ordnerkopie als echte Sicherung, daneben `codescry-export.json` als lesbare,
mitnehmbare Aufzeichnung.

## Alles löschen

Drei Stufen, die kleinste zuerst. [PRIVACY.md](../PRIVACY.md) hat die ausführliche Fassung mit
allem, was jeweils übrig bleibt (auf Englisch).

### 1. Ergebnisse und Verlauf löschen

**Einstellungen → Daten und Datenschutz → „Ergebnisse und Verlauf löschen“** entfernt Befunde,
Scans, Bereichsergebnisse, Versionsprüfungen, Einträge zu Screenshots und Zustandswerte.
Projekte, Hauptordner, Einstellungen, das Profil „Über mich“ und gemerkte Ideen bleiben; der
nächste Durchlauf beginnt also leer, ohne neue Einrichtung. Die **Bilddateien** der Screenshots
bleiben in `screenshots/` auf der Festplatte — die Einträge darauf sind weg, die Dateien nicht.

### 2. Alle lokalen Daten löschen und zurücksetzen

**Einstellungen → Daten und Datenschutz → „Alle lokalen Daten löschen und zurücksetzen“** leert
jede Tabelle *und* löscht die Ordner `screenshots/` und `logs/`, räumt dann die Datenbank auf,
damit in freigewordenen Bereichen nichts Lesbares bleibt. Die App beginnt wieder bei der
Einrichtung mit Standardeinstellungen.

Während ein Scan läuft, geht das nicht — brich ihn zuerst ab. Es gibt kein Rückgängig und keine
Kopie auf einem Server; exportiere vorher, wenn du etwas behalten willst. Deine Projektordner
und Dateien werden dabei nie angefasst; Codescry liest sie nur.

Was bleibt: eine leere `codescry.db` im Datenordner, alles, was du selbst exportiert hast, und
die Modelle von Ollama (`~/.ollama`, unter Windows `%USERPROFILE%\.ollama`) — die entfernst du
über Ollama, nicht über Codescry.

### 3. Codescry ganz entfernen

1. Beende Codescry.
2. Deinstalliere die App — Windows: Einstellungen → Apps → Installierte Apps → Codescry.
   macOS: `Codescry.app` in den Papierkorb ziehen. Linux: `sudo apt remove codescry` oder die
   `.AppImage` löschen.
3. Lösche den Datenordner (und den Zwischenspeicher der Webansicht, falls einer übrig ist):

```bash
# macOS
rm -rf ~/Library/Application\ Support/org.helveticlabs.codescry
rm -rf ~/Library/WebKit/org.helveticlabs.codescry
rm -rf ~/Library/Caches/org.helveticlabs.codescry
rm -rf ~/Library/Saved\ Application\ State/org.helveticlabs.codescry.savedState

# Linux
rm -rf ~/.local/share/org.helveticlabs.codescry ~/.cache/org.helveticlabs.codescry
```

```powershell
# Windows (PowerShell)
Remove-Item -Recurse -Force "$env:APPDATA\org.helveticlabs.codescry"
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\org.helveticlabs.codescry"
```

4. Wenn du willst: `ollama rm <model>` und Ollama deinstallieren — Gigabytes an Modelldateien,
   die sonst nichts hier anfasst.

Eine Suche nach `org.helveticlabs.codescry` in deinem Benutzerordner sollte danach nur noch
Exporte finden, die du selbst gespeichert hast.

## Wenn etwas nicht geht

**„Die lokale Modell-Engine (Ollama) läuft nicht.“** Starte Ollama und versuche es nochmals.
Codescry sucht es nur unter `127.0.0.1:11434` — eine Engine auf einem anderen Rechner spricht es
nicht an.

**„Starten“ ist gesperrt.** Die Modellsperre: kein bereites Modell, kein Scan. **Einstellungen →
Lokales Modell** → eines herunterladen oder wählen, dann mit **Testen** prüfen.

**„Projektordner nicht gefunden.“** Der Ordner wurde verschoben oder das Laufwerk ist nicht
verbunden. **Ordner neu verknüpfen** in der Übersicht.

**„Hier wurden keine Projekte gefunden.“** Codescry behandelt jeden *Unterordner der ersten
Ebene* als Projekt. Entweder hast du ein einzelnes Projekt statt des Ordners darüber gewählt,
oder deine Ordner liegen eine Ebene tiefer — stelle die **Scan-Tiefe** auf 2 Ebenen.

**Ein Bereich sagt „Analyse unvollständig“.** Der Aufruf des Modells ist bei diesem Projekt
gescheitert oder hat zu lange gedauert. **Bereich nochmals prüfen** — die Ergebnisse der anderen
Bereiche sind schon gespeichert.

**Der UI-Bereich hat keine Befunde.** Er braucht einen Screenshot und ein Modell mit
Bildverständnis (`gemma3:4b`, `gemma3:12b`). Mit `qwen3:4b` oder `llama3.2:3b` läuft er nicht.

**Die Scans sind langsam.** Das ist zu erwarten — ein lokales Modell prüft jedes Projekt in jedem
Bereich. Wähle beim Starten weniger (ein Bereich oder ein Projekt), schalte Bereiche ab, die dich
nicht interessieren, oder nimm ein kleineres Modell.

---

Codescry ist gratis für private Nutzung, Lernen, Forschung, Hobbyprojekte und nicht
kommerzielle Organisationen (PolyForm Noncommercial License 1.0.0). Für den Einsatz in einer
Firma braucht es eine Geschäftslizenz: support@codescry.app. Quellcode, Meldungen und Versionen:
[github.com/makr07-sec/codescry](https://github.com/makr07-sec/codescry).
