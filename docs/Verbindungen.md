# Daten mit anderen Anwendungen austauschen

Für lokale Arbeit genügen die HTML-Datei und der Browser. Unter **Verbindungen** findest du sowohl die lokalen Dateiformate als auch die optionalen externen Wege. Die Auswahl eines Bereichs, die Anmeldung bei Microsoft und die Freigabe für WebMCP sind voneinander unabhängig.

## Ohne Online-Anmeldung

- Lege die Personen und ihre Arbeitszeiten unter **Ressourcen** an. Eine ICS-Datei kann belegte Kalenderzeiten übernehmen. Prüfe vor dem Speichern die Zuordnung zur Person. Eine erneute Übernahme desselben identifizierten Termins bei derselben Person wird verhindert.
- Wähle eine EML-Datei, kontrolliere die Angaben und erstelle eine Aufgabe im gewünschten Projekt. Die Originalnachricht verbleibt am ursprünglichen Speicherort. Importiere nur Inhalte, die im gewählten Bereich sichtbar sein dürfen.
- Verwende eine CSV-Vorlage oder eine Aufgabenliste. Die App erkennt lokal Zeilen, Aufgabenmarkierungen, Namen und Datumsangaben. Du wählst die anzulegenden Aufgaben aus.
- Lade eine Excel-Arbeitsmappe herunter. Der Export erzeugt eine echte XLSX-Datei mit Tabellenblättern und Zahlenwerten. Große Originalanlagen verbleiben in der Projektsicherung.
- Verknüpfe beispielsweise einen SharePoint-Link als Projekt- oder Aufgabendokument. Der Link vergibt keine zusätzlichen Zugriffsrechte auf das Ziel. Es gibt keine automatische Synchronisierung einer SharePoint-Bibliothek.

Die [Daten- und Größenangaben](Handbuch.md#daten-übernehmen-und-weitergeben) beschreiben die Grenzen dieser Formate.

## Microsoft Graph

Die optionale Online-Anbindung ist für einen eigenen Microsoft-Mandanten beziehungsweise ein passendes Microsoft-Konto ausgelegt. Sie wird erst durch den angeforderten Abruf aktiv. Für die Zusammenarbeit im Teamdienst ist die Anmeldung bei Microsoft nicht erforderlich.

1. Stelle `index.html` und `ms-auth.html` im selben Verzeichnis unter deiner HTTPS-Adresse bereit. Für lokale Entwicklung eignet sich die eigene Vorschau. Die Einzeldatei unter `file:` bietet stattdessen den lokalen Import an.
2. Registriere eine eigene [Anwendung in Microsoft Entra](https://learn.microsoft.com/de-de/entra/identity-platform/quickstart-register-app) mit dem passenden Kontotyp. Wähle als Plattform **Single-Page Application**. Übernimm die in der PMO Suite angezeigte vollständige Rücksprungadresse zu `ms-auth.html`. Präfix, Host, Port und Pfad müssen übereinstimmen.
3. Konfiguriere die delegierten Berechtigungen für die gewünschten Funktionen. Trage in der PMO Suite die öffentliche Anwendungs-ID und den Mandanten ein. Die App erwartet eine Mandanten-ID oder `organizations`, `common` beziehungsweise `consumers`. Verwende kein Clientgeheimnis.
4. Bestätige den einzelnen Abruf. Die Anmeldung öffnet ein Microsoft-Fenster über die eingebundene MSAL-Bibliothek. Wähle aus den Antworten nur die gewünschten Einträge aus. Eine E-Mail wird erst nach Bestätigung als Aufgabe angelegt.

| Abruf | Berechtigung | Umfang |
| --- | --- | --- |
| [Posteingang](https://learn.microsoft.com/graph/api/user-list-messages?view=graph-rest-1.0) | `Mail.ReadBasic` | Betreff, Datum und Kennung der jüngsten 30 Nachrichten |
| [Kalender](https://learn.microsoft.com/graph/api/calendar-list-calendarview?view=graph-rest-1.0) | `Calendars.ReadBasic` | Bis zu 250 Einträge der kommenden 90 Tage. Abgesagte und als frei markierte Termine werden übersprungen. |
| [OneDrive](https://learn.microsoft.com/graph/api/driveitem-list-children?view=graph-rest-1.0) | `Files.Read` | Ordner und Dateilinks des eigenen Laufwerks, bis zu 200 Elemente je abgerufener Liste |

Die Zugangsdaten verarbeitet das Microsoft-Fenster. MSAL ist für den Arbeitsspeicher konfiguriert. Anmeldedaten gehören in keine Projektsicherung. Die Rücksprungseite übermittelt die Antwort an das aufrufende Fenster. Hinweise zur [Anmeldebrücke](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/v4-migration) stehen in der MSAL-Dokumentation.

**Weitergabe einer Aufgabe** öffnet einen Nachrichtenentwurf für Teams oder E-Mail. Prüfe Empfänger und Inhalt bereits vor dem Öffnen, denn der vorbereitete Text wird dabei an den Zieldienst beziehungsweise das E-Mail-Programm übergeben. Du sendest die Nachricht selbst. Alternativ kannst du den Text kopieren.

## Optionales Outlook-Add-In

Die Zusatzdateien werden nur bei Bedarf aus dem Quellpaket erzeugt. Ersetze die Beispieldomain durch deine eigene HTTPS-Adresse.

```sh
npm ci --ignore-scripts
npm run build
npm run outlook -- https://pmo.example/outlook/
```

1. Stelle die Dateien aus `outlook-dist/` unter genau dieser Basisadresse bereit. Verwende eine statische Bereitstellung, die das Einbetten in Outlook erlaubt. Der lokale Vorschau- und der Teamserver liefern selbst keine einbettbare Add-In-Seite.
2. Prüfe und installiere `manifest.xml` über den vorgesehenen Weg deines Testmandanten. Der Anbieter muss die Ausführung von Outlook-Add-Ins zulassen.
3. Öffne eine Nachricht oder einen Termin in Outlook. Die Seitenleiste kann einen Betreff übernehmen, auf Wunsch den Nachrichtentext als Klartext lesen und aus einem Termin einen Kalendereintrag vorbereiten. Prüfe die Vorschau und den Arbeitsbereich.
4. Outlook und der normale Browser können unterschiedliche Speicherbereiche haben. Für identische Projektdaten in beiden Umgebungen verbindest du beide mit demselben Teamdienst.

Das Zusatzpaket lädt Office.js von Microsoft. Das normale `index.html` benötigt diese externe Bibliothek nicht. Das Manifest und die Übergabe der Testdaten wurden lokal geprüft. Eine Freigabe durch den eigenen Mandanten, Zustellung von Nachrichten und die Funktion in einer konkreten Outlook-Version sind separat zu prüfen.

## Excel und Power BI mit dem eigenen Dienst

Für eine Tabelle ohne dauernde Verbindung reicht der XLSX-Export. Für wiederkehrende Abfragen bietet der [Teamdienst](Teamdienst.md) eine lesende OData-Schnittstelle. Erstelle einen separaten Zugang mit der Rolle **Bericht**. Verwende am Endpunkt `https://pmo.example/odata/` den Benutzernamen `Report` und dessen persönlichen Code als Passwort für die Basisauthentifizierung. Der Dienst akzeptiert alternativ den Code als Bearer-Token. Verwende außerhalb der lokalen Testumgebung immer HTTPS.

Verfügbar sind `Projects`, `Tasks`, `Costs`, `TimeEntries` und `Risks`. Über `$metadata` sind die Feldtypen abrufbar. Ein kleiner Abruf wäre `/odata/Projects?$select=Id,Title,Actual&$top=10`. Unterstützt sind Spaltenauswahl, Anzahl, Überspringen und Begrenzen über `$select`, `$count`, `$skip` und `$top`. Führe komplexe Filter und Zusammenführungen auf der Clientseite aus. Die Tabellen können auch archivierte Projekte enthalten und sind vom aktuellen Bildschirmfilter unabhängig.

Die Tests decken Abruf, Tabellen, Metadaten, Beschränkung auf Lesen und den Entzug eines Zugangs ab. Der direkte Betrieb in einem Power-BI-Mandanten oder einem externen Gateway gehört nicht zu diesem Nachweis.
