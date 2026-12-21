# Die PMO Suite mit einem Assistenten verwenden

WebMCP stellt einem kompatiblen Assistenten Funktionen der gerade geöffneten Webseite bereit. Der Assistent kann zum Beispiel alle kritischen Projekte auflisten und für ein ausgewähltes Projekt eine Aufgabe vorschlagen. Die PMO Suite bringt diese Werkzeuge mit. Den Assistenten und die Freigabe der Browserfunktion brauchst du zusätzlich.

## So beginnst du

1. Öffne den gewünschten Arbeitsbereich. Nimm für den ersten Versuch den Beispielbereich. Auf einer lokalen Installation kannst du `npm run preview` verwenden und [die Vorschau](http://127.0.0.1:4587/) öffnen.
2. Wähle **WebMCP**. Über **Vorschau** kannst du Eingaben, das Schema und mögliche Ergebnisse ohne Assistenten und ohne Speicherung ausprobieren.
3. Zeigt die App **Verfügbar, aus**, wähle zunächst **Nur lesen**. Prüfe, welchen Bereich und welche Daten die App freigeben würde. Bestätige erst dann.
4. Wähle im kompatiblen Assistenten diese Seite und stelle zum Beispiel die Frage „Welche Projekte sind kritisch? Zeig mir pro Projekt die nächsten Meilensteine, fällige Aufgaben und offene Risiken.“
5. Falls du etwas anlegen möchtest, wechsle zu **Lesen und vorschlagen**. Ein geeigneter Auftrag lautet „Schlage für das Kundenportal eine zweistündige Aufgabe zur Prüfung der Freigabekriterien vor. Frage mich vorher nach dem Termin.“ Prüfe den Vorschlag im Browser und entscheide, ob du ihn speicherst.
6. Mit **Freigabe beenden** meldest du die Werkzeuge ab. Neuladen und der Wechsel des Arbeitsbereichs heben die Freigabe ebenfalls auf.

Bei **WebMCP fehlt** kann die Seite in diesem Browser keine Werkzeuge registrieren. Prüfe die Browserunterstützung über HTTPS oder localhost. Der lokale Vorschauknopf bleibt nutzbar. Die [Chrome-Dokumentation](https://developer.chrome.com/docs/ai/webmcp/imperative-api) beschreibt die Schnittstelle. [Versionshinweise](https://developer.chrome.com/docs/ai/webmcp/updates) helfen bei Abweichungen zwischen Browserständen.

## Auf einem Mac mit Chrome 159 testen

Bei der Abnahme bot die geprüfte Chrome-Installation die API erst mit dem Startparameter `--enable-features=WebMCP` an. Im eingebetteten Orca-Browser war die lokale Vorschau nutzbar. Es wurde keine Browserkonfiguration verändert.

Für einen eigenen Versuch kannst du im entpackten Projektordner im Terminal den folgenden Befehl ausführen. Er startet eine gesonderte Chrome-Instanz mit eigenem Profil. Verwende dieses Profil zuerst mit Beispieldaten. Der Parameter gilt nur für diese Instanz und hängt von der Chrome-Version ab.

~~~sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --user-data-dir="$HOME/Library/Application Support/PMO-WebMCP" \
  --enable-features=WebMCP \
  "$PWD/index.html"
~~~

Der Assistent muss in dieser Instanz verfügbar sein. Der Startparameter allein stellt keinen Assistenten bereit. Wenn du bereits mit einem anderen Browserprofil gearbeitet hast, enthält das separate Profil zunächst nur die Demo. Wechsle bei Bedarf über eine JSON-Sicherung. Die Testprogramme nutzen eigene temporäre Profile und schließen sie nach der Prüfung.

## Umfang der Freigabe

Der Zugriff bezieht sich auf den **gesamten aktuellen Arbeitsbereich**. Das sichtbare Portfolio, Suchfelder und Tabellenfilter begrenzen die Freigabe nicht. Ergebnisse können Namen, Titel, Projektkennungen, Arbeitszeiten, Auslastung, Termine und finanzielle Werte enthalten. Anhänge, Kommentare, Volltexte von Beschreibungen, Kontaktfelder, E-Mail-Adressen aus Personenfeldern und Zugangscodes werden nicht als eigene Datenfelder ausgegeben. Ein Titel kann dennoch vertraulichen Text enthalten. Der Assistent kann Ergebnisse an seinen Betreiber übermitteln.

Die App registriert nur Werkzeuge, die zur Rolle passen. Voraussetzung ist das Exportrecht. Bei jedem Vorschlag werden die Eingaben, der Arbeitsbereich und die Berechtigungen geprüft. Eine abgebrochene oder veraltete Bestätigung schreibt keine Änderung. Wurde der Bestand zwischenzeitlich geändert, frage die Daten erneut ab und prüfe den neuen Vorschlag. Wiederhole eine Zeitbuchung nie ungeprüft.

## Elf Abfragen

| Werkzeug | Antwort |
| --- | --- |
| `pmo_portfolio` | Portfolios, Summen, Projektanzahl und Ampelverteilung |
| `pmo_projects` | Projektkennungen, Nummern, Titel, Phasen, Termine und Fortschritt |
| `pmo_tasks` | Aufgaben, Status, Fristen, Vorgänger, Zuständigkeit und Eintragsversion |
| `pmo_milestones` | Meilensteine nach Fälligkeit, bei Bedarf innerhalb eines Zeitraums |
| `pmo_finances` | Budget, Plan, Ist, Prognose, Einnahmen und Marge |
| `pmo_sales` | Vertriebsphase, Wert, gewichtete Chance und Wiedervorlage |
| `pmo_capacity` | Personen und verfügbare Minuten für ein bis 31 Tage |
| `pmo_risks` | Risiken nach Bewertung, optional ab einem Mindestwert |
| `pmo_decisions` | Entscheidungen mit Stand und Fälligkeit |
| `pmo_requests` | Anträge nach Bewertung, Status und Budget |
| `pmo_scenario` | Budgetvergleich je Portfolio mit frei wählbaren Anträgen in Prüfung |

Eine nützliche Folge ist `pmo_requests` mit `{"status":"review"}` und danach `pmo_scenario` mit den erhaltenen IDs im Feld `requests`. Fehlt das Feld, fließen alle Anträge in Prüfung ein. Bei `{"requests":[]}` siehst du die bereits zugeordneten Projektbudgets ohne Anträge. Ein fehlender Budgetrahmen wird als `null` ausgegeben.

## Sechs bestätigungspflichtige Vorschläge

| Werkzeug | Benötigte Eingaben | Wirkung nach Bestätigung |
| --- | --- | --- |
| `pmo_create_task` | `project, title, start, end` | Neue Aufgabe oder Meilenstein |
| `pmo_change_task` | `task, version, status` | Statuswechsel unter Beachtung der Vorgänger |
| `pmo_log_time` | `project, person, day, minutes` | Neue Zeitbuchung |
| `pmo_add_risk` | `project, title, end, probability, impact` | Risiko mit Prüftermin |
| `pmo_add_request` | `title, start, end, budgetCents` | Entwurf ohne Einreichung und ohne Freigabe |
| `pmo_create_project` | `title, start, end, budgetCents` | Projekt in Planung |

Geldwerte verwenden Eurocent, Zeiten Minuten und Kalendertage das Format `JJJJ-MM-TT`. Verwende für Änderungen die ID und Version aus einer aktuellen Abfrage. Listen beginnen bei `offset = 0` und liefern standardmäßig 25, höchstens 100 Einträge. Folge für weitere Seiten dem Feld `next`. Alle zulässigen Parameter, Datentypen und Auswahlwerte stehen im [generierten Werkzeugverzeichnis](webmcp-tools.json).

Die Anwendung nutzt vorrangig `document.modelContext` und erkennt auch die frühere Registrierungsform über `navigator.modelContext`. Die Registrierung erfolgt im geöffneten Tab. Ein eigener HTTP-MCP-Server, ein App-Konto oder ein in den HTML-Code eingebetteter KI-Schlüssel sind hierfür nicht erforderlich.

Die [Prüfung](Pruefung.md) unterscheidet den nativen Browseraufruf in Chrome von der lokalen Vorschau und den Benutzerabläufen mit externen Assistenten.
