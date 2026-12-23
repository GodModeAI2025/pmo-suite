import { norm, names, accessLabels, allowed, fmtTime, uid, labelOf, assert, contains } from './core.js'
import {
  asOptions,
  blockTitle,
  $,
  $$,
  esc,
  I,
  chip,
  act,
  btn,
  iconBtn,
  card,
  table,
  empty,
  note,
  personOpts,
  keyval,
  projectName,
  historyList,
  header,
  circle,
} from './ui.js'
import { pref, setPref } from './store.js'
import { parseBackup, MAXJSON } from './schema.js'
import { demoState } from './demo.js'
import { resume, input, pick, bool } from './forms.js'
import { fileDialog } from './files.js'
import { importButton } from './importer.js'
import { protectItem } from './protect.js'
import { openSealed } from './sealed-backup.js'
import { lockKind } from './umschlag.js'
import { titles } from './frame.js'
import { defaultDisplay, dashboardChoices, portfolioList } from './dashboard.js'
const close = () => btn('close', 'Schließen')
const modes = { system: 'Wie das Gerät', light: 'Hell', dark: 'Dunkel' }
const heading = {
  metric: 'Datenquelle',
  graph: 'Darstellung',
  months: 'Zeitraum',
  ring: 'Projektstatus',
  lower: 'Detailbereich',
}
const storeText = (c) =>
  c.team
    ? 'Teamdienst'
    : c.repo.kind === 'memory'
      ? 'Nur Arbeitsspeicher'
      : c.repo.kind === 'indexeddb'
        ? 'IndexedDB im Browser' + (c.repo.header ? ', verschlüsselt' : '')
        : 'Lokaler Browserspeicher'
const demoHint =
  'Der Demobereich enthält frei erfundene Beispiele. Für deine Projekte kannst du einen getrennten, leeren Bereich anlegen.'
export function settings(c) {
  const { s, team, rights } = c
  const item = (icon, tint, title, body, controls) =>
    `<section class="card info-card">${circle(icon, tint, 20)}<h2>${esc(title)}</h2>${body}<div class="actions">${controls}</div></section>`
  return (
    header(
      'Einstellungen',
      btn('help', 'Hilfe und Browsertest', 'CircleHelp'),
      'Ansicht, Daten und Berechtigungen'
    ) +
    `<div class="columns integrations">
 ${item(
   'Building2',
   'violet',
   'Arbeitsbereich',
   keyval([
     ['Name', esc(s.name)],
     ['Datenhaltung', storeText(c)],
     ['Stand', fmtTime(s.updated) + ' · v' + s.rev],
     ['Projekte', s.projects.length],
   ]) + (s.demo ? '<p>' + demoHint + '</p>' : ''),
   btn('areas', 'Bereiche verwalten', 'Layers') + btn('portfolios', 'Portfolios', 'Folders')
 )}
 ${item('SlidersHorizontal', 'blue', 'Darstellung', `<p>Farbmodus und Aufbau der Übersicht gelten in diesem Browser.</p><div class="fields">${pick('theme', 'Erscheinungsbild', modes, c.theme, true)}</div>`, btn('custom', 'Dashboard anpassen', 'SlidersHorizontal') + btn('profile', 'Mein Profil', 'UserRound'))}
 ${item(
   'DatabaseBackup',
   'teal',
   'Sichern und wiederherstellen',
   '<p>Eine vollständige JSON-Sicherung enthält auch Dokumente und Zeitbuchungen. Unverschlüsselt kann sie jeder lesen, der die Datei hat. Das Einlesen legt eine eigene Kopie an.</p>' +
     (!team && c.repo.kind === 'indexeddb'
       ? '<p>Vor jedem Speichern werden bis zu zehn frühere Stände im Browser vorgehalten. Bei großen Anhängen kann es weniger geben.</p>'
       : ''),
   (allowed(rights, 'export')
     ? btn('backup', 'Sicherung herunterladen', 'Download') +
       btn('backupLocked', 'Verschlüsselt sichern', 'LockKeyhole')
     : '') +
     btn('restore', 'Sicherung öffnen', 'Upload') +
     btn('ownKey', 'Eigener Schlüssel', 'KeyRound') +
     (!team ? btn('copies', 'Frühere Stände', 'History') + btn('drafts', 'Entwürfe', 'FilePenLine') : '')
 )}
 ${item('ShieldCheck', 'green', 'Rolle und Freigaben', `<p>${team ? esc(team.who) + ' · ' + esc(team.role) + '<br>Jeder App-Zugang hat vollständige Leserechte. Der Dienst prüft jede Änderung.' : 'Lokal verwaltest du den gesamten Bereich selbst. Rollen für gemeinsame Daten vergibt die Administration des optionalen Teamdienstes.'}</p><div class="tags">${rights.map((k) => chip(accessLabels[k], 'slate')).join('') || chip('Nur lesen')}</div>`, btn('page', 'Verbindungen', 'Plug', 'more') + btn('privacy', 'Datenschutz', 'LockKeyhole'))}
 ${!team && c.repo.kind === 'indexeddb' ? item('LockKeyhole', 'violet', 'Kennwortschutz', ...protectItem(c)) : ''}
 </div>${card('Änderungsverlauf', historyList(s.history, 500), btn('licenses', 'Quellen und Lizenzen', 'BookOpen', '', 'small'))}`
  )
}
function cleanDisplay(candidate) {
  const display = { ...defaultDisplay }
  if (!candidate || typeof candidate !== 'object') return display
  for (const [k, values] of Object.entries(dashboardChoices))
    if (typeof candidate[k] === 'string' && Object.hasOwn(values, candidate[k])) display[k] = candidate[k]
  for (const k of ['showRing', 'showLines']) if (typeof candidate[k] === 'boolean') display[k] = candidate[k]
  return display
}
export const displayPrefs = (id) => cleanDisplay(pref('display:' + id, {}))
// Only the layout and portfolio ID are remembered. No report rows or credentials.
// Nach dem Einarbeiten von Resten können es mehr als 20 sein. Alle bleiben sichtbar.
function cleanViews(items) {
  if (!Array.isArray(items)) return []
  return items.filter(
    (v) =>
      v &&
      typeof v.name === 'string' &&
      v.name.length <= 60 &&
      typeof v.portfolio === 'string' &&
      typeof v.id === 'string' &&
      /^view_[a-z0-9]{32}$/.test(v.id)
  )
}
const dashboards = async (c) => cleanViews(c.team ? c.team.views : await c.repo.savedViews(c.s.id))
async function keepDashboards(c, change) {
  if (c.team) c.team.views = change(cleanViews(c.team.views))
  else await c.repo.saveViews(c.s.id, (items) => change(cleanViews(items)))
}
async function dashboardList(c) {
  const rows = await dashboards(c).catch((error) => {
    if (!error.broken) throw error
  })
  if (!rows)
    return note(
      'Die gespeicherten Ansichten dieses Bereichs sind beschädigt. Neue lassen sich erst speichern, wenn du sie über „Kennwort ändern“ in den Einstellungen entfernt hast.',
      'warn',
      'TriangleAlert'
    )
  if (!rows.length) return ''
  return (
    blockTitle('Meine Ansichten') +
    '<div class="list">' +
    rows
      .map((item) => {
        const pf = c.s.portfolios.find((x) => x.id === item.portfolio)
        const exists = !item.portfolio || pf
        const info = pf?.name || (exists ? 'Alle Portfolios' : 'Portfolio nicht mehr vorhanden')
        const text =
          '<span class="line"><strong>' + esc(item.name) + '</strong><small>' + esc(info) + '</small></span>'
        return (
          '<div class="list-item">' +
          (exists ? act('loadView', item.id, text, 'entity', 'Ansicht laden, ' + item.name) : text) +
          iconBtn('deleteView', 'Ansicht löschen, ' + item.name, 'Trash2', item.id, 'danger-text') +
          '</div>'
        )
      })
      .join('') +
    '</div><hr>'
  )
}
async function loadView(c, id) {
  const item = (await dashboards(c)).find((x) => x.id === id)
  assert(
    item && (!item.portfolio || c.s.portfolios.some((x) => x.id === item.portfolio)),
    'Ansicht und Portfolio prüfen.'
  )
  const form = $('#display')
  assignDisplay(form, cleanDisplay(item.display))
  form.elements.scope.value = item.portfolio
  form.elements.saveAs.value = ''
  form.elements.scope.focus()
  $('#loadedView').textContent = '„' + item.name + '“ geladen. Mit „Anwenden“ zur Übersicht wechseln.'
}
async function deleteView(c, id) {
  const item = (await dashboards(c)).find((x) => x.id === id)
  assert(item, 'Die Ansicht wurde bereits gelöscht.')
  if (
    await c.confirm(
      'Ansicht löschen?',
      esc(item.name) + ' wird aus deinen Ansichten entfernt. Die Daten bleiben erhalten.',
      'Löschen',
      true
    )
  ) {
    await keepDashboards(c, (rows) => rows.filter((x) => x.id !== id))
    $('#myDashboards').innerHTML = await dashboardList(c)
    $('#display').elements.scope.focus()
  }
}
function assignDisplay(form, display) {
  for (const [k, v] of Object.entries(display))
    if (typeof v === 'boolean') form.elements[k].checked = v
    else form.elements[k].value = v
}
async function custom(c) {
  const display = c.display,
    list = await dashboardList(c)
  c.modal(
    'Dashboard anpassen',
    `<div id="myDashboards">${list}</div><form id="display"><p class="form-state" id="loadedView" role="status"></p><div class="fields">
 ${pick('scope', 'Portfolio', asOptions(c.s.portfolios, 'Alle Portfolios'), c.portfolio, true)}
 ${Object.entries(dashboardChoices)
   .map(([k, values]) => pick(k, heading[k], values, display[k], k === 'lower'))
   .join('')}
 ${bool('showLines', 'Verlauf anzeigen', display.showLines)}${bool('showRing', 'Projektstatus anzeigen', display.showRing)}
 ${input('saveAs', 'Als neue Ansicht merken (optional)', '', { wide: true, hint: 'z. B. Montagsrunde', maxlength: 60, help: c.team ? 'Deine Ansichten gelten bis zum Trennen der Verbindung.' : 'Der Name, das Portfolio und die Darstellung bleiben in diesem Browser.' })}</div></form>`,
    btn('displayReset', 'Standard', 'RotateCcw', '', 'plain') +
      '<span class="spacer"></span>' +
      importButton('display', 'Anwenden')
  )
  c.submit = async () => {
    const form = $('#display')
    const portfolio = form.elements.scope.value
    assert(
      !portfolio || c.s.portfolios.some((x) => x.id === portfolio),
      'Dieses Portfolio ist nicht mehr verfügbar.'
    )
    const name = form.elements.saveAs.value.trim()
    const changed = {}
    for (const key of Object.keys(defaultDisplay))
      changed[key] = key.startsWith('show') ? form.elements[key].checked : form.elements[key].value
    if (name)
      await keepDashboards(c, (rows) => {
        assert(
          rows.length < 20,
          'Du kannst bis zu 20 Ansichten speichern. Lösche zunächst eine vorhandene Ansicht.'
        )
        assert(
          !rows.some((x) => norm(x.name) === norm(name)),
          'Dieser Name ist bereits vergeben. Wähle einen anderen Namen oder leere das Feld.'
        )
        return [{ name, id: uid('view'), portfolio, display: changed }, ...rows]
      })
    c.display = changed
    c.portfolio = portfolio
    if (!setPref('display:' + c.s.id, c.display)) c.toast('Die Einstellungen gelten nur in diesem Tab.')
    c.go('home')
  }
}
function profile(c) {
  c.modal(
    'Mein Profil',
    (c.team
      ? note('Protokolle im Teamdienst verwenden den hinterlegten Zugang „' + esc(c.team.who) + '“.')
      : '') +
      '<form id="profile">' +
      pick(
        'person',
        'Meine Person im Bereich',
        personOpts(c.s, 'Keine Zuordnung'),
        c.me,
        true,
        false,
        'Vorauswahl für Kommentare, Buchungen und Stoppuhr. Lokal erscheint der Name auch im Änderungsverlauf.'
      ) +
      '</form>',
    (allowed(c.rights, 'people') ? btn('new', 'Person anlegen', 'UserRoundPlus', 'people', 'plain') : '') +
      importButton('profile', 'Speichern')
  )
  c.submit = () => {
    c.me = $('#profile').elements.person.value
    if (!c.team) setPref('person:' + c.s.id, c.me)
    c.close()
    c.render()
    c.toast('Profil aktualisiert')
  }
}
async function areas(c) {
  const list = await c.repo.list()
  c.modal(
    'Arbeitsbereiche',
    note(
      'Lokale Bereiche sind an diesen Browser und diese Adresse gebunden. Regelmäßige Sicherungen schützen vor dem Löschen von Browserdaten.'
    ) +
      `<div class="list">${list
        .map(
          (
            a
          ) => `<div class="list-item">${circle(a.demo ? 'PanelsTopLeft' : 'Building2', a.demo ? 'blue' : 'violet', 17)}
 <div class="line"><strong>${esc(a.name)}</strong><small>${a.broken ? 'Beschädigt, nicht lesbar' : `${a.demo ? 'Demo · ' : ''}${a.count} ${a.count === 1 ? 'Projekt' : 'Projekte'} · ${fmtTime(a.updated)}`} · ${a.id.slice(-5)}</small></div>
 ${a.id === c.s.id ? chip('Aktiv', 'green', true) : a.broken ? '' : btn('switchArea', 'Öffnen', 'ArrowRight', a.id, 'small')}${a.id !== c.s.id && a.id !== c.localArea ? iconBtn('erase', 'Bereich löschen, ' + a.name, 'Trash2', a.id, 'danger-text') : ''}</div>`
        )
        .join('')}</div>
 <div class="actions">${btn('createDemo', 'Neue Demo', 'Sparkles')}${btn('restore', 'Sicherung öffnen', 'Upload')}${!c.team ? btn('team', 'Teamdienst', 'Cloud') : ''}</div>
 <hr><form id="areaForm">${input('area', 'Neuen leeren Bereich anlegen', '', { required: true, maxlength: 90, wide: true, hint: 'Name des Arbeitsbereichs' })}</form>`,
    importButton('areaForm', 'Anlegen', 'Plus')
  )
  c.submit = async () => {
    const name = $('#areaForm').elements.area.value.trim()
    assert(name, 'Bitte einen Namen eingeben.')
    c.switchArea(await c.repo.create(name))
    c.toast('Leerer Arbeitsbereich angelegt')
  }
}
async function copies(c) {
  assert(!c.team, 'Frühere Teamstände über den Server abrufen.')
  const list = await c.repo.copies(c.s.id)
  c.modal(
    'Frühere Stände',
    list.length
      ? note('Öffne eine Kopie als eigenen Bereich. Der aktuelle Stand bleibt erhalten.') +
          table(
            ['Version', 'Gesichert', 'Projekte', ''],
            list.map((r, i) => [
              'v' + r.rev,
              fmtTime(r.updated),
              r.projects.length,
              btn('recover', 'Als Kopie öffnen', 'Copy', String(i), 'small'),
            ]),
            'Frühere Versionen'
          )
      : empty('Keine älteren Stände', 'Nach der nächsten Änderung erscheint deine bisherige Version hier.'),
    close()
  )
  c.archive = list
}
async function recover(c, id) {
  const source = c.archive[Number(id)]
  if (
    await c.confirm(
      'Version ' + source.rev + ' als Kopie öffnen?',
      esc(source.name) + ' · ' + fmtTime(source.updated),
      'Kopie anlegen'
    )
  ) {
    c.switchArea(await c.repo.add({ ...source, name: source.name.slice(0, 66) + ' · Stand ' + source.rev }))
    c.toast('Frühere Version als Kopie geöffnet')
  }
}
async function drafts(c, showEmpty = true) {
  if (c.team) return
  const area = c.s.id,
    list = await c.repo.drafts(area)
  if (c.s.id !== area || (!showEmpty && (!list.length || $('dialog[open]')))) return
  c.modal(
    'Ungespeicherte Entwürfe',
    list.length
      ? note(
          'Nach einem Abbruch bleiben zuletzt gesicherte Eingaben verfügbar. Bei Dokumenten musst du die Datei neu wählen. Die jüngsten Tastendrücke können fehlen.'
        ) +
          '<div class="list">' +
          list
            .map(
              (d, i) =>
                `<div class="list-item"><div class="line"><strong>${esc(names[d.table])} · ${esc(d.values.find(([k]) => ['title', 'name', 'note', 'body'].includes(k))?.[1].slice(0, 80) || 'Ohne Titel')}</strong><small>${fmtTime(d.at)}</small></div>${btn('resume', 'Öffnen', 'FilePenLine', String(i), 'small')}${iconBtn('clearDraft', 'Entwurf verwerfen, ' + (i + 1), 'Trash2', String(i), 'danger-text')}</div>`
            )
            .join('') +
          '</div>'
      : empty(
          'Keine offenen Entwürfe',
          'Formulare mit ungespeicherten Eingaben können hier wieder geöffnet werden.'
        ),
    close()
  )
  c.drafts = list
}
export function restore(c) {
  fileDialog('.json,.age,application/json', (file) =>
    c.guard(async () => {
      // The encrypted form is slightly larger than its content, which parseBackup checks again.
      assert(file.size <= MAXJSON * 1.01, 'Die Sicherung ist größer als 42 MiB.')
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (lockKind(bytes)) openSealed(c, bytes, (text) => restoreText(c, text))
      else await restoreText(c, new TextDecoder().decode(bytes))
    })
  )
}
async function restoreText(c, text) {
  const s = parseBackup(text)
  if (
    await c.confirm(
      'Sicherung als Kopie öffnen?',
      keyval([
        ['Bereich', esc(s.name)],
        ['Projekte', s.projects.length],
        ['Aufgaben', s.tasks.length],
        ['Stand', fmtTime(s.updated)],
      ]) +
        note(
          'Die Daten bleiben im Browser. Dokumente aus unbekannten Quellen bitte vor dem Öffnen prüfen. Wiederhergestellte Stoppuhren laufen weiter.'
        ),
      'Als Kopie öffnen'
    )
  ) {
    c.switchArea(await c.repo.add(s))
    c.toast('Sicherung als eigener Bereich geöffnet')
  }
}
function privacy(c) {
  c.modal(
    'Daten und Datenschutz',
    `<h3>Lokaler Betrieb</h3><p>Arbeitsbereiche, Versionen und Entwürfe liegen im Browserprofil. ${c.repo.header ? 'Sie sind mit deinem Kennwort verschlüsselt. Lesbar bleiben Farbmodus, Aufbau der Übersicht, zufällige Kennungen von Bereichen und gewählter Person, Versionsnummern sowie Zahl und Größe der Einträge.' : 'Sie sind nicht verschlüsselt. Jeder mit Zugriff auf dasselbe Profil kann sie einsehen, auch andere Seiten desselben Ursprungs. In den Einstellungen kannst du einen Kennwortschutz einrichten.'} Verwende für vertrauliche Bestände einen eigenen Ursprung, ein separates Profil und eine geschützte Sicherung.</p>
 <p>Die HTML-Datei enthält die App. Nach einem Umzug, beim Wechsel der Website oder in einem neuen Browser öffnest du deine Daten über die JSON-Sicherung. Privates Surfen und Speicherbereinigung können lokale Daten entfernen.</p>
 <h3>Externe Dienste</h3><p>Die App lädt keine Analyse-, Schrift- oder Werbedienste. Verbindungen zum Teamdienst und zu Microsoft richtest du selbst ein. WebMCP wird für diesen Tab freigegeben und kann Informationen an den gewählten Assistenten weiterreichen. Wer einen externen Dokumentenlink öffnet, verbindet sich mit dessen Adresse.</p>
 <h3>Freigaben im Team</h3><p>Alle regulären App-Zugänge des Teamdienstes können den vollständigen gemeinsamen Bestand lesen, einschließlich Kosten, Personen und Dokumenten. Die Schreibrechte prüft der Server. Der gesonderte Berichtszugang ist auf die OData-Tabellen begrenzt.</p>`,
    close()
  )
}
function help(c) {
  c.modal(
    'Hilfe und Browsertest',
    `<h3>In drei Schritten zum Projekt</h3><ol><li>Oben links einen leeren Arbeitsbereich anlegen. Unter Ressourcen die Personen mit ihren Arbeitszeiten und Kosten erfassen.</li>
 <li>Ein Projekt anlegen oder einen Antrag bewerten und freigeben. Eine Aufgabenvorlage bringt erste Termine in den Plan.</li><li>Aufgaben zuordnen, Zeit buchen und Risiken festhalten. Klicke in der Übersicht auf den Projektstatus oder einen Monat, um die Berechnung nachzuvollziehen.</li></ol><p>Mit <kbd>⌘ K</kbd> oder <kbd>Strg K</kbd> durchsuchst du den Bereich. <kbd>Esc</kbd> schließt ein Fenster. Aufgaben lassen sich über die Statusauswahl und über den Zeitplan bearbeiten.</p>
 <div id="probe">${note('Der Test schreibt einen vorübergehenden Prüfwert, liest ihn und entfernt ihn wieder. Externe Dienste werden dabei nicht kontaktiert.')}</div>
 <p>PMO Suite ${__VERSION__} · ${esc(storeText(c))}</p><div class="actions">${btn('privacy', 'Datenschutz', 'LockKeyhole', '', 'small')}${btn('licenses', 'Quellen und Lizenzen', 'BookOpen', '', 'small')}${btn('page', 'WebMCP', 'Sparkles', 'webmcp', 'small')}</div>`,
    close() + btn('probe', 'Browser testen', 'MonitorCheck', '', 'primary')
  )
}

async function probe(c) {
  const node = $('#probe')
  node.textContent = 'Prüfung läuft …'
  const id = c.s.id + '|test-' + uid()
  const rows = [],
    add = (name, result, txt = 'Nicht verfügbar') =>
      rows.push([name, result ? chip('Verfügbar', 'green') : chip(txt, 'orange')])
  let storage = false
  if (!c.team && c.repo.kind === 'indexeddb') {
    try {
      await c.repo.draft(id, { area: c.s.id, id, at: 1, probe: true })
      storage = await new Promise((ok, fail) => {
        const request = c.repo.db.transaction('drafts').objectStore('drafts').get(id)
        request.onsuccess = () => ok(request.result?.id === id)
        request.onerror = () => fail(request.error)
      })
    } finally {
      await c.repo.draft(id)
    }
  } else if (c.team) {
    await c.refresh(true)
    add('Verbindung zum Teamdienst', true)
  }
  if (!c.team) add('IndexedDB schreiben und lesen', storage)
  let worker, blob
  try {
    blob = URL.createObjectURL(new Blob(['postMessage(7)'], { type: 'text/javascript' }))
    worker = new Worker(blob)
    add(
      'Hintergrundverarbeitung',
      await new Promise((r) => {
        worker.onmessage = (e) => r(e.data === 7)
        worker.onerror = () => r(false)
        setTimeout(() => r(false), 3000)
      })
    )
  } catch {
    add('Hintergrundverarbeitung', false)
  } finally {
    worker?.terminate()
    if (blob) URL.revokeObjectURL(blob)
  }
  add('Dateien einlesen', typeof FileReader === 'function' && Boolean(Blob.prototype.arrayBuffer))
  add('Downloads', 'download' in document.createElement('a') && Boolean(URL.createObjectURL))
  add('Tab-Benachrichtigungen', typeof BroadcastChannel === 'function', 'Zeitabgleich als Ersatz')
  add('WebMCP-Schnittstelle', c.mcp.supported, 'Optional, fehlt')
  add(
    'Sicherer Webkontext für Microsoft',
    window.isSecureContext && /^https?:/.test(location.protocol),
    'Optional, fehlt'
  )
  node.innerHTML =
    table(['Lokale Funktion', 'Ergebnis'], rows, 'Browsertest') +
    note(
      'WebMCP und Microsoft sind optional. Der Test prüft hier die technischen Voraussetzungen. Externe Konten, eine echte Anmeldung und die Zustellung zwischen Tabs sind davon unabhängig.'
    )
  node.scrollIntoView({ block: 'nearest' })
}
function search(c) {
  c.modal(
    'Arbeitsbereich durchsuchen',
    `<label class="query big">${I('Search', 19)}<input type="search" id="searchBox" autocomplete="off" aria-label="In allen Bereichen suchen" autofocus placeholder="Projekt, Person, Aufgabe oder Bereich …"></label><div id="found" class="list"></div>`,
    close()
  )
  const current = $('#searchBox'),
    results = $('#found')
  function draw() {
    const q = current.value
    const hits = []
    function hit(action, id, title, detail, icon) {
      hits.push(
        act(
          action,
          id,
          I(icon, 18) +
            `<span class="line"><strong>${esc(title)}</strong><small>${esc(detail)}</small></span>` +
            I('ChevronRight', 16),
          'list-item result'
        )
      )
    }
    if (q.trim())
      for (const t of [
        'projects',
        'tasks',
        'people',
        'requests',
        'risks',
        'decisions',
        'notes',
        'files',
        'comments',
        'nodes',
        'portfolios',
        'absences',
        'amounts',
      ]) {
        for (const r of c.s[t]) {
          if (hits.length >= 70) break
          const text = [
            r.title,
            r.name,
            r.number,
            r.objective,
            r.description,
            r.sponsor,
            r.deal?.contact,
            r.deal?.action,
            r.team,
            r.role,
            r.skills,
            r.body,
            r.category,
            r.note,
            ...(r.fields || []).map((x) => x.key + ' ' + x.value),
          ]
            .filter(Boolean)
            .join(' ')
          if (!contains(text, q)) continue
          const title = r.title || r.name || r.body || r.note || labelOf(r)
          const detail = [
            names[t],
            r.number || '',
            r.project ? projectName(c.s, r.project) : r.team || '',
            r.id.slice(-5),
          ]
            .filter(Boolean)
            .join(' · ')
          hit(
            t === 'tasks' ? 'task' : t === 'projects' ? 'project' : 'edit',
            ['tasks', 'projects'].includes(t) ? r.id : t + ':' + r.id,
            title.slice(0, 120),
            detail,
            t === 'tasks' ? 'SquareCheckBig' : t === 'projects' ? 'Folder' : 'FileText'
          )
        }
      }
    for (const [id, title] of Object.entries(titles))
      if (id !== 'project' && contains(title, q)) hit('page', id, title, 'Bereich öffnen', 'LayoutGrid')
    results.innerHTML = hits.join('') || empty('Keine Treffer', 'Bitte versuche einen anderen Suchbegriff.')
  }
  current.oninput = draw
  draw()
  current.focus()
  $('#dialog').onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = [current, ...$$('button', results)]
      const next =
        items[
          (items.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + items.length) %
            items.length
        ]
      next.focus()
      e.preventDefault()
    }
    if (e.target === current && e.key === 'Enter') {
      e.preventDefault()
      $('button', results)?.click()
    }
  }
}
export const settingActions = {
  profile,
  help,
  probe,
  custom,
  loadView,
  deleteView,
  areas,
  restore,
  copies,
  recover,
  privacy,
  search,
  connectInfo: (c) =>
    c.modal(
      'Speicher und Verbindung',
      keyval([
        ['Arbeitsbereich', esc(c.s.name)],
        ['Modus', storeText(c)],
        ['Letzte Änderung', fmtTime(c.s.updated)],
        ['Version', c.s.rev],
      ]) +
        note(
          c.team
            ? 'Die Daten liegen im Teamdienst. Beim Trennen gelangst du wieder zu deinem lokalen Arbeitsbereich.'
            : 'Neue Eingaben werden nach dem Speichern im Browser verwaltet. Lege regelmäßig eine Sicherung an. Browserdaten können gelöscht werden.'
        ),
      close() +
        btn('page', 'Verwalten', 'Settings', 'settings') +
        (allowed(c.rights, 'export')
          ? btn('backup', 'Sicherung herunterladen', 'Download', '', 'primary')
          : '')
    ),
  portfolios: (c) => c.modal('Portfolios', portfolioList(c), close()),
  licenses: (c) => c.modal('Quellen und Lizenzen', $('#legal').innerHTML, close(), { wide: true }),
  code: (c) =>
    c.modal(
      'Quellpaket',
      note(
        'Diese Ausgabe wurde lokal erstellt. Das Quellpaket enthält den Code, die Bauanleitung, die Lizenzen und die Tests. Eine GitHub-Adresse ist für diese Ausgabe nicht hinterlegt.'
      ),
      close() + btn('licenses', 'Lizenzen', 'BookOpen')
    ),
  displayReset: () => {
    const f = $('#display')
    assignDisplay(f, defaultDisplay)
    f.elements.scope.value = ''
    f.elements.saveAs.value = ''
    $('#loadedView').textContent = ''
  },
  drafts: (c) => drafts(c),
  resume: (c, id) => resume(c, c.drafts[Number(id)]),
  clearDraft: async (c, id) => {
    const entry = c.drafts[Number(id)]
    if (
      await c.confirm(
        'Entwurf verwerfen?',
        esc(names[entry.table]) + ' · ' + fmtTime(entry.at),
        'Verwerfen',
        true
      )
    ) {
      await c.repo.draft(entry.id)
      await drafts(c)
    }
  },
  switchArea: async (c, id) => c.switchArea(await c.repo.read(id)),
  createDemo: async (c) => c.switchArea(await c.repo.add(demoState())),
  erase: async (c, id) => {
    const data = (await c.repo.list()).find((a) => a.id === id)
    assert(data && c.localArea !== id && c.s.id !== id, 'Aktiven Bereich kannst du nicht löschen.')
    if (
      await c.confirm(
        'Bereich dauerhaft löschen?',
        note(
          '„' +
            esc(data.name) +
            '“ samt ' +
            (data.broken ? 'allen' : data.count) +
            ' Projekten, Versionskopien und Entwürfen aus diesem Browser entfernen? Diese Aktion ist endgültig.' +
            (data.broken
              ? ' Einen noch lesbaren früheren Stand holt „Kennwort ändern“ in den Einstellungen zurück.'
              : ''),
          'warn'
        ),
        'Dauerhaft löschen',
        true
      )
    ) {
      await c.repo.erase(id, c.s.id, data.rev)
      await areas(c)
      c.render()
      c.toast('Bereich gelöscht')
    }
  },
}
