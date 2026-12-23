# Prüfstand der PMO Suite 1.1.0

Am 21. Dezember 2026 wurde die aus dem Quellcode erzeugte HTML-Datei mit eigenen Browserprofilen und erfundenen Daten geprüft. Die Befunde beziehen sich auf die dokumentierten Abläufe und den Zustand der Testumgebung. Die Prüfläufe speichern im optionalen Nachweisordner die SHA-256-Prüfsumme der getesteten Datei.

Am 22. Dezember 2026 kam der freiwillige Kennwortschutz dazu. Die ganze Testreihe lief danach erneut. Die Zahlen der Tabelle stammen aus diesen Läufen, die der Browserprogramme aus dem Lauf vom 23. Dezember. Nur die externe Ausgabeprüfung stammt weiter vom 21. Dezember.

Am 23. Dezember 2026 wurden die Dialoge zum Kennwortschutz und zu verschlüsselten Sicherungen nachgebessert. Im ersten Schlusslauf für 1.1.0 fielen zwei Programme in Firefox durch. Bei einem hatte der Browser eine blockierte Datenbank nicht gemeldet, beim anderen, dem Teamdienst, wartete der Test einmal vergeblich auf einen Seitenwechsel. Das trat in den späteren Läufen nicht wieder auf. Zwei unabhängige Schlussprüfungen fanden weitere Fehler. Nach **Jetzt sperren** blieben die Daten sichtbar, bis der Server antwortete. Wörter aus der Suche standen lesbar in der Sitzungsdatei von Chrome. Vor offenen Fenstern der Fassung 1.0.1 warnte die App nicht, und den eigenen Fingerabdruck fand man später nicht wieder. Eine dritte Prüfung fand zwei weitere Lücken. Wurde ein Speichervorgang erst fertig, als der Schlüssel schon vergessen war, landete er lesbar in der Datenbank. Firefox schrieb mehrzeilige Textfelder und Auswahllisten lesbar in seine Sitzungsdatei, obwohl das Formular als nicht zu merken gekennzeichnet war. Das alles ist behoben. Danach lief die ganze Reihe in allen drei Browsern auf der fertigen Datei, dazu `npm test` und die Browserneustarts.

Der GitHub-Link führt zum Quellcode. Die Layoutprüfungen kontrollieren Symbol, Ziel, Beschriftung und Erreichbarkeit. In neun zusätzlichen Browserproben bei 320, 390 und 1.440 Pixeln öffnete sich je ein neuer Tab ohne Zugriff auf das Ursprungsfenster. Dabei wurde die Zielanfrage abgefangen. Der GitHub-Zugang wurde getrennt geprüft.

## Was wurde geprüft?

| Prüflauf | Ergebnis |
| --- | --- |
| `npm test` | 17 Fach- und Diensttests bestanden, Erzeugnisse und ESLint geprüft |
| `npm run qa -- --full --only=chromium` | 37 von 37 Programmen in Google Chrome 159.0.8154.113 |
| `npm run qa -- --full --only=webkit,firefox` | Je 35 von 35 Programmen in WebKit 27.2 und Firefox 162.0 |
| `npm run qa:restart` | Sechs vollständige Browserneustarts mit vorher gespeichertem Zustand, jeweils per Datei und lokaler Webadresse |
| WebMCP mit ausdrücklich aktivierter Browserfunktion | 11 Abfragen und 6 Schreibvorschläge in Chrome. Zusätzlich zur Webadresse wurde der direkte Dateistart geprüft. |
| Tastatur in Zeitplan und Ressourcen | 1.572 Fokuspositionen und 96 Öffnungen mit Rückkehr, vorwärts und rückwärts bei 320 und 390 Pixeln |
| Automatisierte Barrierefreiheitsprüfung | 104 Ansichten und Dialogzustände mit axe-core in Chrome bei 1.440 und 390 Pixeln, ohne Befund in den ausgewählten Regeln |
| Externe Ausgabeprüfung | 27 XLSX-Dateien mit 57 Tabellenblättern, 24 HTML-Berichte und acht PDF-Druckausgaben mit 14 Seiten geöffnet und geprüft |

Die 107 Browserprogramme nutzen unter anderem 320, 390, 820, 1.024 und 1.440 Pixel Breite, beide Farbschemata und eine Variante mit 130 Prozent Grundschriftgröße. Die 104 axe-Prüfungen betrachten Regeln aus WCAG 2.0 und 2.1 der Stufen A und AA. Die automatisierten Prüfungen sind keine Zertifizierung. Die kleineren Ansichten verwenden simulierte Abmessungen und in Chrome und WebKit simulierte Touch-Eingabe.

## Fachliche Gegenproben

- **Antrag und Projekt**. Abbruch, Überarbeitung, Freigabe mit Projekterstellung, Bewertung, eigener Budgetvergleich, eigene Felder, Vorlagen und Archiv. Die Wahl der zu simulierenden Anträge lässt die zuvor heruntergeladene Sicherung inhaltlich unverändert.
- **Planung und Team**. Kanban, Terminverschiebung mit Tastatur und Zeiger, blockierte Folgeschritte, Basisplan, Neuberechnung, Personenauswahl und Terminbelegung einschließlich geänderter Entwurfszeiträume.
- **Zusammenarbeit**. Kommentare, Erwähnungen, Aufgaben aus Mindmap und Text, verknüpfte Dokumente sowie Versionen und Downloads. Zwei lokale Fenster wurden in beiden Richtungen geprüft, einschließlich eigenständiger Änderungen, desselben Datensatzes und des unmittelbar anschließenden Exports.
- **Steuerung**. Zeitwerte, Verrechnung, Risiken, Vertriebswerte und Budget. Mit einem unabhängigen Tabellenleser wurden für alle zwölf Beispielprojekte die Ist-Kosten, Einnahmen, Restbudgets und Margen aus den Finanzposten und Zeitbuchungen erneut berechnet. Für die verwendeten Beispieldaten ergaben sich zusammen 2.182.000 € Budget und 1.346.397,50 € Ist-Kosten.
- **Berichte**. Die Programme laden CSV, XLSX, JSON, Kalendereinträge und HTML-Dateien tatsächlich herunter und lesen die Ergebnisse wieder ein. Die acht PDF-Dateien stammen aus dem Drucklayout in Chrome. Für die externe Gegenprobe wurden die Wortpositionen gegen die Seitenränder und die Tabelleninhalte gegen den extrahierten PDF-Text geprüft.
- **Abbruch**. In Chrome beendete `Page.crash` den Tabrenderer. Der gespeicherte Projekttitel, ein bereits in IndexedDB bestätigter Entwurf mit Checkliste und eine laufende Stoppuhr waren danach wieder verfügbar. In WebKit und Firefox wurden die Tabs geschlossen und neu geöffnet. Ein gesonderter Test beendet alle drei Browser regulär, startet sie mit demselben Testprofil neu und vergleicht den JSON-Bestand samt zuvor geändertem Projekt und der lokal gemerkten Ansicht.
- **Dienst**. Ein eigener temporärer SQLite-Bestand wurde mit individuellen Zugängen, Rollenprüfung, konkurrierenden Änderungen, Versionssicherung, Neustart, Zugriffsende und OData-Abrufen geprüft.
- **WebMCP**. Der Chrome-Test ruft die native API mit `--enable-features=WebMCP` auf. Standardmäßig ist nichts registriert. Geprüft wurden echte Werkzeugaufrufe, Ablehnung, Zustimmung, veraltete Eintragsversion, eine zwischenzeitliche Änderung aus einem zweiten Fenster, Eingabefehler, Stopp, Bereichswechsel und Neuladen. Nach dem vollständigen Neustart lagen null statt elf zuvor freigegebener Leseaktionen vor. Die separate lokale Vorschau funktionierte auch im eingebetteten Orca-Browser.

## Kennwortschutz

Zwölf der Programme je Browser prüfen den Kennwortschutz und die verschlüsselten Sicherungen. Dazu lesen sie localStorage, sessionStorage und die ganze Datenbank aus und suchen nach einem Wort, das in jedem Inhaltstyp steckt. In der Schlussprüfung wurden auch die Profilordner der Browser auf der Festplatte durchsucht.

- **Ohne Kennwort**. Die Datenbank behält ihre Version und ihre vier Speicher, eigene Ansichten bleiben in localStorage, und es entsteht kein zusätzlicher Eintrag.
- **Ersatzschlüssel**. Bis zur Bestätigung bleibt der Inhalt aller Speicher Zeichen für Zeichen gleich, auch nach Escape und nach dem Neuladen. Wer den Schlüssel nicht gespeichert hat, wird vor dem Umschreiben gefragt. Nach einem Abbruch und nach einem Fehler beim Umschreiben meldet die App, dass der gezeigte Schlüssel nicht gilt. War ein anderes Fenster schneller, bleibt dieser Satz stehen. Bei beschädigten Einträgen kommt die Rückfrage danach, und es bleibt bei demselben Schlüssel.
- **Sperren**. Der Server hält seine Antwort zurück, bis das Skript im gesperrten Fenster nichts mehr tut. Gesperrt wird während der Rechnung, vor der Bestätigung, unmittelbar vor dem Umschreiben und während der Prüfung beim Aufheben. In allen vier Fällen bleibt der Bestand unverändert, der bisherige Ersatzschlüssel öffnet ihn, und die Seite ist ausgeblendet, noch bevor der Server antwortet. Kommt gar keine Antwort, vergisst die Seite nach drei Sekunden den Schlüssel, leert sich und bietet das Neuladen an. Wird ein Speichervorgang erst danach fertig, bleibt er trotzdem verschlüsselt. Eine offene Eingabe bleibt als verschlüsselter Entwurf erhalten.
- **Dialoge**. Während der Rechnung sind alle Felder gesperrt, der Fokus steht auf dem Dialog, und die Tabulatortaste führt zuerst zum Knopf, der ihn schließt. Wer direkt nach dem Absenden noch als Empfänger entfernt wird, bekommt keine Datei. Eine abgebrochene Dateiauswahl lässt den Dialog samt Eingaben offen. Das Ereignis dazu löst der Test selbst aus. Nur in Chrome wurde zusätzlich eine echte Dateiauswahl abgebrochen.
- **Eigene Ansichten**. Beim ersten Einrichten ziehen sie in derselben Transaktion in die Datenbank um. Der Test hält die Umstellung genau davor an, startet oder entsperrt ein zweites Fenster und lässt sie dann weiterlaufen. In der ersten Fassung des Schutzes gingen die Ansichten dabei verloren. Reste eines alten Fensters werden einmal übernommen und dann gelöscht.
- **Voller Speicher**. Bei randvollem localStorage gelingen Einrichten, dreimaliges Entsperren und das Speichern einer Ansicht. Ist in der Datenbank kein Platz für Eingaben aus dem Notspeicher, bleiben sie dort stehen, und die App meldet es.
- **Mehrere Fenster**. Ein Fenster, das eine Umstellung verpasst hat, speichert nichts mehr, warnt vor dem Verlassen mit ungesicherter Eingabe und wird mitgesperrt. Auch ein Fenster, das wegen einer Störung im Notspeicher läuft, speichert dann nichts mehr und wird mitgesperrt. Läuft ein Fenster nur im Arbeitsspeicher, behält es beim Sperren seine Eingaben. Zwei Fenster übernehmen den Notspeicher zusammen nur einmal. Was ein anderes Fenster währenddessen dort noch speichert, bleibt erhalten und wird gemeldet. Die Rückfrage vor dem endgültigen Löschen nennt noch entsperrte Fenster, und die Sicherung dort gelingt bis dahin. Danach löscht die App, ohne auf ein solches Fenster zu warten. Nur eine hängende Verbindung zur Datenbank hält sie auf, und das sagt sie. Firefox 162 meldet eine solche Verbindung nicht, wenn zugleich ein anderes Fenster seine freigibt. Nach drei Sekunden ohne Antwort zeigt die App den Hinweis deshalb von selbst, beim Löschen wie beim Umstellen. Der Test unterdrückt die Meldung in jedem Browser.
- **Beschädigte Einträge**. Der Start meldet sie, die Liste kennzeichnet sie. Beim Kennwortwechsel tritt der neueste lesbare frühere Stand an die Stelle des Bereichs. Ohne einen solchen Stand verschwinden auch Kopien, Entwürfe, Kurzbeschreibung und Ansichten. Beschädigte Ansichten werden gemeldet, nicht überschrieben und erst nach Rückfrage entfernt. Der Hinweis auf lesbare Reste verschwindet, sobald der betroffene Bereich gelöscht ist.
- **Abbruch**. Ein Fehler mitten im Umschreiben lässt den alten Stand vollständig. Escape und Schließen beenden die Kennwortrechnung, ohne dass eine Datei entsteht. Läuft das Umschreiben schon, bleibt der Dialog auch nach mehrmaligem Escape offen.

Zusätzlich wurde der Chrome-Prozess unmittelbar, 4 und 9 Sekunden nach dem Einrichten, Ändern und Aufheben hart beendet. In allen neun Läufen waren die Ansichten nach dem Neustart da. Nach dem Einrichten standen ihre Namen bei 0 und 4 Sekunden noch lesbar in der Datei, die Chrome für localStorage führt, bis zum nächsten Entsperren. Seit der Ersatzschlüssel vor dem Umschreiben kommt, wurde Chrome noch sechsmal mitten im Umschreiben oder direkt danach beendet. Der Bestand war jedes Mal vollständig, entweder im alten oder im neuen Zustand. Die veröffentlichte Fassung 1.0.1 lief in Chrome und WebKit in einem zweiten Fenster mit. Was sie nach dem Einrichten noch ablegte, übernahm die neue Fassung beim Umstellen oder beim nächsten Start. Der Umstieg von 1.0.1 wurde am 23. Dezember in Chrome, WebKit und Firefox durchgespielt, per Datei und lokaler Webadresse. Ein Bestand aus 1.0.1 war danach unverändert, auch nach Einrichten, Kennwortwechsel und Aufheben. Ein noch offenes Fenster mit 1.0.1 speichert nach dem Einrichten nichts mehr und wird nicht mitgesperrt.

In 80 Versuchen in den drei Browsern kam das Sperren 0 bis 800 Millisekunden nach dem Absenden oder Bestätigen, teils mit einer um 300 Millisekunden verzögerten Serverantwort. Kennwort und Ersatzschlüssel passten danach immer zusammen. Zweimal hatte das Aufheben schon begonnen, bevor das Sperren kam, und wurde zu Ende geführt. In drei weiteren Versuchen je Browser kam das Sperren, als das Umschreiben beim Kennwortwechsel schon lief. Ausgelöst hat es dabei das Fenster selbst, mit wenigen Daten und ohne verzögerten Server. Danach öffneten jedes Mal nur das neue Kennwort und der neue Ersatzschlüssel. In 20 Runden speicherte ein Fenster ohne Pause in den Notspeicher, während ein anderes ihn einarbeitete. Keine bestätigte Eingabe ging verloren.

Eine Ausnahme ist gewollt. Die allererste Fassung des Schutzes wurde nie veröffentlicht. Sie legte eigene Ansichten verschlüsselt unter `pmo-suite:sealed-…` in localStorage ab und kannte den Speicher `views` in der Datenbank nicht. Die App übernimmt diese Ansichten nicht. In einem Browserprofil, in dem jene Fassung ausprobiert wurde, öffnen sich die Bereiche, aber die alten Ansichten fehlen, und neue liegen bis zum nächsten Kennwortwechsel lesbar in localStorage. Wer ein solches Profil weiter nutzen will, erstellt eine Sicherung je Bereich, löscht die Browserdaten der Seite und liest die Sicherungen wieder ein.

Nicht geprüft sind ein Stromausfall während der Umstellung, Safari auf einem iPhone und eine unabhängige Begutachtung der Verschlüsselung.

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
