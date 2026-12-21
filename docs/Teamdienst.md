# Gemeinsam an einem Bestand arbeiten

Der optionale Dienst im Quellpaket verwaltet genau einen gemeinsamen Arbeitsbereich je SQLite-Datenbank. Er eignet sich für eine überschaubare Gruppe mit gemeinsamem Lesebereich. Die Einzeldatei funktioniert auch ohne diesen Dienst.

## Auf dem eigenen Rechner ausprobieren

Verwende Node.js 24. Wechsle im Terminal in den entpackten Projektordner. Die fertigen HTML-Dateien und die Module aus `src/` und `server/` gehören zusammen. Die folgenden Beispiele verwenden eine Unix-Shell.

```sh
export PMO_DATA="$HOME/PMO-Daten/Versuch"
node server/team.mjs init --demo
```

Die Ausgabe enthält die Kennung und den individuellen Zugangscode für die Leitung. Bewahre ihn direkt geschützt auf. Die Datenbank speichert nur den Prüfwert des Codes. Der Klartext lässt sich über die Mitgliederliste nicht erneut abrufen. Gib ihn nicht in einen Chat, eine URL oder eine öffentliche Datei ein.

```sh
node server/team.mjs invite --name "Planungsrunde" --role Team
node server/team.mjs serve
```

1. Öffne [die Teamadresse im Browser](http://127.0.0.1:4492/). Die Seite beginnt im lokalen Bereich.
2. Wähle **Verbindungen → Teamdienst**, prüfe die Serveradresse, gib deinen persönlichen Code ein und bestätige die angezeigte Zieladresse.
3. Wiederhole das in einem zweiten Browserprofil mit dem anderen Code. Ändere einen Aufgabentitel und prüfe die Anzeige auf der Gegenseite. Die Seite gleicht den Bestand regelmäßig ab, solange der Tab sichtbar ist.
4. Über **Trennen** kehrst du zu deinen lokalen Daten zurück. Neuladen beendet die Verbindung ebenfalls. Die Browser-App hält den Code während der Verbindung im Arbeitsspeicher. Prüfe, ob dein Browser das Speichern von Anmeldedaten anbietet.

In der laufenden Sitzung bestätigte Änderungen liegen im Teamdienst. Lokale und gemeinsame Bereiche werden beim Verbinden oder Trennen nicht miteinander verschmolzen. Für einen leeren Bereich gibst du in einem **neuen Datenordner** statt `--demo` die Option `--name "Projektbüro"` an. Eine vorhandene PMO-Sicherung kannst du mit `init --file "/Pfad/Sicherung.json"` als Startbestand einer neuen Datenbank übernehmen. Die Initialisierung lehnt bestehende Bereiche ab.

## Zugänge und Rechte

| Rolle | Zulässige Nutzung |
| --- | --- |
| Leitung | Alle Funktionen einschließlich Freigaben |
| Projektleitung | Projekte, Pläne, Team, Zeiten, Finanzen, Risiken, Zusammenarbeit, Anträge und Export |
| Team | Aufgaben, Zeiten, Dokumente, Kommentare, Ideen, Anträge, Risiken und offene Entscheidungsvorlagen |
| Controlling | Finanzposten und Export |
| Lesen | Einblick in den gesamten Arbeitsbereich ohne Änderungen |
| Bericht | Ausschließlich lesende Tabellenabfrage über OData |

**Jeder App-Zugang kann den gesamten Bestand einschließlich Anhängen und interner Sätze lesen.** Das Exportrecht begrenzt die angebotenen Exporte und WebMCP. Es ist kein Kopierschutz. Verwende getrennte Datenbanken und eigene Dienstadressen, wenn Personen verschiedene Inhalte sehen dürfen. Ein Ressourcenprofil ist keine Zugangskontrolle. Die Anmeldung und der protokollierte Name ergeben sich aus dem ausgegebenen Code.

Ein zweites Terminal braucht denselben Pfad zu `PMO_DATA`. Verwende pro Person einen separaten Code.

```sh
export PMO_DATA="$HOME/PMO-Daten/Versuch"
node server/team.mjs roles
node server/team.mjs members
node server/team.mjs role --name "Planung" --rights plan,staff,ideas
node server/team.mjs invite --name "Planung Nord" --role "Planung"
node server/team.mjs invite --name "Berichtsdienst" --role Bericht
node server/team.mjs revoke --id "KENNUNG_AUS_MEMBERS"
```

Mit `role` kannst du Rollen anlegen oder ihre Rechte ersetzen. Die Obergrenze beträgt zehn Rollen einschließlich der sechs Vorgaben. Leitung und Bericht sind fest. Die Rechte sind in [src/core.js](../src/core.js) definiert. Für das Entscheiden über Anträge sind `ideas` und `approve` erforderlich, für das Anlegen des freigegebenen Projekts außerdem `structure`. Beschlüsse brauchen `risks` und `approve`.

Bei einem verlorenen Code zuerst die Kennung widerrufen und einen neuen persönlichen Zugang erstellen. Der Dienst prüft Aufrufe gegen die Mitgliederliste. Der Entzug verhindert künftige Zugriffe. Bereits kopierte Daten bleiben bei den Empfängern.

## Sicherung und Wiederanlauf

```sh
export PMO_DATA="$HOME/PMO-Daten/Versuch"
node server/team.mjs backup --file "$HOME/PMO-Daten/Stand-01.json"
```

Dieser Befehl erzeugt eine in der App lesbare Sicherung und überschreibt keine gleichnamige Datei. Mit `--rev 3` kannst du gezielt eine noch vorhandene ältere Version exportieren. Der Dienst hält die vorigen Datenstände in einem Fenster von bis zu zehn Revisionen. Auch Rollenänderungen können die Versionsnummer erhöhen. Bewahre wichtige Stände zusätzlich außerhalb des Dienstes auf.

Prüfe eine Sicherung über **Einstellungen → Sicherung öffnen** in einem getrennten lokalen Browserprofil oder mit `init --file` in einem neuen Datenordner. JSON enthält den Projektbestand einschließlich Dokumenten. Mitglieder, Rollen, Zugangscodes und ältere Stände gehören zur Datenbank und werden bei einer Neuinitialisierung aus JSON nicht wiederhergestellt.

Bei einem Dienstneustart dieselbe Datenbank mit `serve` öffnen. Noch nicht bestätigte Änderungen erneut prüfen. Nach einem Verbindungsabbruch kontrolliere vor einem erneuten Absenden zuerst die Gegenseite oder den Verlauf. Eine Antwort kann verloren gehen, obwohl die Speicherung bereits abgeschlossen ist. Der Dienst stellt keine Warteschlange für Offline-Änderungen bereit.

## Betrieb außerhalb des eigenen Rechners

Der Prozess lauscht nur auf `127.0.0.1`, standardmäßig auf Port 4492. `PORT` ändert den Port. Ohne `PMO_DATA` wird `data/team.sqlite` relativ zum Startverzeichnis verwendet. Lagere Echtdaten und Sicherungen grundsätzlich außerhalb eines öffentlich ausgelieferten Ordners.

Für den Zugriff anderer Geräte brauchst du einen verwalteten HTTPS-Endpunkt mit Weiterleitung an diesen lokalen Dienst. Setze `PMO_PUBLIC_URL` auf den öffentlichen Ursprung, beispielsweise `https://pmo.example`, und liefere die Anwendung und API vorzugsweise vom selben Ursprung aus. Der Dienst erwartet `/api/state`, `/api/change` und `/odata/` direkt unter diesem Ursprung. Zusätzliche vertrauenswürdige Ursprünge können in `PMO_ORIGINS` als kommagetrennte Liste stehen. Ein Ursprung umfasst Protokoll, Host und gegebenenfalls Port. Pfade innerhalb einer gemeinsamen Domain trennen die Seiten nicht.

Vor einem produktiven Einsatz sind eigene Regeln für Netzfreigaben, TLS, Betrieb, Protokollierung ohne Zugangscodes, Updates und Wiederherstellung erforderlich. Es gibt keine integrierte Mandantentrennung innerhalb einer Datenbank, kein Unternehmens-SSO für den Teamdienst und keine anwendungseigene Verschlüsselung der gespeicherten Dateien. Die Microsoft-Anmeldung unter [Verbindungen](Verbindungen.md) dient einem gesonderten Datenabruf.
