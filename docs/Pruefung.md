# Prüfstand der PMO Suite 1.0.1

Am 21. Dezember 2026 wurde die aus dem Quellcode erzeugte HTML-Datei mit eigenen Browserprofilen und erfundenen Daten geprüft. Die Befunde beziehen sich auf die dokumentierten Abläufe und den Zustand der Testumgebung. Die Prüfläufe speichern im optionalen Nachweisordner die SHA-256-Prüfsumme der getesteten Datei.

Der ergänzte GitHub-Link führt zum privaten Projekt. Die Layoutprüfungen kontrollieren Symbol, Ziel, Beschriftung und Erreichbarkeit. In neun zusätzlichen Browserproben bei 320, 390 und 1.440 Pixeln öffnete sich je ein neuer Tab ohne Zugriff auf das Ursprungsfenster. Dabei wurde die Zielanfrage abgefangen. Der GitHub-Zugang wurde getrennt geprüft.

## Was wurde geprüft?

| Prüflauf | Ergebnis |
| --- | --- |
| `npm test` | 16 Fach- und Diensttests bestanden, Erzeugnisse und ESLint geprüft |
| `npm run qa -- --full --only=chromium` | 25 von 25 Programmen in Google Chrome 159.0.8154.113 |
| `npm run qa -- --full --only=webkit,firefox` | Je 23 von 23 Programmen in WebKit 27.2 und Firefox 162.0.1 |
| `npm run qa:restart` | Sechs vollständige Browserneustarts mit vorher gespeichertem Zustand, jeweils per Datei und lokaler Webadresse |
| WebMCP mit ausdrücklich aktivierter Browserfunktion | 11 Abfragen und 6 Schreibvorschläge in Chrome. Zusätzlich zur Webadresse wurde der direkte Dateistart geprüft. |
| Tastatur in Zeitplan und Ressourcen | 1.572 Fokuspositionen und 96 Öffnungen mit Rückkehr, vorwärts und rückwärts bei 320 und 390 Pixeln |
| Automatisierte Barrierefreiheitsprüfung | 104 Ansichten und Dialogzustände mit axe-core in Chrome bei 1.440 und 390 Pixeln, ohne Befund in den ausgewählten Regeln |
| Externe Ausgabeprüfung | 27 XLSX-Dateien mit 57 Tabellenblättern, 24 HTML-Berichte und acht PDF-Druckausgaben mit 14 Seiten geöffnet und geprüft |

Die 71 Browserprogramme nutzen unter anderem 320, 390, 820, 1.024 und 1.440 Pixel Breite, beide Farbschemata und eine Variante mit 130 Prozent Grundschriftgröße. Die 104 axe-Prüfungen betrachten Regeln aus WCAG 2.0 und 2.1 der Stufen A und AA. Die automatisierten Prüfungen sind keine Zertifizierung. Die kleineren Ansichten verwenden simulierte Abmessungen und in Chrome und WebKit simulierte Touch-Eingabe.

## Fachliche Gegenproben

- **Antrag und Projekt**. Abbruch, Überarbeitung, Freigabe mit Projekterstellung, Bewertung, eigener Budgetvergleich, eigene Felder, Vorlagen und Archiv. Die Wahl der zu simulierenden Anträge lässt die zuvor heruntergeladene Sicherung inhaltlich unverändert.
- **Planung und Team**. Kanban, Terminverschiebung mit Tastatur und Zeiger, blockierte Folgeschritte, Basisplan, Neuberechnung, Personenauswahl und Terminbelegung einschließlich geänderter Entwurfszeiträume.
- **Zusammenarbeit**. Kommentare, Erwähnungen, Aufgaben aus Mindmap und Text, verknüpfte Dokumente sowie Versionen und Downloads. Zwei lokale Fenster wurden in beiden Richtungen geprüft, einschließlich eigenständiger Änderungen, desselben Datensatzes und des unmittelbar anschließenden Exports.
- **Steuerung**. Zeitwerte, Verrechnung, Risiken, Vertriebswerte und Budget. Mit einem unabhängigen Tabellenleser wurden für alle zwölf Beispielprojekte die Ist-Kosten, Einnahmen, Restbudgets und Margen aus den Finanzposten und Zeitbuchungen erneut berechnet. Für die verwendeten Beispieldaten ergaben sich zusammen 2.182.000 € Budget und 1.346.397,50 € Ist-Kosten.
- **Berichte**. Die Programme laden CSV, XLSX, JSON, Kalendereinträge und HTML-Dateien tatsächlich herunter und lesen die Ergebnisse wieder ein. Die acht PDF-Dateien stammen aus dem Drucklayout in Chrome. Für die externe Gegenprobe wurden die Wortpositionen gegen die Seitenränder und die Tabelleninhalte gegen den extrahierten PDF-Text geprüft.
- **Abbruch**. In Chrome beendete `Page.crash` den Tabrenderer. Der gespeicherte Projekttitel, ein bereits in IndexedDB bestätigter Entwurf mit Checkliste und eine laufende Stoppuhr waren danach wieder verfügbar. In WebKit und Firefox wurden die Tabs geschlossen und neu geöffnet. Ein gesonderter Test beendet alle drei Browser regulär, startet sie mit demselben Testprofil neu und vergleicht den JSON-Bestand samt zuvor geändertem Projekt und der lokal gemerkten Ansicht.
- **Dienst**. Ein eigener temporärer SQLite-Bestand wurde mit individuellen Zugängen, Rollenprüfung, konkurrierenden Änderungen, Versionssicherung, Neustart, Zugriffsende und OData-Abrufen geprüft.
- **WebMCP**. Der Chrome-Test ruft die native API mit `--enable-features=WebMCP` auf. Standardmäßig ist nichts registriert. Geprüft wurden echte Werkzeugaufrufe, Ablehnung, Zustimmung, veraltete Eintragsversion, eine zwischenzeitliche Änderung aus einem zweiten Fenster, Eingabefehler, Stopp, Bereichswechsel und Neuladen. Nach dem vollständigen Neustart lagen null statt elf zuvor freigegebener Leseaktionen vor. Die separate lokale Vorschau funktionierte auch im eingebetteten Orca-Browser.

## Abgegrenzte Ergebnisse

Die App wurde lokal mit Datei- und HTTP-Start geprüft. Die Browserprogramme verwenden keine echten Postfächer oder Kundenbestände. Die Microsoft-Tests verwenden die mitgelieferte MSAL-Bibliothek und die Rücksprungseite, fangen die externen Antworten aber mit Testdaten ab. Die Outlook-Prüfung verwendet eine nachgebildete Office.js-Schnittstelle. Auch der Teams-Entwurf wurde lokal abgefangen.

Ein echter Mandant, die Installation des Add-Ins in Outlook, die Auslieferung von Nachrichten, ein Power-BI-Gateway, die Arbeit eines externen KI-Anbieters und der Betrieb über ein Produktionsnetz sind nicht abgenommen. Die lokale WebMCP-Vorschau ist in Browsern ohne native Schnittstelle nutzbar. Es gab keinen Test mit einem physischen Mobilgerät, einem Screenreader, einem Stromausfall oder einer beschädigten Festplatte.

## Prüfungen wiederholen

Im entpackten Projekt mit Node.js 24, npm und einem installierten Google Chrome laufen die Prüfungen wie folgt.

```sh
npm ci --ignore-scripts
npx playwright install webkit firefox
npm run format:check
npm test
QA_DIR="$PWD/artifacts/chrome" npm run qa -- --full --only=chromium
QA_DIR="$PWD/artifacts/andere" npm run qa -- --full --only=webkit,firefox
QA_DIR="$PWD/artifacts/neustart" npm run qa:restart
```

Mit `CHROME` kann ein eigener Chrome-Pfad übergeben werden. Der vollständige Chrome-Lauf erwartet eine Version mit nativer WebMCP-Testschnittstelle. Fehlende Unterstützung liefert für diesen Teil ein negatives Ergebnis. Andere Browser verwenden die separate Vorschau. Die zusätzliche externe Gegenprobe mit openpyxl und PyMuPDF ist im örtlichen Nachweispaket dokumentiert.
