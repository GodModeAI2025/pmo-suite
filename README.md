# PMO Suite

Plane Vorhaben, entscheide über Projektanträge und vergleiche Termine, Arbeitsaufwand und Kosten. Der Einstieg ist eine einzelne deutschsprachige HTML-Datei. Sie enthält Oberfläche, Symbole, Schrift, Importfunktionen und Beispieldaten.

[Quellcode auf GitHub](https://github.com/GodModeAI2025/pmo-suite) · Das GitHub-Symbol in der App öffnet dieselbe Adresse in einem neuen Tab. Deine Projektbestände liegen nicht dort, sondern in deinem Browser.

## Sofort ausprobieren

1. Lade [index.html](./index.html) als Datei herunter und öffne sie im Browser. JavaScript muss aktiv sein.
2. Im **Beispielbereich** siehst du zwölf fiktive Projekte in drei Portfolios. Wähle **Anträge → Budget simulieren** und ändere die Auswahl. Der zusätzliche Bedarf und der verbleibende Rahmen ändern sich sofort. Die Projektanträge bleiben erhalten.
3. Über den Bereichsnamen oben in der Seitenleiste legst du einen leeren Bereich für deine eigenen Daten an.
4. Wähle regelmäßig **Einstellungen → Sicherung herunterladen** und verwahre die JSON-Datei geschützt, oder nimm **Verschlüsselt sichern**. Beim Wechsel zu einer anderen Adresse oder einem neuen Browser öffnest du die Sicherung dort als Kopie.

Die App startet ohne Anmeldung. Die lokale Arbeit braucht nach dem Herunterladen keine Verbindung. Die HTML-Datei enthält das Programm. Deine Änderungen speichert der Browser getrennt davon. Wer nur die HTML-Datei kopiert, nimmt seine Projektdaten daher nicht mit.

## Welchen Arbeitsweg brauchst du?

| Ziel | Einstieg |
| --- | --- |
| Anträge bewerten, Vorlagen nutzen und Verantwortliche festlegen | [Portfolio und Planung](docs/Handbuch.md#vom-antrag-zum-projekt) |
| Meilensteine, Abhängigkeiten, Auslastung und Engpässe prüfen | [Zeitplan und Ressourcen](docs/Handbuch.md#termine-und-kapazität) |
| Finanzplanung, Ist-Kosten und Vertriebschancen gegenüberstellen | [Kennzahlen](docs/Handbuch.md#zahlen-nachvollziehen) |
| Daten aus anderen Anwendungen übernehmen und Berichte weitergeben | [Import und Export](docs/Handbuch.md#daten-übernehmen-und-weitergeben) |
| Nach einem Abbruch weiterarbeiten | [Wiederherstellung](docs/Handbuch.md#wiederherstellung) |
| Mit einem Assistenten fragen oder Änderungen vorschlagen | [WebMCP](docs/WebMCP.md) |
| Mehrere Personen an einem Bestand arbeiten lassen | [Optionaler Teamdienst](docs/Teamdienst.md) |
| Kalender und Nachrichten aus Outlook verwenden oder Daten in Excel und Power BI auswerten | [Schnittstellen](docs/Verbindungen.md) |
| Bereitstellung, Nachweise und Grenzen einordnen | [Prüfung](docs/Pruefung.md) und [Lizenzen](THIRD_PARTY_NOTICES.md) |

## WebMCP in Kürze

Ein kompatibler Assistent kann die von der geöffneten Seite angebotenen Werkzeuge nutzen. Unter **WebMCP** sind die Abfragen und Änderungen anfangs ausgeschaltet. Probiere dort **Vorschau** aus. Diese Funktion braucht keine Browsererweiterung und speichert nichts. Gib für echte Aufrufe nur einem vertrauenswürdigen Assistenten Zugriff.

Eine passende Frage lautet „Welche Projekte sind kritisch, welche Meilensteine sind überfällig und welches Teammitglied hat nächste Woche noch Zeit?“ Für jeden Schreibvorschlag zeigt die App den Inhalt und fragt einzeln nach. Die Freigabe endet beim Neuladen oder Wechsel des Arbeitsbereichs.

## Betriebsarten und Daten

- **Lokale Einzeldatei** mit IndexedDB und Sicherungen auf dem eigenen Gerät. Unter **Hilfe und Browsertest** kannst du die Möglichkeiten deines Browsers prüfen.
- **Statische Website** mit derselben HTML-Datei. Für die optionale Microsoft-Anmeldung muss `ms-auth.html` danebenliegen. Eine eigene HTTPS-Adresse oder localhost ist für Integrationen zu bevorzugen.
- **Gemeinsamer Bestand** über den optionalen Node-Dienst mit SQLite. Ein Teamzugang darf alle Daten dieses Bereichs lesen. Rechte begrenzen Änderungen und bestimmte Ausgaben. Es gibt keine getrennten Leserechte pro Projekt.

Ohne weitere Einstellung enthalten Projektbestände, Dateien, frühere Fassungen und Sicherungen Klartext. Unter **Einstellungen → Kennwortschutz** kannst du die lokalen Bestände mit AES-256-GCM und einem zufälligen Schlüssel verschlüsseln. Ihn öffnen dein Kennwort (per Argon2id) oder der Ersatzschlüssel. Der Schutz ist freiwillig und ausgeschaltet. Umgeschrieben wird erst, nachdem du den angezeigten Ersatzschlüssel bestätigt hast. Wer Kennwort und Ersatzschlüssel verliert, verliert die Daten. Verschlüsselte Sicherungen nutzen das offene Format [age](https://age-encryption.org) mit einem Kennwort oder mit hybriden Empfängerschlüsseln aus ML-KEM-768 und X25519.

Andere Seiten desselben Webursprungs können grundsätzlich denselben Browserspeicher erreichen. Verwende für vertrauliche Bestände einen eigenen Ursprung, ein eigenes Browserprofil und geschützte Sicherungen. Eine öffentliche Projektseite stellt keinen Teamdienst bereit.

## Entwicklung

Für den Bau und die Tests empfehlen wir Node.js 24 und npm. Das Öffnen der fertigen HTML-Datei erfordert weder Node.js noch npm.

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run preview
```

Öffne anschließend [die lokale Vorschau](http://127.0.0.1:4587/). Mit `PORT` lässt sich ein anderer Port wählen. `npm run build` erzeugt `index.html`, `ms-auth.html`, `THIRD_PARTY_NOTICES.md` und das [WebMCP-Schema](docs/webmcp-tools.json) neu. `npm run check` vergleicht alle vier Ausgaben mit dem Quellstand. Die Quellen liegen in `src/`, der optionale Dienst in `server/`, die Bauprogramme in `tools/` und die wiederholbaren Prüfungen in `tests/`.

```sh
npx playwright install webkit firefox
npm run qa -- --full
npm run qa:restart
```

Die Browserprüfung benötigt außerdem Google Chrome. Mit `CHROME` lässt sich der Pfad zur ausführbaren Datei setzen. Die Tests starten eigene Profile und arbeiten mit erfundenen Daten. `QA_DIR` legt einen optionalen Zielordner für lokale Nachweise fest. Keine Zugangsdaten eintragen und keine Echtdaten in das Quellpaket übernehmen.
