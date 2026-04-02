# Familien Board

Ein elegantes, mandantenfähiges Familien-Dashboard für Home Assistant oder zur eigenständigen Nutzung. Es zeigt einen gemeinsamen Apple iCloud-Kalender (Abonnement-URL) und iCloud-Aufgaben/Erinnerungen in einer übersichtlichen, modernen Benutzeroberfläche an.

![Vorschau](./screenshot.png) <!-- Ersetze dies später durch einen echten Screenshot -->

## Features

- **iCloud Kalender-Integration**: Synchronisiert automatisch Ereignisse aus deinem geteilten Familienkalender (über eine öffentliche `.ics` URL).
- **iCloud Aufgaben-Integration**: Zeigt deine geteilten Aufgaben/Erinnerungen an.
- **7-Tage Übersicht**: Sieh dir alle Termine der nächsten sieben Tage auf einen Blick an.
- **Aufgabenliste**: Übersichtliche Darstellung deiner Todos inkl. Fälligkeitsdatum und Priorität.
- **Elegantes Design**: Kashmir & Walnussbaum Optik für eine moderne und warme Atmosphäre ("Wohnzimmer-tauglich").
- **Dark Mode / Light Mode Support**: Optimiert für dunkle und helle Umgebungen.
- **Lokale Einstellungen**: Kein Backend nötig. Konfigurationen werden direkt in deinem Browser (oder der Home Assistant Companion App) gespeichert.
- **Demo-Modus**: Eine integrierte Vorschau für das Board, solange noch keine iCloud-URLs konfiguriert sind.

## Setup & Konfiguration

### 1. iCloud Kalender Freigeben (Abonnement URL erhalten)

1. Öffne die **Kalender-App** auf deinem iPhone, iPad oder Mac.
2. Wähle den Familienkalender, den du freigeben möchtest.
3. Klicke auf das "Info"-Symbol (i) neben dem Kalender.
4. Aktiviere "Öffentlicher Kalender" (Public Calendar).
5. Klicke auf "Link teilen" und kopiere die URL. Die URL sieht etwa so aus: `webcal://p123-caldav.icloud.com/published/...`
6. Ersetze in der URL `webcal://` durch `https://`. Dies ist deine **Kalender URL**.

### 2. iCloud Erinnerungen / Aufgaben Freigeben

Da Apple für Erinnerungen keine direkte `.ics` Freigabe (wie für Kalender) anbietet, musst du für die Aufgaben-Spalte einen kleinen Workaround nutzen:

Du kannst iCloud-Erinnerungen für die Web-Vorschau (iCloud.com) aktivieren oder Third-Party-Apps (wie IFTTT) nutzen, um Erinnerungen als Kalender `.ics` Feed zu exportieren. Die meisten professionellen Nutzer verwenden eine direkte CalDAV (.ics) Brücke für die Listen.

Wenn du eine URL für deine Erinnerungs-Liste als `.ics` zur Verfügung hast, füge sie einfach im Dashboard ein.

### 3. Board konfigurieren

1. Öffne dein Familien-Board im Browser.
2. Klicke auf das **Einstellungen-Symbol (Zahnrad)** oben rechts.
3. Füge deine erstellten `https://...` Links für Kalender und Aufgaben ein.
4. (Optional) Belasse den CORS-Proxy bei `allorigins.win`. Dieser Proxy ist notwendig, damit die iCloud `.ics`-Dateien aus dem Browser heraus ohne Sicherheitsfehler abgerufen werden können.
5. Speichere die Einstellungen, und die Daten werden geladen.

## Hosting über GitHub Pages

Dieses Projekt ist so konzipiert, dass es direkt aus diesem GitHub-Repository per **GitHub Pages** gehostet werden kann.

1. Gehe in den Tab **Settings** dieses Repositories.
2. Klicke im Menü links auf **Pages**.
3. Stelle unter **Build and deployment** die Source auf `GitHub Actions`.
4. Die bereits enthaltene `.github/workflows/deploy.yml` wird automatisch die App bei jedem Commit in den `main` Branch bauen und hochladen.
5. Die URL deines Live-Dashboards wird nach erfolgreicher automatischer Bereitstellung hier angezeigt.

## Integration in Home Assistant

Du kannst das Familien-Board in Home Assistant über eine `Webpage`-Card oder ein `iframe` integrieren:

1. Gehe zu einem beliebigen Dashboard in Home Assistant und klicke auf "Dashboard bearbeiten".
2. Klicke auf "Karte hinzufügen" (+) und wähle **Webpage**.
3. Gib unter `URL` die Adresse deines gehosteten GitHub Pages Dashboards ein.
4. (Optional) Stelle die Höhe der Karte so ein, dass Kalender und Aufgaben problemlos gescrollt werden können.

## Entwicklung

Um das Dashboard lokal weiterzuentwickeln:

1. Repository klonen oder herunterladen.
2. Im Hauptverzeichnis einen simplen HTTP-Server starten, z.B. mit Python:
   ```bash
   python3 -m http.server 8080
   ```
3. Browser unter `http://localhost:8080` öffnen.

*Technologien:*
- Plain HTML, CSS, JavaScript (Vanilla.js)
- [ical.js](https://github.com/mozilla-comm/ical.js/) - Für das parsen von `.ics` Kalender-Dateien.
