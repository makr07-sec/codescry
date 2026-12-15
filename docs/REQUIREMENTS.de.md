# Systemanforderungen — Codescry

Codescry führt die Analyse selbst aus, auf deinem Rechner, mit einem Modell, das du selbst
betreibst. Die Anforderungen drehen sich darum weniger um die App — ein kleines Programm aus
Rust und Webansicht — und fast ganz um **die Modell-Engine dahinter**. Diese Seite sagt ehrlich,
was läuft, auf welcher Hardware, unter welchem System und was die App verweigert, bis das Modell
bereit ist.

- [Auf einen Blick](#at-a-glance)
- [Unterstützte Modelle](#supported-models)
- [Arbeitsspeicher](#ram)
- [Speicherplatz](#disk)
- [GPU, NPU und CPU](#gpu-npu-and-cpu-fallback)
- [Je nach Betriebssystem](#per-os-notes)
- [Die Modellsperre](#the-model-gate)
- [Netzwerk](#network)
- [Aus dem Quellcode bauen](#building-from-source)

---

## Auf einen Blick

|              | Mindestens                                     | Empfohlen                                      |
| ------------ | ---------------------------------------------- | ---------------------------------------------- |
| **CPU**      | 64-Bit x86-64 oder ARM64, 4 Kerne              | 8 oder mehr Kerne, oder eine unterstützte GPU  |
| **RAM**      | **8 GB** (~6 GB frei für das Standardmodell)   | **16 GB**                                      |
| **Platz**    | **~4 GB frei** — Standardmodell + Ergebnisse   | 10 GB und mehr, dann passen zwei Modelle       |
| **GPU/NPU**  | keine — die CPU geht immer                     | Apple Silicon (Metal), NVIDIA (CUDA), AMD (ROCm) |
| **System**   | Windows 10/11 64-Bit · macOS 12+ · Linux mit `webkit2gtk-4.1` | jeweils die aktuelle Version    |
| **Engine**   | [Ollama](https://ollama.com), läuft auf `127.0.0.1:11434` | gleich, im Hintergrund laufend       |

Die App selbst ist winzig (einige Dutzend MB). Jede Zahl oben betrifft eigentlich das Modell.

## Unterstützte Modelle

Codescry spricht mit einem lokalen Ollama-Server und lädt Modelle *über* ihn. Unterstützt ist
also „jedes Ollama-Modell, das gültiges JSON für unsere Schemas liefert“. Vier sind in der App
ausgewählt — bei der Einrichtung und unter **Einstellungen → Lokales Modell** — und du kannst die
App auf jedes andere Modell richten, das du schon heruntergeladen hast.

| Ollama-Name   | Download | RAM   | Bilder | Hinweise                                                  |
| ------------- | -------- | ----- | ------ | --------------------------------------------------------- |
| `gemma3:4b`   | ~3,3 GB  | 6 GB  | ja     | **Standard** — ausgewogen, versteht Screenshots (UI)      |
| `qwen3:4b`    | ~2,6 GB  | 6 GB  | nein   | Versteht Code gut, kein UI-Bereich                        |
| `gemma3:12b`  | ~8,1 GB  | 12 GB | ja     | Langsamer, bessere Befunde — braucht einen stärkeren Rechner |
| `llama3.2:3b` | ~2,0 GB  | 4 GB  | nein   | Am kleinsten und schnellsten, einfachere Befunde, keine Bilder |

**Bildverständnis braucht genau ein Bereich.** „UI-Beurteilung“ schickt dem Modell einen
Screenshot, den du angehängt hast; ein reines Textmodell kann ihn nicht lesen. Die anderen vier
Bereiche gehen mit jedem der vier Modelle.

**Andere Modelle.** Einstellungen → Lokales Modell zeigt neben den vier auch jedes Modell, das in
deinem Ollama installiert ist; nach `ollama pull <irgendwas>` lässt es sich also wählen. Diesen
Weg testen wir nicht: Codescry gibt der Ausgabe ein JSON-Schema vor und versucht es bei
ungültiger Antwort einmal nochmals. Ein Modell, das das Schema ignoriert, ergibt darum
fehlgeschlagene Bereiche statt falscher Ergebnisse. **Testen** neben dem aktiven Modell macht
eine kurze Probe und sagt dir, was davon zutrifft.

**Was ein eigenes Modell können muss:**

- Über eine mit Ollama kompatible Schnittstelle `/api/chat` laufen, die `format` beachtet (an ein
  JSON-Schema gebundene Ausgabe) — Codescry liest nie freien Text aus.
- Ein Kontextfenster von mindestens 8K; die App verlangt `num_ctx: 8192` pro Anfrage.
- Bilder verstehen nur, wenn du den UI-Bereich willst.

## Arbeitsspeicher

Das Modell liegt während eines Scans im Arbeitsspeicher. Die Spalte **RAM** oben ist, was die
Engine zusätzlich zu System und offenen Programmen braucht — praktisch also etwa *RAM des Modells
+ 2 GB*:

| Dein Rechner | Was passt                                                  |
| ------------ | ---------------------------------------------------------- |
| 8 GB         | `llama3.2:3b`, oder `gemma3:4b`, wenn sonst wenig offen ist |
| 16 GB        | `gemma3:4b` (Standard) problemlos, `gemma3:12b` mit Geduld |
| 32 GB+       | `gemma3:12b` für jeden Tag                                 |

Geht der Engine mitten im Scan der Speicher aus, scheitert der betroffene Bereich und der Scan
läuft weiter — du kannst ihn nochmals prüfen, nichts geht verloren. Scheitert ein Projekt immer
wieder, ist meist das Modell zu gross für den Rechner, nicht das Projekt kaputt.

## Speicherplatz

Zwei Dinge brauchen Platz, an zwei verschiedenen Orten:

| Was                   | Wo                                                                   | Grösse                               |
| --------------------- | -------------------------------------------------------------------- | ------------------------------------ |
| **Modelldateien**     | Im Speicher von Ollama, *nicht* von Codescry — siehe [Je nach Betriebssystem](#per-os-notes) | 2,0–8,1 GB pro Modell, siehe Tabelle |
| **Daten von Codescry** | Der Datenordner der App `org.helveticlabs.codescry`                  | ein paar MB, dazu die Screenshots    |
| **Die App**           | Programmordner                                                       | einige Dutzend MB                    |

Der eigene Speicher von Codescry ist die SQLite-Datenbank (`codescry.db` mit Begleitdateien) und
der Ordner `screenshots/` — siehe [Wo deine Daten liegen](USER_GUIDE.md#where-your-data-lives).
Er wächst mit dem Scan-Verlauf und den angehängten Bildern, nicht mit der Grösse deiner Projekte:
**Deine Projektordner werden gelesen, nie kopiert und nie verändert.**

Beim Deinstallieren bleiben beide Speicher stehen. Ein Modell löschst du unter
**Einstellungen → Lokales Modell → Löschen**; der Platz ist sofort frei.

## GPU, NPU und CPU

**Codescry wählt nie selbst, womit gerechnet wird.** Es schickt eine Anfrage an die lokale
Engine, und die entscheidet. Die Beschleunigung ist also ganz Sache von Ollama:

| Hardware                                | Was passiert                                                                     |
| --------------------------------------- | -------------------------------------------------------------------------------- |
| Apple Silicon (M-Reihe)                 | Metal, von selbst. Am besten pro Watt                                             |
| NVIDIA-GPU mit aktuellen Treibern       | CUDA, von selbst, wenn das Modell in den Grafikspeicher passt                     |
| AMD-GPU (mit ROCm, Linux/Windows)       | ROCm, von selbst                                                                  |
| NPUs (Copilot+, Apple Neural Engine)    | **Werden nicht genutzt** — die Engine kann das nicht, es rechnet die CPU          |
| Alles andere, auch Intel-Macs           | **CPU.** Voll unterstützt, nur langsamer                                          |

**Eine GPU ist nicht nötig.** Nur mit CPU zu arbeiten, ist ein vollwertiger Fall: Das ganze
Produkt ist darauf ausgelegt, dass ein lokaler Lauf Zeit braucht. Ein Scan des ganzen Portfolios
nur auf der CPU ist etwas für eine Kaffeepause, und die Seite „Live-Scan“ ist genau dafür gemacht
— Stand pro Projekt, grobe Restzeit, Pause und Fortsetzen, Projekt überspringen und ein Abbrechen,
das alles Fertige behält. Jede Anfrage an das Modell bricht nach 5 Minuten ab, ein einzelnes
schwieriges Projekt kann den Lauf also nicht endlos blockieren.

Auf einem schwächeren Rechner: `llama3.2:3b` wählen, Bereiche abschalten, die dich nicht
interessieren (**Einstellungen → Analyse-Bereiche**), und beim Starten ein Projekt statt des
ganzen Portfolios nehmen.

## Je nach Betriebssystem

### Windows

- **Paket:** `.exe`-Installer (für den aktuellen Benutzer, ohne Adminrechte) oder `.msi` (für alle
  Benutzer, braucht Adminrechte), 64-Bit, Windows 10/11.
- **WebView2** muss vorhanden sein. Windows 11 und ein aktuelles Windows 10 bringen es mit; fehlt
  es, holt es der Installer.
- **Ollama** läuft als Hintergrunddienst und startet mit der Anmeldung. Die Modelle liegen in
  deinem Benutzerordner unter `.ollama\models` — mit `OLLAMA_MODELS` legst du sie woandershin,
  wenn das Systemlaufwerk knapp ist.
- Prüft der Virenscanner grosse Ordner wie `node_modules` oder `target` laufend mit, wirkt das
  erste Erkennen oft langsam. Der Bereich „Ballast“ geht diese Ordner absichtlich durch.
- Daten von Codescry: `%APPDATA%\org.helveticlabs.codescry`.

### macOS

- **Paket:** `.dmg`, universal — Apple Silicon und Intel.
- **Apple Silicon** nutzt Metal und rechnet am sparsamsten. **Intel-Macs rechnen nur auf der
  CPU**; nimm dort lieber `llama3.2:3b` und rechne mit langen Läufen.
- **Ollama** kommt als App in der Menüleiste; lass sie laufen. Die Modelle liegen in
  `~/.ollama/models`.
- Daten von Codescry: `~/Library/Application Support/org.helveticlabs.codescry`.
- Auf [ollama.com](https://ollama.com) steht, welches macOS es mindestens braucht (zurzeit
  macOS 12) — das ist in der Praxis die Grenze, nicht Codescry.

### Linux

- **Pakete:** `.AppImage` und `.deb`, x86-64.
- **Benötigt** werden die üblichen Bibliotheken von Tauri 2 — `libwebkit2gtk-4.1-0`,
  `libappindicator3`, `librsvg2`. Das `.deb` holt sie unter Debian/Ubuntu selbst; für das AppImage
  installiere sie zuerst.
- **Ollama** läuft meist als systemd-Dienst, und wo die Modelle liegen, hängt davon ab, wer es
  startet: Ein Dienst unter dem Benutzer `ollama` legt sie unter `/usr/share/ollama/.ollama/models`
  ab, ein von dir gestartetes `ollama serve` unter `~/.ollama/models`. Erscheint ein von Hand
  geladenes Modell nicht in Codescry, liegt es fast immer daran — die App sieht nur die Instanz,
  die auf `127.0.0.1:11434` antwortet.
- Beschleunigung mit NVIDIA oder AMD braucht die passenden Treiber; ohne sie rechnet die Engine
  ohne Meldung auf der CPU.
- Daten von Codescry: `$XDG_DATA_HOME/org.helveticlabs.codescry`, sonst
  `~/.local/share/org.helveticlabs.codescry`.

### Alle Systeme — Warnungen beim Installieren

Die Pakete tragen die **Update-Signatur**, mit der Updates in der App geprüft werden. Ob dazu eine
Code-Signatur des Betriebssystems kommt, hängt vom System ab:

- **macOS** — die `.dmg` ist mit einer Apple Developer ID signiert und von Apple notarisiert, sie
  öffnet sich ohne Gatekeeper-Warnung.
- **Windows** — `.exe` und `.msi` sind noch nicht signiert. SmartScreen meldet sie beim ersten
  Start als unbekannte App: Klicke auf **Weitere Informationen → Trotzdem ausführen**. Die
  [Version aus dem Microsoft Store](https://apps.microsoft.com/detail/9NGDQPSC7SDK) ist von
  Microsoft signiert und installiert ohne diese Warnung; ihre Updates installiert der Store.
- **Linux** — die Pakete sind nicht signiert.

Prüfsummen zu jeder Datei stehen als `SHA256SUMS` beim
[Release](https://github.com/makr07-sec/codescry-downloads/releases/latest).

## Die Modellsperre

**Ohne bereites Modell kein Scan.** Das ist Absicht und an zwei Stellen durchgesetzt, damit man
nicht daran vorbeiklicken kann.

Codescry stellt der Engine zwei Fragen — *ist sie erreichbar* (`/api/version`) und *ist das
gewählte Modell installiert* (`/api/tags`) — und macht daraus einen von drei Zuständen:

| Zustand          | Was du siehst                                                               | Was zu tun ist                        |
| ---------------- | --------------------------------------------------------------------------- | ------------------------------------- |
| `ready`          | `Modell bereit`; die Navigation zeigt den Modellnamen · **bereit**          | nichts — scanne los                   |
| `engine_missing` | *„Die lokale Modell-Engine (Ollama) läuft nicht.“* Navigation: **Engine aus** | Ollama installieren oder starten, nochmals versuchen |
| `not_installed`  | `Modell nicht installiert`. Navigation: **nicht installiert**               | **Modell herunterladen** — der Fortschritt läuft live |

Solange die Sperre greift:

- **Starten** in der Navigation, **Ersten Scan starten** in der Übersicht und jede Kachel im
  **Schnellstart** sind gesperrt, mit dem Hinweis, die Einrichtung in den Einstellungen
  abzuschliessen.
- Der Startknopf der Auswahl bleibt gesperrt, egal welchen Umfang und Bereich du wählst.
- **Ideen erzeugen** ist ebenfalls gesperrt (dafür braucht es auch dein Können und ein Thema).
  Dein Profil wird trotzdem gespeichert.
- Alles, was kein Modell braucht, geht weiter: alte Berichte ansehen, erledigen und
  zurückstellen, Verlauf, Exporte, Einstellungen.

**Auch der Kern der App setzt das durch.** Vor jedem Lauf wird der Stand des Modells nochmals
geprüft, und ohne bereites Modell wird nicht gestartet, mit dem Hinweis, die Einrichtung in den
Einstellungen abzuschliessen. Eine veraltete Anzeige kann also keinen Lauf ohne Modell starten.

**Ein Download zählt erst, wenn er geprüft ist.** Er gilt nur, wenn die Engine Erfolg meldet
**und** das Modell danach in `/api/tags` auftaucht — die Engine führt ein Modell erst auf, wenn
alle Teile geschrieben sind und jede Prüfsumme stimmt. Alles andere (abgebrochen, falsche
Prüfsumme, ein „Erfolg“, der nie ankommt) wird als `Download nicht geprüft` gemeldet, und dieses
Modell **lässt sich nicht aktivieren**: Lösche die unvollständige Kopie und lade es nochmals.
Die Prüfsumme wird beim Laden und beim geprüften Ergebnis angezeigt, damit du siehst, was
wirklich geholt wurde.

Der Stand wird beim Start und nach jeder Aktion mit einem Modell neu gelesen. Ollama starten und
zu Codescry zurückwechseln hebt die Sperre also ohne Neustart auf.

## Netzwerk

Das Modell selbst braucht nie das Netz — es liegt auf deiner Festplatte und antwortet auf
`127.0.0.1`. Drei Dinge können nach aussen gehen, jedes lässt sich abschalten:

| Verkehr                  | Wann                                                                        | Abschalten                                  |
| ------------------------ | --------------------------------------------------------------------------- | ------------------------------------------- |
| Modell-Download          | wenn du ein Modell lädst, einmal pro Modell                                 | nicht laden, oder selbst mit `ollama` laden |
| Versionsabfragen         | Bereich **Veraltete Technik** (npm · PyPI · NuGet) — nur Paketnamen, nie Code | **Ganz offline gehen** in den Einstellungen |
| Update-Prüfung           | einmal pro Start, fragt GitHub, ob es eine neuere Version gibt              | derselbe Schalter                           |

Im Offline-Modus meldet „Veraltete Technik“ die installierten Versionen ohne Vergleich, die
anderen vier Bereiche merken nichts davon. Siehe [Offline-Modus](USER_GUIDE.md#offline-mode) und
[PRIVACY.md](../PRIVACY.md) (auf Englisch).

## Aus dem Quellcode bauen

Nur wichtig, wenn du selbst baust, statt zu installieren.

```bash
cd frontend && npm ci
npm run tauri:dev
```

- **Node** 20+ und **Rust** (stabil, über [rustup](https://rustup.rs)).
- **Windows:** in Visual Studio die Arbeitsauslastung „Desktopentwicklung mit C++“ (MSVC).
- **macOS:** die Xcode Command Line Tools.
- **Linux:** `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`.

Alles oben gilt auch dann — ein selbst gebautes Codescry spricht mit derselben lokalen Engine.

---

Etwas fehlt hier? [Wenn etwas nicht geht](USER_GUIDE.md#troubleshooting) in der Anleitung, oder
[eröffne eine Meldung](https://github.com/makr07-sec/codescry/issues).
