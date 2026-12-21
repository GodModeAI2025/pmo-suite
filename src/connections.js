import { outlookInfo, outlookTask, outlookDate } from './outlook.js'
import { PublicClientApplication, BrowserCacheLocation } from '@azure/msal-browser'
import { today, addDays, fmtDay, allowed, find, assert, safeUrl } from './core.js'
import { $, $$, btn, esc, header, chip, note, table, circle, empty, projectName, link } from './ui.js'
import { input, textArea, bool, newRow } from './forms.js'
import { eventPreview, mailPreview, chooseImport, importButton, csvTemplate } from './importer.js'
import { eventFile, agendaLines } from './calendar-io.js'
import { download } from './files.js'
import { TeamConnection } from './store.js'
import { scopeProjects } from './metrics.js'

const msUrl = () => new URL('ms-auth.html', location.href).href
const hostCompatible = () => /^https?:$/.test(location.protocol) && window.isSecureContext
const msItems = {
  mail: {
    scope: 'Mail.ReadBasic',
    title: 'Outlook-Posteingang',
    info: 'Betreff, Nachrichtenkennung und Datum der letzten 30 E-Mails. Kein Nachrichtentext.',
  },
  calendar: {
    scope: 'Calendars.ReadBasic',
    title: 'Outlook-Kalender',
    info: 'Termine der nächsten 90 Tage, höchstens 250 Einträge.',
  },
  files: {
    scope: 'Files.Read',
    title: 'OneDrive',
    info: 'Dateinamen und Links in deinem OneDrive. Dokumente werden als Link verknüpft.',
  },
}
export function connectionPage(c) {
  const can = (t) => allowed(c.rights, t)
  const item = (icon, tint, title, text, controls, extra = '') =>
    `<section class="card info-card">${circle(icon, tint, 21)}<h2>${esc(title)}</h2><p>${text}</p>${extra}<div class="actions">${controls || '<small class="muted">Für deine Rolle gesperrt</small>'}</div></section>`
  return (
    header(
      'Verbindungen',
      btn('help', 'Browsertest', 'MonitorCheck'),
      'Dateien vor Ort verarbeiten oder Dienste gezielt verbinden'
    ) +
    `<div class="columns integrations">${item('Users', 'violet', 'Gemeinsamer Bereich', 'Arbeite mit mehreren Personen und eigenen Rollen. Der optionale Teamdienst speichert einen gemeinsamen Bestand in SQLite. Verbundene Fenster gleichen Änderungen regelmäßig ab.', c.team ? btn('disconnect', 'Teamdienst trennen', 'CloudOff') : btn('team', 'Teamdienst verbinden', 'Cloud', '', 'primary'), c.team ? chip('Verbunden · ' + c.team.role, 'green', true) : '')}
 ${item('CalendarDays', 'orange', 'Kalenderdateien', 'Lies ICS-Termine als Belegung in einen persönlichen Kalender ein oder übernimm Projekttermine als ganztägige Einträge in andere Kalender.', (can('absences') ? btn('importAgenda', 'ICS einlesen', 'FileInput') : '') + (can('export') ? btn('allEvents', 'Aufgaben als ICS', 'Download') : ''))}
 ${item('Mail', 'blue', 'E-Mail und Protokoll', 'Verwandle eine EML-Datei aus deinem Postfach oder Stichpunkte eines Gesprächs in Aufgaben. Du entscheidest vor der Übernahme, welche Daten ins Projekt kommen.', can('tasks') ? btn('loadEml', 'EML öffnen', 'MailOpen') + btn('assistant', 'Text auswerten', 'ListChecks') + btn('outlookInfo', 'Outlook-Add-In', 'PanelLeft') : '')}
 ${item('PanelsTopLeft', 'teal', 'Microsoft 365', 'Lies nach Anmeldung mit deiner eigenen Entra-App E-Mail-Betreffzeilen, Kalendertermine oder OneDrive-Links über Microsoft Graph. SharePoint-Links lassen sich direkt im Projekt ablegen.', (can('plan') ? btn('ms', 'Postfach', 'Inbox', 'mail') : '') + (can('absences') ? btn('ms', 'Termine', 'CalendarDays', 'calendar') : '') + (can('files') ? btn('ms', 'Dateien', 'FolderOpen', 'files') + btn('new', 'Link ablegen', 'Link', 'files') : ''), hostCompatible() ? chip('Anmeldung pro Abruf', 'slate') : note('Microsoft-Anmeldung benötigt eine HTTPS-Website oder localhost mit Anmeldeseite. Lokale Dateien lassen sich ohne Anmeldung einlesen.'))}
 ${item('MessagesSquare', 'indigo', 'Teams und E-Mail', 'Öffne eine Aufgabe und wähle „Teilen“. Prüfe den Text und öffne ihn als Entwurf in Teams oder über dein E-Mail-Programm.', btn('page', 'Zu den Aufgaben', 'ArrowRight', 'tasks'))}
 ${item('ChartColumnBig', 'amber', 'Excel und Power BI', 'Excel enthält Projekte, Aufgaben, Zeitbuchungen, Finanzen, Risiken und Entscheidungen für das ausgewählte Portfolio. Alternativ stellt der Teamdienst eine OData-Schnittstelle bereit.', can('export') ? btn('export', 'Excel-Datei', 'Sheet', 'all') + btn('odata', 'OData einrichten', 'Cable') : '')}
 ${item('FileSpreadsheet', 'green', 'CSV-Import', 'Neue Projekte oder Aufgaben mit einer Vorlage aus deiner Tabellenkalkulation anlegen. Speichere die Datei als UTF-8. Die Spaltenüberschriften müssen mit der Vorlage übereinstimmen.', (can('structure') ? btn('loadCsv', 'Projekte einlesen', 'Upload', 'projects') + btn('template', 'Projektvorlage', 'FileDown', 'projects') : '') + (can('plan') ? btn('loadCsv', 'Aufgaben einlesen', 'Upload', 'tasks') + btn('template', 'Aufgabenvorlage', 'FileDown', 'tasks') : ''))}
 ${item('Sparkles', 'violet', 'WebMCP', 'Mache Kennzahlen und ausgewählte Arbeitsschritte für kompatible Assistenten im Browser verfügbar. Änderungen erfordern deine Bestätigung.', btn('page', 'WebMCP öffnen', 'ArrowRight', 'webmcp'))}</div>`
  )
}
function msSetup(c, kind) {
  const info = msItems[kind]
  const url = hostCompatible() ? msUrl() : 'https://dein-pmo.example/ms-auth.html'
  const detail =
    note(
      'Benötigt eine eigene Registrierung als Single-Page-Anwendung in Microsoft Entra und die App-Dateien index.html und ms-auth.html auf derselben Website. Verwende nur eine dir bekannte Anwendungs-ID.'
    ) +
    `<p>Weiterleitungs-URI</p><pre>${esc(url)}</pre>
 <p>${esc(info.info)} Erforderliche Leseberechtigung · <code>${esc(info.scope)}</code></p>` +
    link(
      'https://learn.microsoft.com/de-de/entra/identity-platform/quickstart-register-app',
      'Registrierung bei Microsoft erklären lassen'
    ) +
    '<form id="msForm" autocomplete="off"><div class="fields">' +
    input('client', 'Anwendungs-ID der eigenen App', '', {
      required: true,
      wide: true,
      hint: 'Application (client) ID',
      maxlength: 36,
    }) +
    input('tenant', 'Mandanten-ID oder organizations', 'organizations', {
      required: true,
      wide: true,
      maxlength: 40,
    }) +
    bool('ok', 'Für diesen Abruf bei Microsoft anmelden und nur die oben genannten Daten laden.', false) +
    '</div><p id="msHint" role="status"></p></form>'
  c.modal(
    info.title,
    hostCompatible()
      ? detail
      : note(
          'Die Anmeldung funktioniert nur über HTTPS oder localhost. Öffne die dort bereitgestellte PMO Suite mit der zugehörigen ms-auth.html. Alternativ kannst du hier die lokale Datei verwenden.',
          'warn'
        ),
    hostCompatible()
      ? importButton('msForm', 'Anmelden und laden', 'LogIn')
      : btn('close', 'Schließen') +
          (kind === 'calendar'
            ? btn('importAgenda', 'ICS einlesen', 'FileInput')
            : kind === 'mail'
              ? btn('loadEml', 'EML öffnen', 'MailOpen')
              : btn('new', 'Dateilink', 'Link', 'files'))
  )
  if (!hostCompatible()) return
  const form = $('#msForm'),
    el = $('#msHint'),
    submit = $('[form="msForm"]')
  let closed = false
  const ctl = new AbortController()
  c.onLeave = () => {
    closed = true
    ctl.abort()
  }
  c.submit = async () => {
    const id = form.elements.client.value.trim(),
      tenant = form.elements.tenant.value.trim()
    const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i
    assert(
      uuid.test(id) && (uuid.test(tenant) || ['organizations', 'common', 'consumers'].includes(tenant)),
      'Bitte eine gültige Anwendungs-ID und Mandanten-ID eingeben.'
    )
    assert(form.elements.ok.checked, 'Bitte bestätige den einzelnen Abruf.')
    submit.disabled = true
    let app
    try {
      el.textContent = 'Anmeldung vorbereiten …'
      app = new PublicClientApplication({
        auth: {
          clientId: id,
          authority: 'https://login.microsoftonline.com/' + tenant,
          redirectUri: msUrl(),
        },
        cache: { cacheLocation: BrowserCacheLocation.MemoryStorage },
        system: { allowPlatformBroker: false },
      })
      await app.initialize()
      if (closed) return
      el.textContent = 'Anmeldung im Microsoft-Fenster abschließen …'
      const auth = await app.loginPopup({
        scopes: [info.scope],
        prompt: 'select_account',
        redirectUri: msUrl(),
      })
      if (closed) return
      el.textContent = 'Einträge laden …'
      const graph = async (path) => {
        const response = await fetch('https://graph.microsoft.com/v1.0/me/' + path, {
          headers: { Authorization: 'Bearer ' + auth.accessToken, Prefer: 'outlook.timezone="UTC"' },
          cache: 'no-store',
          redirect: 'error',
          signal: ctl.signal,
          credentials: 'omit',
        })
        assert(response.ok, 'Abruf fehlgeschlagen.')
        return response.json()
      }
      if (kind === 'mail') {
        const data = await graph(
          'mailFolders/inbox/messages?$top=30&$select=subject,receivedDateTime,internetMessageId&$orderby=receivedDateTime%20desc'
        )
        if (closed) return
        c.modal(
          'Betreff auswählen',
          data.value.length
            ? table(
                ['Empfangen', 'Betreff', ''],
                data.value.map((x, i) => [
                  esc(new Date(x.receivedDateTime).toLocaleDateString('de-DE')),
                  esc(x.subject),
                  btn('useMail', 'Aufgabe', 'ListPlus', String(i), 'small'),
                ]),
                'Outlook-E-Mails'
              )
            : empty('Keine Nachrichten'),
          btn('close', 'Schließen')
        )
        c.mail = data.value
      } else if (kind === 'calendar') {
        const begin = today(),
          end = addDays(begin, 90)
        const data = await graph(
          'calendarView?startDateTime=' +
            begin +
            'T00:00:00Z&endDateTime=' +
            end +
            'T00:00:00Z&$top=250&$select=subject,start,end,isAllDay,isCancelled,iCalUId,showAs'
        )
        if (closed) return
        const rows = [],
          issues = []
        if (data['@odata.nextLink']) issues.push('Nur die ersten 250 Ergebnisse geladen.')
        for (const x of data.value) {
          if (x.isCancelled || x.showAs === 'free') continue
          try {
            assert(x.iCalUId, 'Kalenderkennung fehlt.')
            const time = (v) =>
              x.isAllDay ? v.dateTime.slice(0, 10) : new Date(v.dateTime.slice(0, 19) + 'Z')
            rows.push(...agendaLines(x.subject, 'ics/' + x.iCalUId, time(x.start), time(x.end), x.isAllDay))
          } catch (e) {
            issues.push(e.message)
          }
        }
        eventPreview(c, { rows, issues }, 'Outlook-Termine übernehmen')
      } else {
        const list = async (item) =>
          graph(
            'drive/' +
              (item ? 'items/' + encodeURIComponent(item) : 'root') +
              '/children?$top=200&$select=name,folder,id,webUrl'
          )
        const data = await list()
        if (closed) return
        // Transfer the active request lifetime to the file picker before closing the login form.
        c.onLeave = null
        c.modal('OneDrive auswählen', '<div id="folderList"></div>', btn('close', 'Schließen'))
        c.onLeave = () => {
          closed = true
          ctl.abort()
          c.openFolder = null
          c.driveFiles = null
        }
        function draw(d) {
          c.driveFiles = d.value
          $('#folderList').innerHTML =
            btn('msFolder', 'Stammordner', 'FolderRoot', '', 'small') +
            (d['@odata.nextLink'] ? note('Die ersten 200 Einträge werden angezeigt.') : '') +
            (d.value.length
              ? table(
                  ['Name', ''],
                  d.value.map((x, i) => [
                    esc(x.name),
                    x.folder
                      ? btn('msFolder', 'Öffnen', 'Folder', String(i), 'small')
                      : btn('useLink', 'Verknüpfen', 'Link', String(i), 'small'),
                  ]),
                  'OneDrive-Dokumente'
                )
              : empty('Leerer Ordner'))
        }
        draw(data)
        let request = 0
        c.openFolder = async (i) => {
          const n = ++request
          try {
            const next = await list(i ? c.driveFiles[Number(i)].id : '')
            if (!closed && n === request) draw(next)
          } catch {
            if (!closed && n === request)
              throw new Error(
                'Der Ordner konnte nicht geladen werden. Melde dich gegebenenfalls nochmals an.'
              )
          }
        }
      }
    } catch {
      if (!closed) {
        el.textContent = ''
        throw new Error(
          'Anmeldung oder Abruf abgebrochen. Prüfe Pop-up-Freigabe, Weiterleitungsadresse, Mandant und Berechtigungen.'
        )
      }
    } finally {
      submit.disabled = false
      try {
        await app?.clearCache()
      } catch {}
    }
  }
}

function sharing(c, id) {
  const t = find(c.s, 'tasks', id)
  assert(t && allowed(c.rights, 'export'), 'Keine Berechtigung zum Teilen.')
  const text = projectName(c.s, t.project) + ' · ' + t.title + '\nFällig am ' + fmtDay(t.end)
  c.modal(
    'Aufgabe teilen',
    note(
      'Prüfe den Inhalt vor der Übergabe. Beim Öffnen von Teams erhält Microsoft die Adresse und den Nachrichtentext als Teil der URL. Erst im Zielprogramm wird gesendet.'
    ) +
      `<form id="share">
 ${input('recipient', 'Empfänger', find(c.s, 'people', t.person)?.email || '', { type: 'email', wide: true, required: true, maxlength: 254 })}
 ${textArea('message', 'Text', text, { required: true, rows: 4, maxlength: 800 })}
 <div class="actions">${btn('copyMessage', 'Kopieren', 'Copy')}<button class="btn" type="submit" value="mail">E-Mail-Entwurf</button><button class="btn primary" type="submit" value="teams">Teams-Entwurf</button></div></form>`,
    btn('close', 'Schließen')
  )
  c.submit = (e) => {
    const form = $('#share')
    const recipient = encodeURIComponent(form.elements.recipient.value)
    const message = encodeURIComponent(form.elements.message.value)
    if (e.submitter?.value === 'teams')
      window.open(
        'https://teams.microsoft.com/l/chat/0/0?users=' + recipient + '&message=' + message,
        '_blank',
        'noopener,noreferrer'
      )
    else
      location.href = 'mailto:' + recipient + '?subject=' + encodeURIComponent(t.title) + '&body=' + message
  }
}
function connect(c) {
  const url = /^https?:$/.test(location.protocol) ? location.origin : 'http://127.0.0.1:4492'
  c.modal(
    'Teamdienst verbinden',
    note(
      'Der Teamdienst hat einen eigenen Datenbestand. Deine lokalen Daten bleiben in diesem Browser. Alle Personen mit einem App-Zugang können den gesamten Team-Bereich lesen. Die Rolle steuert Änderungen und die angebotenen Exporte.'
    ) +
      `<form id="teamForm" autocomplete="off"><div class="fields">
 ${input('server', 'Vertrauenswürdige Serveradresse', url, { type: 'url', required: true, wide: true, hint: 'https://pmo.example' })}
 ${input('key', 'Persönlicher Zugangscode', '', { type: 'password', wide: true, required: true, attr: 'autocomplete="off"' })}</div>
 <p>Der Code geht ausschließlich an den angegebenen Server. Die App hält ihn für diese Verbindung im Arbeitsspeicher. Ein Neuladen trennt den Bereich.</p><details><summary>Eigenen Dienst einrichten</summary>
 <p>Im Quellpaket mit Node.js 24 einmalig initialisieren und lokal starten. Der erste Befehl erzeugt einen Leitungscode. Für produktive Daten eine eigene HTTPS-Adresse verwenden.</p><pre>node server/team.mjs init
node server/team.mjs serve</pre></details></form>`,
    importButton('teamForm', 'Verbinden', 'Cloud')
  )
  const form = $('#teamForm')
  c.submit = async () => {
    const connection = new TeamConnection(form.elements.server.value.trim(), form.elements.key.value.trim())
    if (
      !(await c.confirm(
        'Verbindung herstellen?',
        note(
          'Zugangscode an ' + esc(connection.base) + ' übermitteln und den dortigen Team-Bereich öffnen?',
          'warn'
        ),
        'Verbinden'
      ))
    )
      return
    const area = await connection.read()
    if (!form.isConnected) {
      connection.close()
      return
    }
    c.switchArea(area, connection)
  }
}
export const connectionActions = {
  outlookInfo,
  outlookTask: (c) => outlookTask(c, false),
  outlookBody: (c) => outlookTask(c, true),
  outlookDate,
  team: connect,
  disconnect: (c) => c.leaveTeam(),
  odata: (c) =>
    c.modal(
      'Berichte mit OData',
      `<p>Verwende den OData-Feed des eigenen Teamdienstes in Power BI oder Excel. Richte hierfür einen eigenen Zugang mit der Rolle „Bericht“ ein.</p>
 <pre>node server/team.mjs invite --role Bericht --name Reporting</pre>
 <p>Als Quelle den OData-Feed eintragen. Verwende Basisauthentifizierung mit Benutzername „Bericht“ und dem Zugangscode als Kennwort. Der Feed ist schreibgeschützt. Für den Netzwerkbetrieb HTTPS verwenden.</p><pre>${esc(c.team?.base || 'http://127.0.0.1:4492')}/odata/</pre>
 <p>Der Dienst stellt einfache Tabellen bereit. Spezielle Power-Query-Operationen lokal in Excel oder Power BI ausführen.</p>`,
      btn('close', 'Schließen')
    ),
  ms: msSetup,
  useMail: (c, i) => {
    const x = c.mail[+i]
    mailPreview(c, { subject: x.subject || 'Neue Aufgabe', message: x.internetMessageId })
  },
  msFolder: (c, i) => c.openFolder(i),
  useLink: (c, i) => {
    const x = c.driveFiles[+i]
    newRow(c, 'files', { title: x.name.slice(0, 180), url: safeUrl(x.webUrl) })
  },
  shareTask: sharing,
  copyMessage: async (c) => {
    const text = $('#share').elements.message
    try {
      await navigator.clipboard.writeText(text.value)
      c.toast('Text kopiert')
    } catch {
      text.select()
      throw new Error('Text markiert. Nutze den Kopierbefehl deines Browsers.')
    }
  },
  loadEml: (c) => chooseImport(c, 'eml'),
  importAgenda: (c) => chooseImport(c, 'ics'),
  loadCsv: (c, id) => chooseImport(c, id),
  template: (c, id) => csvTemplate(id),
  checkBatch: (c, how) => {
    for (const x of $$('#dialog input[name=selected]')) x.checked = how === 'on'
  },
  oneEvent: (c, id) => {
    const task = find(c.s, 'tasks', id)
    assert(allowed(c.rights, 'export') && task, 'Aufgabenexport gesperrt.')
    download(task.title + '.ics', eventFile(c.s.id, [task]), 'text/calendar;charset=utf-8')
  },
  allEvents: (c) => {
    const projects = scopeProjects(c.s, c.portfolio)
    const tasks = c.s.tasks.filter((t) => projects.some((p) => p.id === t.project) && t.status !== 'done')
    assert(
      tasks.length && allowed(c.rights, 'export'),
      'Es gibt keine offenen Aufgaben für den Kalenderexport.'
    )
    download('PMO-Aufgaben.ics', eventFile(c.s.id, tasks), 'text/calendar;charset=utf-8')
  },
}
