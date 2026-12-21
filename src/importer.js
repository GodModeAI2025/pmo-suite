import {
  assert,
  blank,
  today,
  fmtDay,
  fmtHours,
  validDay,
  addDays,
  amount,
  norm,
  compare,
  methods,
  priorities,
  taskTypes,
  unique,
} from './core.js'
import { put } from './schema.js'

import { download, csv, fileDialog } from './files.js'
import { newRow, pick, textArea } from './forms.js'
import {
  $,
  $$,
  esc,
  I,
  btn,
  blockTitle,
  person,
  table,
  empty,
  note,
  projectOpts,
  personOpts,
  projectName,
} from './ui.js'

export const importButton = (form, label = 'Übernehmen', icon = 'Check') =>
  btn('close', 'Abbrechen') +
  `<button class="btn primary" type="submit" form="${form}">${I(icon, 17)}${esc(label)}</button>`
function workerStart(parse) {
  self.onmessage = async ({ data: { kind, bytes } }) => {
    try {
      self.postMessage({ result: await parse(kind, bytes) })
    } catch (e) {
      self.postMessage({ error: String(e.message || 'Ungültige Datei.').slice(0, 300) })
    }
  }
}
async function decode(kind, file) {
  assert(
    file.size > 0 && file.size <= (kind === 'eml' ? 12 : 4) * 1024 * 1024,
    'Diese Datei ist leer oder zu groß. Maximal 4 MiB für Tabellen und Kalender, 12 MiB für E-Mails.'
  )
  // Local WebKit windows and their worker can have different file origins.
  // Transfer bytes, so the worker never has to resolve the user's File handle.
  const bytes = await file.arrayBuffer()
  // PostalMime also reads internal Blobs. Some file-origin WebKit workers cannot read even these.
  if (kind === 'eml' && location.protocol === 'file:') {
    await new Promise((resolve) => setTimeout(resolve, 16))
    return __IMPORT_WORKER__()(kind, bytes)
  }
  const url = URL.createObjectURL(
    new Blob(['(', workerStart.toString(), ')((', __IMPORT_WORKER__.toString(), ')())'], {
      type: 'text/javascript',
    })
  )
  let worker, timer
  try {
    return await new Promise((resolve, reject) => {
      worker = new Worker(url)
      timer = setTimeout(
        () => reject(new Error('Das Lesen dauert zu lange. Bitte den Umfang reduzieren.')),
        12000
      )
      worker.onmessage = ({ data }) =>
        data.error ? reject(new Error('Import abgebrochen. ' + data.error)) : resolve(data.result)
      worker.onerror = () => reject(new Error('Der Browser hat den Import im Hintergrund beendet.'))
      worker.postMessage({ kind, bytes }, [bytes])
    })
  } finally {
    clearTimeout(timer)
    worker?.terminate()
    URL.revokeObjectURL(url)
  }
}
const selected = (container, values) =>
  $$(container + ' input[name="selected"]:checked').map((el) => values[Number(el.value)])
const choose = (i, label, on = true) =>
  `<input type="checkbox" name="selected" value="${i}" aria-label="${esc(label)}" ${on ? 'checked' : ''}>`
const allChecks = () =>
  `<div class="actions">${btn('checkBatch', 'Alle auswählen', 'ListChecks', 'on', 'small')}${btn('checkBatch', 'Keine', '', 'off', 'small')}</div>`
const requireStaff = (c) => assert(c.s.people.length, 'Lege zuerst unter Ressourcen eine Person an.')
function needProject(c) {
  assert(
    c.s.projects.some((r) => r.phase !== 'archived'),
    'Lege zuerst ein aktives oder geplantes Projekt an.'
  )
}
export function eventPreview(c, loaded, title = 'Kalender importieren') {
  requireStaff(c)
  const { rows, issues = [], series = 0, skipped = 0, firstDay, lastDay } = loaded
  const alert =
    (issues.length
      ? note(issues.length + ' ungültige Einträge · ' + esc(issues.slice(0, 3).join(' · ')), 'warn')
      : '') +
    (series
      ? note(series + ' Terminserien im Zeitraum ' + fmtDay(firstDay) + ' – ' + fmtDay(lastDay) + '.')
      : '') +
    (skipped ? note(skipped + ' Absagen übersprungen.') : '')
  if (!rows.length)
    return c.modal(title, alert + empty('Keine verwendbaren Termine'), btn('close', 'Schließen'))
  c.modal(
    title,
    alert +
      note(
        'Doppelte Termine werden pro Person anhand ihrer externen Kennung übersprungen. Tagesübergreifende Uhrzeiten erscheinen als Tagesanteile in deiner Zeitzone. Ganztägige Einträge blockieren den jeweiligen Arbeitstag.'
      ) +
      `<form id="agenda"><div class="fields">${pick('person', 'Kalender von', personOpts(c.s, ''), c.me || c.s.people[0]?.id, false, true)}${pick('project', 'Zuordnung', projectOpts(c.s, 'Ohne Projekt'), c.focus)}</div>${allChecks()}<div id="agendaRows"></div></form>`,
    importButton('agenda', 'Termine übernehmen'),
    { wide: true }
  )
  const form = $('#agenda')
  let fresh
  const show = () => {
    const existing = new Set(
      c.s.absences.filter((a) => a.external && a.person === form.elements.person.value).map((a) => a.external)
    )
    fresh = rows
      .filter((r) => {
        if (existing.has(r.external)) return false
        existing.add(r.external)
        return true
      })
      .sort((a, b) => compare(a.start, b.start))
    $('#agendaRows').innerHTML =
      blockTitle(fresh.length + ' neu · ' + (rows.length - fresh.length) + ' bereits vorhanden') +
      (fresh.length
        ? table(
            ['', 'Termin', 'Von', 'Bis', 'Zeit'],
            fresh.map((r, i) => [
              choose(i, 'Termin ' + (i + 1) + ' · ' + r.title),
              esc(r.title),
              fmtDay(r.start),
              fmtDay(r.end),
              r.minutes ? fmtHours(r.minutes) : 'Ganztägig',
            ]),
            'Termine übernehmen'
          )
        : '')
    $('button[form=agenda]').disabled = !fresh.length
  }
  form.elements.person.onchange = show
  show()
  c.submit = async () => {
    const items = selected('#agenda', fresh),
      person = form.elements.person.value,
      project = form.elements.project.value
    assert(items.length, 'Wähle mindestens einen Termin.')
    const ops = items.map((r) => put('absences', blank(c.s, 'absences', project, { ...r, person })))
    await c.save(ops, items.length === 1 ? 'Termin übernommen' : items.length + ' Termine übernommen')
    c.go('calendar', { from: items[0].start.slice(0, 7) + '-01', owner: person })
  }
}
export function mailPreview(c, { subject, plain = '', message = '', html = '' }) {
  needProject(c)
  if (!plain && html) {
    // The fragment stays inert. No external images or network requests from messages.
    const tpl = document.createElement('template')
    tpl.innerHTML = html
    for (const script of $$('style,script,noscript,svg,iframe', tpl.content)) script.remove()
    for (const el of $$('p,br,li,div,tr', tpl.content)) el.after('\n')
    plain = tpl.content.textContent
      .replace(/[\t ]+/g, ' ')
      .replace(/\n\s*\n/g, '\n')
      .trim()
  }
  const source = String(message || '')
    .trim()
    .slice(0, 750)
  const old = source && c.s.tasks.find((t) => t.source === source)
  const truncated = subject.length > 180 || plain.length > 20000
  newRow(
    c,
    'tasks',
    { title: (subject || '').replace(/\s+/g, ' ').trim().slice(0, 180), body: plain.slice(0, 20000), source },
    {
      title: 'Aufgabe aus E-Mail',
      info: note(
        'Prüfe Betreff und Inhalt vor dem Speichern. Anhänge und Absender werden nicht separat übernommen.' +
          (truncated ? ' Der Inhalt wurde auf die zulässige Länge gekürzt.' : '') +
          (old ? ' Es gibt bereits die Aufgabe „' + esc(old.title) + '“ zu dieser E-Mail.' : ''),
        old || truncated ? 'warn' : ''
      ),
    }
  )
}
const csvExamples = {
  tasks: [
    ['Aufgabe', 'Nummer', 'Start', 'Ende', 'Aufwand in Minuten', 'Person', 'Priorität', 'Art', 'Gruppe'],
    ['Konzept besprechen', '', today(), addDays(today(), 2), 120, '', 'Normal', 'Aufgabe', 'Planung'],
  ],
  projects: [
    ['Nummer', 'Projekt', 'Start', 'Ende', 'Budget EUR', 'Portfolio', 'Leitung', 'Methode'],
    ['NEU-01', 'Entwicklungsprojekt', today(), addDays(today(), 90), '15000,00', '', '', 'Hybrid'],
  ],
}
export function csvTemplate(kind) {
  download(
    'PMO-' + (kind === 'tasks' ? 'Aufgaben' : 'Projekte') + '-Vorlage.csv',
    csv(csvExamples[kind]),
    'text/csv;charset=utf-8'
  )
}
const matchChoice = (map, v, defaultValue) => {
  if (!v) return defaultValue
  const found = Object.entries(map).find(([key, name]) => [norm(key), norm(name)].includes(norm(v)))
  assert(found, 'Unbekannte Auswahl „' + v + '“.')
  return found[0]
}
const matchRecord = (items, v, key = 'name') => {
  if (!v) return ''
  const hits = items.filter((r) => r.id === v || norm(r[key]) === norm(v))
  assert(hits.length === 1, 'Eintrag „' + v + '“ ist nicht eindeutig vorhanden.')
  return hits[0].id
}
function importRows(c, kind, values) {
  if (kind === 'tasks') needProject(c)
  const [keys, ...rows] = values
  const columns = keys.map(norm),
    expected = csvExamples[kind][0].map(norm),
    extra = keys.filter((k) => !expected.includes(norm(k)))
  const required = kind === 'tasks' ? ['Aufgabe', 'Start', 'Ende'] : ['Nummer', 'Projekt', 'Start', 'Ende']
  assert(
    unique(columns).length === columns.length && required.every((k) => columns.includes(norm(k))),
    'Spalten müssen eindeutig sein. Benötigt werden ' + required.join(', ') + '.'
  )
  const get = (r, k) => r[columns.indexOf(norm(k))] || ''
  const day = (r, key) => {
    const raw = get(r, key)
    const d = raw.replace(/^(\d\d)\.(\d\d)\.(\d{4})$/, '$3-$2-$1')
    assert(validDay(d), 'Datum als JJJJ-MM-TT oder TT.MM.JJJJ eingeben.')
    return d
  }
  const fallback = c.focus || c.visible[0]?.id || c.s.projects.find((p) => p.phase !== 'archived')?.id || ''
  const s = c.s
  const imported = rows.map((r, i) => {
    try {
      const start = day(r, 'Start'),
        end = day(r, 'Ende')
      const number = get(r, 'Nummer')
      if (kind === 'projects')
        return blank(s, kind, '', {
          title: get(r, 'Projekt'),
          number,
          start,
          end,
          budget: amount(get(r, 'Budget EUR') || 0),
          manager: matchRecord(s.people, get(r, 'Leitung')),
          portfolio:
            matchRecord(s.portfolios, get(r, 'Portfolio')) || c.portfolio || s.portfolios[0]?.id || '',
          method: matchChoice(methods, get(r, 'Methode'), 'hybrid'),
          phase: 'planned',
        })
      const type = matchChoice(taskTypes, get(r, 'Art'), 'task'),
        project = number ? matchRecord(s.projects, number, 'number') : fallback
      const raw = get(r, 'Aufwand in Minuten')
      assert(!raw || /^\d+$/.test(raw), 'Minuten müssen ganzzahlig sein.')
      return blank(s, kind, project, {
        title: get(r, 'Aufgabe'),
        start,
        end,
        kind: type,
        person: matchRecord(s.people, get(r, 'Person')),
        estimate: raw ? Number(raw) : type === 'milestone' ? 0 : 60,
        priority: matchChoice(priorities, get(r, 'Priorität'), 'normal'),
        group: get(r, 'Gruppe'),
      })
    } catch (e) {
      throw new Error('Datenzeile ' + (i + 1) + ' · ' + e.message)
    }
  })
  const tasks = kind === 'tasks',
    useFallback = tasks && rows.some((r) => !get(r, 'Nummer'))
  c.modal(
    tasks ? 'Aufgaben aus CSV' : 'Projekte aus CSV',
    note(
      (tasks ? 'Neue Aufgaben starten offen.' : 'Neue Projekte starten in Planung.') +
        ' Bestehende Daten bleiben erhalten.' +
        (extra.length ? ' Diese Spalten werden ignoriert · ' + esc(extra.join(', ')) : ''),
      extra.length ? 'warn' : ''
    ) +
      `<form id="csvForm">${useFallback ? pick('project', 'Projekt für Zeilen ohne Nummer', projectOpts(s, ''), fallback, true, true) : ''}${allChecks()}<div id="csvList"></div></form>`,
    importButton('csvForm', 'Auswahl übernehmen'),
    { wide: true }
  )
  const draw = () => {
    const sel = $('#csvForm').elements.project
    if (useFallback)
      imported.forEach((r, i) => {
        if (!get(rows[i], 'Nummer')) r.project = sel.value
      })
    $('#csvList').innerHTML = table(
      ['', 'Titel', tasks ? 'Projekt' : 'Nummer', 'Start', 'Ende'],
      imported.map((r, i) => [
        choose(i, 'Zeile ' + (i + 1) + ' · ' + r.title),
        esc(r.title),
        esc(tasks ? projectName(s, r.project) : r.number),
        fmtDay(r.start),
        fmtDay(r.end),
      ]),
      'CSV-Vorschau'
    )
  }
  if (useFallback) $('#csvForm').elements.project.onchange = draw
  draw()
  c.submit = async () => {
    const ops = selected('#csvForm', imported).map((r) => put(kind, r))
    assert(ops.length, 'Wähle mindestens einen Datensatz.')
    await c.save(ops, ops.length === 1 ? 'Eintrag übernommen' : ops.length + ' Einträge übernommen')
    c.portfolio = ''
    c.go(kind)
  }
}
export function chooseImport(c, kind) {
  const area = c.s.id
  if (kind === 'ics') requireStaff(c)
  fileDialog(
    kind === 'ics' ? '.ics,text/calendar' : kind === 'eml' ? '.eml,message/rfc822' : '.csv,.tsv,text/csv',
    (file) =>
      c.guard(async () => {
        c.toast('Datei wird gelesen …')
        const data = await decode(kind, file)
        if (c.s.id !== area) return
        if (kind === 'ics') eventPreview(c, data)
        else if (kind === 'eml') mailPreview(c, data)
        else importRows(c, kind, data)
      })
  )
}
export function assistant(c) {
  needProject(c)
  const items = projectOpts(c.s, '')
  c.modal(
    'Aufgaben aus Text',
    note(
      'Füge ein Protokoll, eine Liste oder Notizen ein. Die lokale Erkennung trennt Zeilen und erkennt „TODO“, Aufzählungen, @Namen und Datumsangaben. Für freie KI-Analyse kannst du WebMCP nutzen.'
    ) +
      '<form id="brief"><div class="fields">' +
      pick('project', 'Zielprojekt', items, c.focus, true, true) +
      textArea('text', 'Notizen oder Arbeitsschritte', '', {
        rows: 7,
        required: true,
        hint: '- Testzugang einrichten 2027-01-15\n- Freigabe mit @Team abstimmen',
      }) +
      '</div></form>',
    btn('close', 'Abbrechen') +
      btn('loadEml', 'E-Mail öffnen', 'Mail') +
      '<button type="submit" form="brief" class="btn primary">Vorschau</button>'
  )
  const form = $('#brief')
  c.submit = () => {
    const project = form.elements.project.value
    const lines = form.elements.text.value
      .split(/\n/)
      .map((x) => x.trim())
      .filter(Boolean)
    const bullet = /^(?:(?:todo|aufgabe|aktion|offen)\s*:|\d+[.)] |[-*•]\s+(?:\[ \]\s*)?|\[ \]\s*)/i
    const marked = lines.filter((x) => bullet.test(x) && !/\[x\]/i.test(x))
    const list = unique(
      (marked.length ? marked : lines.filter((x) => !/\[x\]/i.test(x)))
        .map((x) => x.replace(bullet, '').trim())
        .filter(Boolean)
    )
    assert(list.length && list.length <= 150, 'Bitte 1 bis 150 Schritte auswählen.')
    const proposals = list.map((line) => {
      let day = line
        .match(/\b(\d{4}-\d\d-\d\d|\d\d\.\d\d\.\d{4})\b/)?.[0]
        ?.replace(/^(\d\d)\.(\d\d)\.(\d{4})$/, '$3-$2-$1')
      const persons = c.s.people.filter((x) => norm(line).includes('@' + norm(x.name)))
      const matches = persons.length === 1 ? persons[0] : null
      return blank(c.s, 'tasks', project, {
        title: line.slice(0, 180),
        body: line.length > 180 ? line : '',
        person: matches?.id || '',
        priority: /!|dringend/i.test(line) ? 'high' : 'normal',
        start: validDay(day) && day < today() ? day : today(),
        end: validDay(day) ? day : addDays(today(), 6),
        estimate: 60,
      })
    })
    let preview = $('#selection')
    if (!preview) {
      preview = document.createElement('div')
      preview.id = 'selection'
      form.append(preview)
    }
    preview.innerHTML =
      blockTitle('Auswahl prüfen', allChecks(), 'Jeweils 1 h als erster Planwert') +
      table(
        ['', 'Aufgabe', 'Person', 'Termin'],
        proposals.map((r, i) => [
          choose(i, 'Zeile ' + (i + 1) + ' · ' + r.title),
          esc(r.title),
          person(c.s, r.person),
          fmtDay(r.end),
        ]),
        'Vorschläge'
      ) +
      btn('acceptSteps', 'Auswahl anlegen', 'Check', '', 'primary')
    c.steps = proposals
    for (const el of [form.elements.text, form.elements.project])
      el.oninput = () => {
        preview.innerHTML = ''
        c.steps = null
      }
    preview.scrollIntoView({ block: 'nearest' })
  }
}
export async function acceptSteps(c) {
  assert(c.steps, 'Vorschläge bitte erneut prüfen.')
  const rows = selected('#selection', c.steps)
  assert(rows.length, 'Wähle mindestens einen Vorschlag.')
  await c.save(
    rows.map((x) => put('tasks', x)),
    rows.length === 1 ? 'Aufgabe angelegt' : rows.length + ' Aufgaben angelegt'
  )
  c.go('tasks', { project: rows[0].project })
}
