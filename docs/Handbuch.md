# Das Projektbüro einrichten

## Die erste Sitzung

Öffne `index.html` in deinem Browser. Das Beispiel zeigt das Zusammenspiel von Projekten, Aufgaben und Buchungen. Alle Personen und Projekte im Beispiel sind erfunden. Die Termine richten sich nach dem Tag, an dem der Bereich angelegt wird.

1. Wähle den Bereichsnamen links oben. Auf einem schmalen Bildschirm öffnest du die Navigation zuerst über das Symbol oben links.
2. Lege einen neuen, leeren Arbeitsbereich an. Den Beispielbereich kannst du später wieder öffnen.
3. Erfasse unter **Ressourcen** die Personen mit Team, Fähigkeiten, Arbeitszeit je Wochentag und internen sowie externen Stundensätzen. Über **Mein Profil** kannst du dich einer Person zuordnen. Das dient der Vorbelegung und Benachrichtigung.
4. Lege unter **Projekte → Portfolios** die Portfolios mit Ziel und Budgetrahmen an. Projekte können auch ohne Portfolio geführt werden.
5. Drücke `⌘ K` oder `Strg K` zum Suchen. Mit `Esc` schließt du ein Fenster. Wähle bei offenen Änderungen, ob du sie verwerfen möchtest.

Über das Reglersymbol auf der Übersicht wählst du Datenquelle, Diagramm, Zeitraum und Detailansicht. Mit einem Namen wie „Montagsrunde“ merkst du dir eine Kombination samt Portfolio. Wähle später im selben Dialog die Ansicht und **Anwenden**. Die Zahlen werden dann aus dem aktuellen Projektbestand berechnet. Bis zu 20 Ansichten lassen sich im lokalen Browser merken. Für den Teamdienst bleiben die Namen nur während der Verbindung erhalten.

## Vom Antrag zum Projekt

Ein Antrag hält die Idee, den Auftraggeber, den Zeitraum, das Budget und die verantwortliche Person fest. Du kannst einen Entwurf speichern oder den Antrag einreichen. Die Bewertung dient als Reihenfolge für die Diskussion.

| Kriterium | Gewicht | Höherer Punktwert bei |
| --- | ---: | --- |
| Nutzen | 4 | hohem Nutzen |
| Strategische Bedeutung | 3 | starker Übereinstimmung mit den Zielen |
| Dringlichkeit | 2 | dringendem Bedarf |
| Aufwand | 2 | geringem Aufwand |
| Risiko | 1 | geringem Risiko |

Die fünf Eingaben reichen von 1 bis 5. Für Aufwand und Risiko rechnet die App mit sechs abzüglich der Eingabe. Sie zieht vom gewichteten Ergebnis den Mindestwert 12 ab und teilt die Differenz durch 48. Das Ergebnis wird auf ganze Prozent gerundet.

Wähle **Anträge → Budget simulieren**. Du kannst alle Anträge in Prüfung des gewählten Portfolios einzeln ein- und ausschließen. Suchtext und Statusfilter der normalen Liste spielen dabei keine Rolle. Die Ansicht zeigt die Budgets der Projekte außerhalb des Archivs, den Zusatzbedarf und die verbleibenden Mittel je Portfolio. Bei einem Rahmen von null bleibt der Restbetrag offen. Überschüsse eines Portfolios gleichen Defizite anderer Portfolios nicht aus. **CSV** enthält die aktuell ausgewählte Variante. Die Simulation ändert keine Daten.

**Prüfen** öffnet die eigentliche Einzelentscheidung. Eine Freigabe erzeugt ein Projekt und verknüpft es mit dem Antrag. Eine Überschreitung zeigt die App vor der Entscheidung an. Eine Ablehnung braucht eine Begründung. Personen mit den nötigen Rechten können den Antrag später erneut einreichen. Freigegebene Anträge bleiben als Nachweis erhalten.

Du kannst Projekte auch direkt anlegen. Eine Aufgabenvorlage übernimmt Schritte und interne Abhängigkeiten. Eigene Projekte lassen sich dafür als Vorlage markieren. Buchungen und Anhänge bleiben im Ursprungsprojekt. Zusätzliche Merkmale, etwa `Kostenstelle = K-12`, trägst du je Zeile unter **Eigene Felder** ein.

## Termine und Kapazität

- In **Aufgaben** kannst du zwischen Liste und Kanban wechseln. Eine Karte lässt sich verschieben. Die Statusauswahl funktioniert auch per Tastatur. Definiere Vorgänger, Teilaufgaben in der Checkliste, Zuständigkeit, Aufwand und Termin. Ein Meilenstein liegt auf einem Tag und hat keinen Aufwand.
- Im **Zeitplan** öffnet ein Klick den Vorgang. Du kannst Balken ziehen oder mit `Alt` und einer horizontalen Pfeiltaste verschieben. Prüfe vor dem Bestätigen, ob ein Vorgänger oder die Projektgrenze betroffen ist.
- **Basisplan** hält die bisherigen Termine eines Projekts für den späteren Vergleich fest. **Neu planen** zeigt die vorgeschlagenen Verschiebungen. Ein offener Nachfolger beginnt frühestens am Tag nach dem Ende seiner Vorgänger. Erledigte Aufgaben und die Projektgrenzen bleiben erhalten. Zyklische Verknüpfungen werden abgelehnt.
- Die markierte längste Kette addiert die Dauer der verknüpften Aufgaben in Kalendertagen. Wartezeiten, Feiertage und verfügbare Personen fließen in diese Markierung nicht ein. Der Kapazitätskalender steht getrennt daneben.
- Die Ressourcenplanung verteilt den geschätzten Aufwand offener Aufgaben über die regulären Arbeitstage pro Person. Wenn im gesamten Intervall keine Arbeitszeit vorgesehen ist, verteilt sie den Aufwand gleichmäßig, damit eine Überlastung erkennbar bleibt. Abwesenheiten und Termine reduzieren die Kapazität. Überlappende Sperren können sie höchstens auf null reduzieren.
- Wähle bei der Zuweisung eine Person anhand der geforderten Fähigkeiten und der freien Zeit aus. Die Empfehlung betrachtet höchstens die ersten 90 Tage des Entwurfs und rechnet die bisherige Belegung durch diese Aufgabe heraus. Beachte bei einer gefilterten Ressourcenübersicht, welche Projekte für die angezeigte Last ausgewählt sind.

## Zusammenarbeit

Erfasse in der **Mindmap** Ideen und Unterpunkte. Übernimm einen konkreten Gedanken als Aufgabe und plane die Umsetzung in Kanban oder im Zeitplan. In Aufgaben und Projekten kannst du Dokumente verknüpfen, Notizen festhalten und Personen in Kommentaren erwähnen. Unter **Aktivität** findest du Diskussion und Änderungen. Die Glocke führt unter anderem zu offenen Entscheidungen, überfälligen Aufgaben und Wiedervorlagen.

Ein lokal geöffneter Bereich ist für dieses Browserprofil bestimmt. Für die gemeinsame Arbeit mehrerer Geräte gibt es den [Teamdienst](Teamdienst.md). Eine Person im Ressourcenplan erhält durch das Anlegen ihres Profils keinen Serverzugang.

## Zahlen nachvollziehen

Alle Geldbeträge beziehen sich auf Euro. Intern rechnet die App mit Cent und Minuten. Der Satz einer Zeitbuchung wird in der Buchung festgehalten. Für eine laufende Stoppuhr zählt die Zeit seit dem gespeicherten Start, auch wenn der Tab geschlossen wurde. Beim Stoppen prüfst du die gerundeten Minuten je Kalendertag. Pro Person kann eine Uhr laufen, pro Tag sind höchstens 1.440 Minuten zulässig.

| Kennzahl | Berechnung |
| --- | --- |
| Plan-Kosten | Geplante Ausgaben plus geschätzte Arbeitszeit zum aktuellen internen Satz der zugewiesenen Person |
| Ist-Kosten | Gebuchte Ausgaben plus Zeitbuchungen zu ihren internen Sätzen |
| Restbudget | Projektbudget abzüglich Ist-Kosten |
| Prognose | Gebuchte Arbeitskosten plus noch ausstehender Aufwand zum aktuellen Satz plus der höhere Betrag aus geplanten oder gebuchten Ausgaben |
| Marge | Gebuchte Einnahmen abzüglich Ist-Kosten |
| Leistungswert | Abrechenbare Minuten zum in der Buchung hinterlegten Verrechnungssatz |
| Fortschritt | Gewichtung nach geschätztem Aufwand, bei durchgängig null Aufwand nach Anzahl. Solange eine Aufgabe offen ist, bleiben es höchstens 99 Prozent. |
| Risikowert | Eintrittswahrscheinlichkeit mal Auswirkung, jeweils auf der Skala von 1 bis 5 |

Ein Klick auf die Projektampel zeigt ihre Gründe. Ein überschrittenes Budget, ein überzogener Projekttermin oder ein hohes offenes Risiko können etwa einen roten Status auslösen. Für aktive Vorhaben zählt auch ein überfälliger Meilenstein oder eine um mehr als sieben Tage überzogene Aufgabe. Terminüberschneidungen und Prognosen über Budget sind frühe Warnzeichen.

Vertriebschancen im Projekt erscheinen unter **Projekte → Vertrieb**. Der gewichtete Wert einer offenen Chance ist Auftragswert mal Abschlusswahrscheinlichkeit. Eine gewonnene Chance führt zu keiner automatischen Einnahme. Erfasse die tatsächliche Einnahme unter **Finanzen**. Dasselbe gilt für den Leistungswert abrechenbarer Zeiten.

## Daten übernehmen und weitergeben

| Weg | Vorgehen |
| --- | --- |
| CSV und TSV | Unter **Verbindungen** die Vorlage für Projekte oder Aufgaben laden, in UTF-8 befüllen, Datei wählen und die gewünschten Zeilen prüfen. Bis zu 1.000 Datenzeilen und 4 MiB. Datum als `JJJJ-MM-TT` oder `TT.MM.JJJJ`. |
| Protokoll und E-Mail | In der lokalen Aufgabenhilfe einzelne Textzeilen auswählen oder eine EML-Datei bis 12 MiB öffnen. Vor dem Anlegen Inhalt, Projekt und Zuständigkeit prüfen. |
| Kalender | Eine ICS-Datei bis 4 MiB wählen, Person zuordnen und Einträge prüfen. Serien werden im Fenster von 31 Tagen vor bis 365 Tagen nach dem Importtag aufgelöst. Bis zu 2.500 Termine. |
| Berichte | Status, Budget, Termine, Auslastung, Leistungsnachweis, Risiken, Entscheidungen oder Vertrieb wählen. HTML enthält eine eigenständige Ansicht. Excel enthält weiterverarbeitbare Tabellen. Für PDF den Druckdialog des Browsers verwenden. |
| Dateien | Bis 5 MiB je Dateiversion und zwölf Versionen je Dokument, insgesamt bis 24 MiB. Für größere Inhalte einen geeigneten Dokumentenlink nutzen. |

Vor der Weitergabe immer die Auswahl prüfen. Excel kann zusätzliche Detailspalten und Tabellen enthalten. Das vollständige JSON enthält auch Dokumente, Kommentare und interne Sätze. Weitere Anleitungen stehen unter [Verbindungen](Verbindungen.md).

## Wiederherstellung

1. Öffne bei einem Absturz dieselbe Adresse beziehungsweise Datei im selben Browserprofil. Der zuletzt abgeschlossene Speichervorgang und die Startzeiten der Stoppuhren bleiben im normalen IndexedDB-Betrieb erhalten.
2. Unter **Einstellungen → Entwürfe** kannst du zuletzt gesicherte Eingaben öffnen. Die lokale Entwurfssicherung gewöhnlicher Bearbeitungsformulare startet rund 220 Millisekunden nach der letzten Eingabe. Warte auf die sichtbare Bestätigung. Neue Datei-Anhänge müssen erneut gewählt werden. Teamformulare, einzelne Import- und Sonderdialoge sowie die letzten noch ungesicherten Tastendrücke sind ausgenommen.
3. Hat jemand denselben Eintrag bereits geändert, vergleiche die Fassungen vor dem erneuten Speichern. Der alte Entwurf kann die jüngere Version nicht still überschreiben.
4. Unter **Einstellungen → Frühere Stände** öffnest du frühere lokale Fassungen als eigene Arbeitsbereiche. Im normalen Betrieb werden bis zu zehn Vorstände unter einem Speicherlimit aufbewahrt. Der Änderungsverlauf zeigt bis zu 500 Einträge.
5. Lade nach wichtigen Änderungen über **Sicherung herunterladen** eine geschützte Kopie herunter. **Sicherung öffnen** prüft sie und legt einen neuen Bereich an. Die Obergrenze für den JSON-Bestand beträgt 42 MiB. Der verfügbare Browserspeicher kann kleiner sein.

Bei eingeschränktem Speicher erscheint eine Warnung. Im reinen Arbeitsspeicher geht die Sitzung beim Schließen verloren. Ein gelöschtes Browserprofil, eine verworfene private Sitzung, ein Datenträgerdefekt und ein gelöschter Arbeitsbereich sind nur mit einer unabhängigen Sicherung abgedeckt. Das Löschen eines inaktiven Bereichs entfernt auch lokale Vorstände und Entwürfe dieses Bereichs.
