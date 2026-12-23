import {
  dealStages,
  dealOpen,
  blank,
  uid,
  fmtDay,
  fmtTime,
  money,
  fmtHours,
  dayLabels,
  colors,
  icons,
  methods,
  phases,
  priorities,
  statuses,
  kinds,
  accountTypes,
  decisionStatus,
  taskTypes,
  allowed,
  riskStatus,
  categories,
  commonFields,
  assert,
  decimal,
  minutes,
  amount,
  sum,
  find,
  score,
  names,
  blockers,
  norm,
} from './core.js'
import { put, MAXFILE } from './schema.js'
import { suggestions, movedTask, templateOps } from './metrics.js'
import {
  $,
  $$,
  esc,
  I,
  chip,
  act,
  btn,
  iconBtn,
  blockTitle,
  person,
  table,
  empty,
  note,
  options,
  asOptions,
  projectOpts,
  personOpts,
  keyval,
  progress,
  toolbar,
  avatar,
  formatSize,
  link,
  taskLink,
  taskChip,
  projLink,
  urgency,
} from './ui.js'
import { fileList, commentList } from './control.js'
export const field = (title, body, full = false, help = '') =>
  `<label class="field ${full ? 'wide' : ''}"><span>${esc(title)}</span>${body}${help ? '<small>' + esc(help) + '</small>' : ''}</label>`
export const input = (key, title, value = '', opts = {}) =>
  field(
    title,
    `<input type="${opts.type || 'text'}" name="${key}" value="${esc(value)}" ${opts.required ? 'required' : ''} ${opts.maxlength ? 'maxlength="' + opts.maxlength + '"' : ''} ${opts.hint ? 'placeholder="' + esc(opts.hint) + '"' : ''} ${opts.attr || ''}>`,
    opts.wide,
    opts.help
  )
export const textArea = (key, title, value = '', opts = {}) =>
  field(
    title,
    `<textarea rows="${opts.rows || 3}" name="${key}" ${opts.required ? 'required' : ''} maxlength="${opts.maxlength || 20000}" placeholder="${esc(opts.hint || '')}">${esc(value)}</textarea>`,
    opts.wide !== false,
    opts.help
  )
export const pick = (key, title, items, selected, wide = false, required = false, help = '') =>
  field(
    title,
    `<select name="${key}" ${required ? 'required' : ''}>${options(items, selected)}</select>`,
    wide,
    help
  )
export const bool = (key, label, value, wide = true) =>
  `<label class="check ${wide ? 'wide' : ''}"><input type="checkbox" name="${key}" ${value ? 'checked' : ''}><span>${esc(label)}</span></label>`
export const date = (key, label, d) =>
  input(key, label, d, { type: 'date', required: true, attr: 'min="1900-01-01" max="2199-12-31"' })
const decValue = (n, div) => String(Math.round((n / div) * 100) / 100).replace('.', ',')
export const numberInput = (key, title, value, div = 1, help = '') =>
  input(key, title, decValue(value, div), {
    required: true,
    attr: 'inputmode="decimal" maxlength="14"',
    help,
  })
export function checklist(items, key, title, selected = [], help = '') {
  return `<fieldset class="field wide boxes"><legend>${esc(title)}</legend>${help ? '<small>' + esc(help) + '</small>' : ''}<div class="checks">${items.map(([v, label]) => `<label class="check"><input type="checkbox" name="${key}" value="${esc(v)}" ${selected.includes(v) ? 'checked' : ''}><span>${esc(label)}</span></label>`).join('') || '<small class="muted">Keine Auswahl verfügbar</small>'}</div></fieldset>`
}
const section = (label, content, open = false) =>
  `<details class="wide subform" ${open ? 'open' : ''}><summary>${esc(label)}${I('ChevronDown', 16)}</summary><div class="fields">${content}</div></details>`
const colorPick = (r) =>
  `<fieldset class="field wide"><legend>Farbe</legend><div class="swatches">${colors.map((k, i) => `<label class="swatch ${k}"><input type="radio" name="color" value="${k}" ${k === r.color ? 'checked' : ''} aria-label="${['Violett', 'Blau', 'Petrol', 'Orange', 'Pink', 'Indigo', 'Himmelblau', 'Grün', 'Rot', 'Gelb', 'Grau'][i]}"><span>${I('Check', 14)}</span></label>`).join('')}</div></fieldset>`
const glyphs = [
  'Ebenen',
  'Rakete',
  'Kompass',
  'Blatt',
  'Bausteine',
  'Webseite',
  'Paket',
  'Lager',
  'Route',
  'Funk',
  'Globus',
  'Bildung',
  'Smartphone',
  'Sterne',
  'Werkzeug',
  'Tasche',
  'Buch',
  'Gebäude',
  'Idee',
  'Einkauf',
  'Labor',
  'Kopfhörer',
  'Schutz',
  'Prozessor',
  'Würfel',
]
const iconPick = (r) =>
  `<fieldset class="field wide"><legend>Projektsymbol</legend><div class="swatches">${icons.map((k, i) => `<label class="glyph"><input type="radio" name="icon" value="${k}" ${k === r.icon ? 'checked' : ''} aria-label="${glyphs[i]}"><span>${I(k, 18)}</span></label>`).join('')}</div></fieldset>`
function fieldsHelp(s, t, r) {
  const names = commonFields(s, t)
  return section(
    'Eigene Felder',
    textArea(
      'fields',
      'Ein Feld je Zeile, Name = Wert',
      r.fields.map((x) => x.key + ' = ' + x.value).join('\n'),
      {
        rows: 3,
        hint: 'Abteilung = Produktentwicklung',
        help: names.length
          ? 'Bisherige Felder: ' + names.slice(0, 8).join(', ')
          : 'Eigene Felder erscheinen auch in der Tabelle für den Export.',
      }
    ),
    r.fields.length > 0
  )
}
function dealFields(r) {
  const x = r.deal
  return section(
    'Vertrieb und Wiedervorlage',
    pick(
      'dealStage',
      'Vertriebsphase',
      { '': 'Ohne Vertrieb', ...dealStages },
      x?.stage || '',
      true,
      false,
      'Auftraggeber oben eintragen. „Ohne Vertrieb“ entfernt diese Angaben beim Speichern.'
    ) +
      '<fieldset class="fields wide" id="dealFields">' +
      numberInput(
        'dealAmount',
        'Auftragswert in Euro',
        x?.amount || 0,
        100,
        'Getrennt von gebuchten Einnahmen.'
      ) +
      numberInput('dealChance', 'Abschlusschance in %', x?.chance ?? 50, 1, 'Ganze Zahl von 0 bis 100.') +
      input('dealContact', 'Ansprechperson', x?.contact, { maxlength: 120 }) +
      input('dealDate', 'Wiedervorlage', x?.next, {
        type: 'date',
        attr: 'min="1900-01-01" max="2199-12-31"',
      }) +
      input('dealAction', 'Nächster Schritt', x?.action, { maxlength: 180, wide: true }) +
      '</fieldset>',
    !!x
  )
}
function updateDeal(form) {
  const stage = form.elements.dealStage.value,
    field = form.elements.dealChance
  const area = form.querySelector('#dealFields')
  area.hidden = area.disabled = !stage
  if (stage === 'won' || stage === 'lost') {
    if (!field.readOnly) field.dataset.before = field.value
    field.value = stage === 'won' ? '100' : '0'
    field.readOnly = true
  } else if (field.readOnly) {
    field.value = field.dataset.before || '50'
    field.readOnly = false
  }
}
export function editFields(c, t, r) {
  const { s } = c,
    isNew = r.v === undefined
  const title = input('title', 'Titel', r.title, { wide: true, required: true, maxlength: 180 })
  const name = input('name', 'Name', r.name, { wide: true, required: true, maxlength: 110 })
  const proj = pick(
    'project',
    'Projekt',
    projectOpts(s, t === 'absences' ? 'Kein Projekt' : 'Bitte wählen', true),
    r.project,
    true,
    t !== 'absences'
  )
  const task = pick(
    'task',
    'Aufgabe',
    asOptions(
      s.tasks.filter((x) => x.project === r.project),
      'Ohne Aufgabe'
    ),
    r.task,
    true
  )
  const owner = pick('owner', 'Verantwortlich', personOpts(s, 'Nicht zugewiesen'), r.owner)
  const required = ['logs', 'timers', 'absences'].includes(t)
  const personField = pick(
    'person',
    'Zuständig',
    personOpts(s, required ? 'Bitte wählen' : 'Nicht zugewiesen'),
    r.person,
    false,
    required
  )
  const portfolio = pick('portfolio', 'Portfolio', asOptions(s.portfolios, 'Ohne Portfolio'), r.portfolio)
  const sponsor = input('sponsor', 'Auftraggeber', r.sponsor, { maxlength: 120 })
  const budget = numberInput('budget', 'Budget in Euro', r.budget || 0, 100)
  const priority = pick('priority', 'Priorität', priorities, r.priority)
  const interval = date('start', 'Beginn', r.start) + date('end', 'Ende', r.end)
  const description = textArea('description', 'Beschreibung', r.description, { maxlength: 10000 })
  const memo = textArea('note', 'Notiz', r.note, { rows: 2, maxlength: 1600 })
  const rating = (k, name) =>
    pick(
      k,
      name,
      { 1: '1 · Sehr gering', 2: '2 · Gering', 3: '3 · Mittel', 4: '4 · Hoch', 5: '5 · Sehr hoch' },
      r[k]
    )
  const skills = input('skills', 'Fähigkeiten', r.skills, {
    wide: true,
    maxlength: 320,
    hint: 'Design, Datenanalyse, Training',
    help: 'Mehrere Begriffe mit Komma trennen.',
  })
  const text = input('group', 'Arbeitspaket', r.group, { maxlength: 120 })
  const fields = {
    portfolios: () =>
      name +
      numberInput('cap', 'Budgetrahmen in Euro', r.cap, 100, '0 bedeutet kein Rahmen.') +
      textArea('goal', 'Ziel', r.goal, { maxlength: 2000 }) +
      colorPick(r),
    people: () =>
      name +
      input('team', 'Team / Abteilung', r.team, { maxlength: 90 }) +
      input('role', 'Funktion', r.role, { maxlength: 100 }) +
      input('email', 'E-Mail', r.email, { wide: true, type: 'email', maxlength: 254 }) +
      skills +
      numberInput('rate', 'Kosten je Stunde in Euro', r.rate, 100) +
      numberInput('billRate', 'Verkauf je Stunde in Euro', r.billRate, 100) +
      '<fieldset class="wide field"><legend>Reguläre Arbeitszeit je Wochentag in Stunden</legend><div class="week-inputs">' +
      dayLabels.map((label, i) => numberInput('week' + i, label, r.week[i], 60)).join('') +
      '</div></fieldset>' +
      colorPick(r),
    projects: () =>
      title +
      input('number', 'Projektnummer', r.number, { required: true, maxlength: 32 }) +
      portfolio +
      (isNew && allowed(c.rights, 'tasks')
        ? pick(
            'blueprint',
            'Vorlage für die Aufgaben',
            [
              ['', 'Ohne Vorlage'],
              ['standard', 'Klassischer Projektablauf'],
              ['iterations', 'Zwei Iterationen'],
              ['event', 'Veranstaltung'],
              ...s.projects.filter((x) => x.template).map((x) => [x.id, x.number + ' · ' + x.title]),
            ],
            r.blueprint || '',
            true,
            false,
            'Vorlagen übernehmen Aufgaben, Schritte und interne Abhängigkeiten ohne Buchungen oder Anhänge.'
          )
        : '') +
      pick('manager', 'Projektleitung', personOpts(s, 'Nicht zugewiesen'), r.manager) +
      sponsor +
      interval +
      budget +
      pick('phase', 'Phase', phases, r.phase) +
      pick('method', 'Vorgehen', methods, r.method) +
      priority +
      textArea('objective', 'Projektziel', r.objective, { rows: 2, maxlength: 3000 }) +
      description +
      bool('template', 'Für neue Projekte als Vorlage anbieten', r.template) +
      dealFields(r) +
      section(
        'Vorgängerprojekte',
        checklist(
          asOptions(
            s.projects.filter((x) => x.id !== r.id),
            '',
            (x) => x.number + ' · ' + x.title
          ),
          'requires',
          'Ende vor Projektstart',
          r.requires
        ),
        !!r.requires.length
      ) +
      fieldsHelp(s, t, r) +
      section('Farbe und Symbol', colorPick(r) + iconPick(r)),
    requests: () =>
      title +
      portfolio +
      owner +
      sponsor +
      budget +
      interval +
      description +
      rating('value', 'Nutzen') +
      rating('strategy', 'Strategiebeitrag') +
      rating('urgency', 'Dringlichkeit') +
      rating('effort', 'Aufwand') +
      rating('risk', 'Risiko') +
      (r.status === 'approved'
        ? field('Freigabe', projLink(find(s, 'projects', r.project)))
        : pick(
            'status',
            'Antragsstatus',
            r.status === 'declined'
              ? { declined: 'Abgelehnt', review: 'Erneut einreichen' }
              : { draft: 'Entwurf', review: 'Zur Prüfung einreichen' },
            r.status
          )) +
      (r.reason ? textArea('reason', 'Begründung', r.reason) : '') +
      '<div class="wide" id="score"></div>',
    tasks: () =>
      title +
      proj +
      pick('kind', 'Typ', taskTypes, r.kind) +
      text +
      personField +
      priority +
      interval +
      numberInput('estimate', 'Aufwand in Stunden', r.estimate, 60) +
      pick('status', 'Status', statuses, r.status) +
      field(
        'Fortschritt in %',
        `<input name="progress" type="number" min="0" max="100" step="1" value="${r.progress}" required>`
      ) +
      '<div class="inline-action">' +
      btn('suggest', 'Zuweisung prüfen', 'Users', '', 'small') +
      '</div><div class="wide" id="suggest" hidden></div>' +
      textArea('body', 'Beschreibung', r.body) +
      skills +
      textArea('checks', 'Checkliste', r.checks.map((x) => (x.done ? '[x] ' : '[ ] ') + x.text).join('\n'), {
        rows: 3,
        help: 'Ein Schritt pro Zeile. [x] markiert erledigte Schritte.',
      }) +
      section(
        'Vorgänger · ' + r.depends.length,
        field(
          'Vorgänger filtern',
          '<input type="search" data-find-deps placeholder="Projekt oder Aufgabe">',
          true
        ) +
          checklist(
            asOptions(
              s.tasks.filter((x) => x.id !== r.id),
              '',
              (x) => (find(s, 'projects', x.project)?.number || '') + ' · ' + x.title + ' · ' + fmtDay(x.end)
            ),
            'depends',
            'Diese Aufgaben müssen zuerst abgeschlossen sein.',
            r.depends
          ),
        r.depends.length > 0
      ) +
      fieldsHelp(s, t, r),
    absences: () =>
      title +
      proj +
      personField +
      pick('type', 'Art', categories, r.type) +
      interval +
      numberInput('minutes', 'Stunden pro Tag', r.minutes, 60, '0 reserviert den kompletten Arbeitstag.'),
    logs: () =>
      proj +
      task +
      personField +
      date('day', 'Buchungstag', r.day) +
      numberInput('minutes', 'Stunden', r.minutes, 60, 'Dezimalstunden, z. B. 1,5 für 90 Minuten.') +
      bool('billable', 'Abrechenbar', r.billable, false) +
      numberInput('rate', 'Kostensatz in Euro je Stunde', r.rate, 100) +
      numberInput('billRate', 'Verkauf in Euro je Stunde', r.billRate, 100) +
      memo,
    timers: () =>
      proj +
      task +
      personField +
      bool('billable', 'Abrechenbar', r.billable, false) +
      memo +
      note(
        'Die Uhr läuft bis zum Stoppen weiter, auch wenn du das Fenster schließt. Nach spätestens 24 Stunden solltest du sie aufteilen.'
      ),
    amounts: () =>
      proj +
      pick('kind', 'Art', kinds, r.kind) +
      pick('stage', 'Wert', accountTypes, r.stage) +
      date('day', 'Buchungstag', r.day) +
      numberInput('amount', 'Betrag in Euro', r.amount, 100) +
      input('category', 'Kategorie', r.category, { required: true, wide: true, maxlength: 90 }) +
      memo,
    risks: () =>
      title +
      proj +
      owner +
      date('end', 'Nächste Prüfung', r.end) +
      rating('probability', 'Eintrittsstufe') +
      rating('impact', 'Auswirkung') +
      numberInput('cost', 'Möglicher Schaden in Euro', r.cost, 100) +
      pick('status', 'Status', riskStatus, r.status) +
      textArea('response', 'Gegenmaßnahme', r.response, { maxlength: 4000 }),
    decisions: () =>
      title +
      proj +
      owner +
      date('end', 'Fällig am', r.end) +
      textArea('body', 'Vorlage', r.body) +
      (allowed(c.rights, 'approve')
        ? pick('status', 'Entscheidung', decisionStatus, r.status, true) +
          textArea('resolution', 'Begründung', r.resolution, { maxlength: 4000 })
        : note(esc(decisionStatus[r.status]) + ' · ' + esc(r.resolution))),
    comments: () =>
      proj +
      task +
      pick('author', 'Verfasst von', personOpts(s, 'Projektbüro'), r.author, true) +
      textArea('body', 'Kommentar', r.body, { required: true }) +
      checklist(
        personOpts(s, ''),
        'mentions',
        'Im Kommentar erwähnen',
        r.mentions,
        'Die Personen finden den Beitrag unter Aktivität. Es wird keine Nachricht verschickt.'
      ),
    notes: () => title + proj + task + textArea('body', 'Inhalt', r.body, { rows: 8, required: true }),
    files: () =>
      title +
      proj +
      task +
      field(
        r.versions.length ? 'Neue Version hinzufügen' : 'Datei anhängen',
        '<input type="file" name="upload">',
        true,
        'Maximal 5 MiB je Datei. Dateien verbleiben im gewählten Bereich.'
      ) +
      input('url', 'Weblink oder SharePoint-Adresse', r.url, {
        type: 'url',
        wide: true,
        maxlength: 2048,
        hint: 'https://…',
      }) +
      description +
      (r.versions.length
        ? '<div class="wide"><h3>Versionen</h3>' +
          r.versions
            .map(
              (v, i) =>
                `<div class="list-item"><div class="line"><strong>v${i + 1} · ${esc(v.name)}</strong><small>${fmtTime(v.at)} · ${formatSize(v.size)}</small></div>${iconBtn('download', 'Version ' + (i + 1) + ' speichern', 'Download', r.id + ':' + i)}${r.versions.length > 1 && allowed(c.rights, 'files') ? bool('forget' + i, 'Version ' + (i + 1) + ' entfernen', false, false) : ''}</div>`
            )
            .join('') +
          '</div>'
        : ''),
    nodes: () =>
      title +
      proj +
      pick(
        'parent',
        'Übergeordnete Idee',
        asOptions(
          s.nodes.filter((n) => n.project === r.project && n.id !== r.id),
          'Projekttitel'
        ),
        r.parent,
        true
      ) +
      task +
      textArea('body', 'Gedanken', r.body) +
      colorPick(r),
    baselines: () => title,
  }
  return fields[t]()
}
export function readFields(form, t, r) {
  const row = { ...r }
  const data = new FormData(form)
  for (const name of Object.keys(r)) {
    if (['template', 'billable'].includes(name)) {
      row[name] = data.has(name)
      continue
    }
    if (['depends', 'mentions', 'requires'].includes(name)) {
      row[name] = data.getAll(name)
      continue
    }
    if (name === 'week') {
      row.week = r.week.map((_, i) => minutes(data.get('week' + i)))
      continue
    }
    if (
      !data.has(name) ||
      ['id', 'v', 'at', 'started', 'external', 'source', 'versions', 'items'].includes(name)
    )
      continue
    const raw = String(data.get(name)).trim()
    if (name === 'checks')
      row.checks = raw
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => ({ text: x.replace(/^\[[ xX]?\]\s*/, ''), done: /^\[x\]/i.test(x) }))
    else if (name === 'fields')
      row.fields = raw
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => {
          const sep = x.indexOf('=')
          assert(sep > 0, 'Bitte jedes eigene Feld als Name = Wert eintragen.')
          return { key: x.slice(0, sep).trim(), value: x.slice(sep + 1).trim() }
        })
    else if (['budget', 'rate', 'billRate', 'amount', 'cost', 'cap'].includes(name)) row[name] = amount(raw)
    else if (['minutes', 'estimate'].includes(name)) row[name] = minutes(raw)
    else if (typeof r[name] === 'number') row[name] = decimal(raw)
    else row[name] = raw
  }
  if (t === 'projects') {
    const stage = data.get('dealStage')
    if (stage)
      row.deal = {
        stage,
        amount: amount(data.get('dealAmount')),
        chance: dealOpen({ stage }) ? decimal(data.get('dealChance')) : stage === 'won' ? 100 : 0,
        contact: String(data.get('dealContact')).trim(),
        next: data.get('dealDate'),
        action: String(data.get('dealAction')).trim(),
      }
    else delete row.deal
  }
  if (t === 'tasks' && row.kind === 'milestone') {
    row.end = row.start
    row.estimate = 0
  }
  if (t === 'timers') row.started = Date.now()
  if (t === 'files') row.versions = r.versions.filter((_, i) => !data.has('forget' + i))
  return row
}
export async function versionData(file) {
  assert(file.size > 0 && file.size <= MAXFILE, 'Bitte eine nicht leere Datei bis 5 MiB auswählen.')
  const data = await new Promise((ok, fail) => {
    const reader = new FileReader()
    reader.onload = () => ok(reader.result.split(',')[1])
    reader.onerror = () => fail(new Error('Datei ist nicht lesbar.'))
    reader.readAsDataURL(file)
  })
  return { name: file.name, size: file.size, at: Date.now(), data }
}
function taskMode(form) {
  const fixed = form.elements.kind.value === 'milestone'
  const { estimate, end, start } = form.elements
  for (const el of [estimate, end]) {
    if (fixed && !el.readOnly) {
      el.dataset.was = el.value
      el.readOnly = true
    }
    if (!fixed && el.readOnly) {
      el.value = el.dataset.was || el.value
      el.readOnly = false
    }
  }
  if (fixed) {
    estimate.value = '0'
    end.value = start.value
  }
}
export function attachFields(c, t, r, form) {
  const el = (k) => form.elements.namedItem(k)
  const review = () => {
    if (t !== 'requests') return
    const q = Object.fromEntries(
      ['value', 'strategy', 'risk', 'effort', 'urgency'].map((k) => [k, Number(el(k).value)])
    )
    $('#score', form).innerHTML = '<b>Bewertung</b>' + progress(score(q))
  }
  if (t === 'tasks') taskMode(form)
  if (t === 'projects') updateDeal(form)
  review()
  form.addEventListener('change', (e) => {
    const name = e.target.name
    if (name === 'dealStage') updateDeal(form)
    if (name === 'project') {
      const project = el('project').value
      if (el('task'))
        el('task').innerHTML = options(
          asOptions(
            c.s.tasks.filter((x) => x.project === project),
            'Ohne Aufgabe'
          ),
          ''
        )
      if (el('parent'))
        el('parent').innerHTML = options(
          asOptions(
            c.s.nodes.filter((n) => n.project === project && n.id !== r.id),
            'Projekttitel'
          ),
          ''
        )
    }
    if (name === 'task' && el('task').value && t === 'logs' && r.v == null) {
      const x = find(c.s, 'tasks', el('task').value)
      if (x?.person) {
        el('person').value = x.person
        el('person').dispatchEvent(new Event('change', { bubbles: true }))
      }
    }
    if (name === 'person' && t === 'logs') {
      const p = find(c.s, 'people', el('person').value)
      el('rate').value = decValue(p?.rate || 0, 100)
      el('billRate').value = decValue(p?.billRate || 0, 100)
    }
    if (name === 'upload' && !el('title').value)
      el('title').value = el('upload').files[0]?.name?.slice(0, 180) || ''
    if (t === 'tasks') {
      if (name === 'status')
        el('progress').value = movedTask(
          { progress: Number(el('progress').value) },
          el('status').value
        ).progress
      if (name === 'progress') {
        const pc = Number(el('progress').value)
        el('status').value = pc === 100 ? 'done' : pc === 0 ? 'todo' : pc >= 90 ? 'review' : 'doing'
      }
      taskMode(form)
    }
    if (name === 'start' && el('end') && el('end').value < el('start').value)
      el('end').value = el('start').value
    review()
  })
  form.addEventListener('input', (e) => {
    if (e.target.matches('[data-find-deps]')) {
      for (const box of $$('[name=depends]', form))
        box.closest('label').hidden = !norm(box.parentElement.textContent).includes(norm(e.target.value))
    }
  })
}
export function showSuggest(c) {
  const form = $('#record')
  const row = readFields(form, 'tasks', c.edit.row)
  assert(row.start && row.end && row.end >= row.start, 'Bitte zuerst den Zeitraum eingeben.')
  const target = $('#suggest')
  target.hidden = false
  target.innerHTML =
    note(
      'Sortiert nach passenden Fähigkeiten und freier Kapazität für bis zu 90 Tage. Negative Werte bedeuten Überlastung.'
    ) +
    '<div class="list">' +
    suggestions(c.s, row)
      .map((r) =>
        act(
          'usePerson',
          r.person.id,
          avatar(r.person) +
            '<small>' +
            r.matches +
            ' von ' +
            r.skills +
            ' · ' +
            fmtHours(r.free) +
            ' frei</small>',
          'list-item clickable'
        )
      )
      .join('') +
    '</div>'
  if (!c.s.people.length) target.innerHTML = empty('Noch keine Personen im Team')
}
export function taskDetail(c, id) {
  const { s } = c,
    t = find(s, 'tasks', id)
  assert(t, 'Diese Aufgabe ist nicht mehr verfügbar.')
  const comments = s.comments.filter((v) => v.task === id),
    files = s.files.filter((v) => v.task === id),
    notes = s.notes.filter((v) => v.task === id),
    logs = s.logs.filter((v) => v.task === id),
    blocked = blockers(s, t)
  const checks = t.checks.length
    ? '<h3>Checkliste</h3><div class="checks detail">' +
      t.checks
        .map(
          (k, i) =>
            `<label class="check"><input type="checkbox" data-step="${t.id}:${i}:${t.v}" ${k.done ? 'checked' : ''} ${allowed(c.rights, 'tasks') ? '' : 'disabled'}><span>${esc(k.text)}</span></label>`
        )
        .join('') +
      '</div>'
    : ''
  const body = `<div class="vstack"><div class="between">${projLink(find(s, 'projects', t.project))}${taskChip(t.status)}</div>
 ${blocked.length ? note('Blockiert durch ' + blocked.map((x) => esc(x.title)).join(', '), 'warn', 'Lock') : ''}
 ${progress(t.progress)}${keyval([['Verantwortlich', person(s, t.person)], ['Termin', fmtDay(t.start) + ' – ' + fmtDay(t.end)], ['Geplant', fmtHours(t.estimate)], ['Gebucht', fmtHours(sum(logs, (x) => x.minutes))], ['Priorität', urgency(t.priority)], ['Typ', taskTypes[t.kind]], ...t.fields.map((x) => [x.key, esc(x.value)])])}
 ${t.body ? '<p class="pre">' + esc(t.body) + '</p>' : ''}${t.source ? link(t.source, 'Quelle öffnen') : ''}
 ${checks}${t.depends.length ? '<h3>Vorgänger</h3>' + t.depends.map((k) => taskLink(find(s, 'tasks', k))).join('') : ''}
 ${toolbar(allowed(c.rights, 'plan') ? btn('assign', 'Zuweisen', 'UserRoundCheck', t.id, 'small') : '', allowed(c.rights, 'time') ? btn('linked', 'Zeit buchen', 'Clock', 'logs:' + t.id, 'small') + btn('linked', 'Stoppuhr', 'Play', 'timers:' + t.id, 'small') : '', allowed(c.rights, 'export') ? btn('oneEvent', 'Kalenderdatei', 'CalendarPlus', t.id, 'small') + btn('shareTask', 'Teilen', 'Share2', t.id, 'small') : '')}
 ${blockTitle('Dokumente', allowed(c.rights, 'files') ? btn('linked', 'Datei oder Link', 'Plus', 'files:' + t.id, 'small') : '')}
 ${files.length ? fileList(c, files) : ''}${notes.map((n) => act('edit', 'notes:' + n.id, I('Notebook') + esc(n.title), 'entity')).join('')}
 ${blockTitle('Kommentare', allowed(c.rights, 'comments') ? btn('linked', 'Kommentieren', 'MessageCircle', 'comments:' + t.id, 'small') : '')}${commentList(c, comments)}</div>`
  c.modal(
    t.title,
    body,
    btn('close', 'Schließen') +
      (allowed(c.rights, 'tasks')
        ? btn('edit', 'Bearbeiten', 'Pencil', 'tasks:' + t.id) +
          btn('finish', t.status === 'done' ? 'Wieder öffnen' : 'Abschließen', 'CircleCheck', t.id, 'primary')
        : '')
  )
}
export const draftValues = (form) =>
  Array.from(new FormData(form)).filter(([k, v]) => typeof v === 'string' && k !== 'upload')
export function applyDraft(form, values) {
  for (const el of $$('input,textarea,select', form)) {
    if (!el.name || el.type === 'file') continue
    if (['radio', 'checkbox'].includes(el.type))
      el.checked = values.some(([n, v]) => n === el.name && v === el.value)
    else {
      const pair = values.find(([k]) => k === el.name)
      if (pair) {
        el.value = pair[1]
        if (el.name === 'project') el.dispatchEvent(new Event('change', { bubbles: true }))
      }
    }
  }
}
export function editor(c, t, data = {}, opt = {}) {
  const row = data,
    editing = row.v !== undefined
  const approved =
    t === 'requests' &&
    (row.status === 'approved' || (row.status === 'declined' && !allowed(c.rights, 'approve')))
  const readOnly =
    !allowed(c.rights, t) ||
    approved ||
    (t === 'decisions' && row.status !== 'open' && !allowed(c.rights, 'approve'))
  const title =
    opt.title ||
    (editing ? (readOnly ? names[t] + ' ansehen' : names[t] + ' bearbeiten') : names[t] + ' anlegen')
  const canReview =
    editing &&
    t === 'requests' &&
    row.status === 'review' &&
    allowed(c.rights, 'approve') &&
    allowed(c.rights, 'requests')
  const validation = opt.info || ''
  const foot =
    (editing && !readOnly && t !== 'baselines'
      ? iconBtn('delete', names[t] + ' löschen', 'Trash2', t + ':' + row.id, 'danger-text')
      : '') +
    (canReview ? btn('evaluate', 'Antrag prüfen', 'ClipboardCheck', row.id, 'small') : '') +
    '<span class="spacer"></span>' +
    btn('close', readOnly ? 'Schließen' : 'Abbrechen') +
    (!readOnly
      ? `<button class="btn primary" type="submit" form="record">${I(t === 'timers' ? 'Play' : 'Check', 16)}${esc(opt.submit || (t === 'timers' ? 'Starten' : editing ? 'Speichern' : 'Anlegen'))}</button>`
      : '')
  c.modal(
    title,
    validation +
      `<form id="record"><fieldset class="fields" ${readOnly ? 'disabled' : ''}>${editFields(c, t, row)}</fieldset><p class="form-state" aria-live="polite"></p></form>`,
    foot,
    { wide: ['projects', 'tasks', 'requests'].includes(t) }
  )
  c.edit = { table: t, row, options: opt }
  const form = $('#record')
  attachFields(c, t, row, form)
  if (opt.draft) {
    applyDraft(form, opt.draft.values)
    if (t === 'tasks') taskMode(form)
    if (t === 'projects') updateDeal(form)
    if (t === 'requests') form.dispatchEvent(new Event('change', { bubbles: true }))
  }
  if (t === 'files' && opt.file) $('.form-state', form).textContent = 'Ausgewählt · ' + opt.file.name
  if (readOnly) return
  const draftId = opt.draft?.id || c.s.id + '|' + uid('d')
  const allowDraft = !c.team && !opt.after && !opt.special && c.repo.kind === 'indexeddb'
  let changed = !!opt.draft,
    alive = true,
    delay
  // Nur beim Sperren gilt der ungesicherte Text als verloren gegeben.
  const warn = (event) => c.repo.leaving || event.preventDefault()
  async function persist() {
    clearTimeout(delay)
    if (!allowDraft || !alive || !changed) return
    const draft = {
      area: c.s.id,
      id: draftId,
      at: Date.now(),
      table: t,
      row: { ...row, ...(row.versions ? { versions: [] } : {}) },
      values: draftValues(form),
    }
    try {
      await c.repo.draft(draftId, draft)
      window.removeEventListener('beforeunload', warn)
      if (alive)
        $('.form-state', form).textContent =
          'Entwurf im Browser gesichert' +
          (t === 'files' ? ' · Neue Dateien bitte bei Wiederherstellung erneut wählen.' : '')
    } catch (error) {
      if (!alive) return
      if (error.changed || c.repo.header) window.addEventListener('beforeunload', warn)
      $('.form-state', form).textContent = error.changed
        ? error.message
        : 'Entwurf konnte nicht gesichert werden. Bitte vor dem Verlassen speichern.'
    }
  }
  const update = () => {
    changed = true
    clearTimeout(delay)
    if (allowDraft) delay = setTimeout(persist, 220)
  }
  form.addEventListener('input', update)
  form.addEventListener('change', update)
  if (allowDraft) {
    window.addEventListener('pagehide', persist)
    document.addEventListener('visibilitychange', persist)
  }
  c.onLeave = () => {
    alive = false
    clearTimeout(delay)
    window.removeEventListener('beforeunload', warn)
    window.removeEventListener('pagehide', persist)
    document.removeEventListener('visibilitychange', persist)
    if (allowDraft && changed) c.repo.draft(draftId).catch(() => {})
  }
  c.beforeLeave = async () =>
    !changed ||
    (await c.confirm(
      'Änderungen verwerfen?',
      'Der Entwurf wird geschlossen. Bereits gespeicherte Daten bleiben erhalten.',
      'Verwerfen',
      true
    ))
  c.submit = async () => {
    const edited = readFields(form, t, row)
    if (
      t === 'projects' &&
      row.deal &&
      !edited.deal &&
      !(await c.confirm(
        'Vertriebsangaben entfernen?',
        'Wert, Phase, Kontakt und Wiedervorlage werden aus dem Projekt entfernt.',
        'Entfernen',
        true
      ))
    )
      return
    if (t === 'files') {
      const file = form.elements.upload.files[0] || opt.file
      const removed = row.versions.filter((v) => !edited.versions.includes(v))
      if (
        removed.length &&
        !(await c.confirm(
          'Dateiversionen entfernen?',
          note('Die folgenden Dateien werden aus dem Dokument entfernt.', 'warn') +
            keyval(
              removed.map((v) => [
                'Version ' + (row.versions.indexOf(v) + 1),
                esc(v.name) + ' · ' + fmtTime(v.at),
              ]),
              'vertical'
            ),
          'Entfernen',
          true
        ))
      )
        return
      if (file) edited.versions.push(await versionData(file))
    }
    if (t === 'tasks' && edited.progress >= 100) {
      edited.progress = 100
      edited.status = 'done'
    }
    const ops = [put(t, edited)]
    if (t === 'projects' && !editing && form.elements.blueprint)
      ops.push(...templateOps(c.s, edited, form.elements.blueprint.value))
    if (opt.after) ops.push(...opt.after(edited))
    const message = t === 'timers' ? 'Stoppuhr läuft' : names[t] + (editing ? ' gespeichert' : ' angelegt')
    await c.save(ops, message)
    if (opt.done) opt.done(edited)
  }
}
export function editRow(c, spec) {
  const [t, id] = spec.split(':')
  const r = find(c.s, t, id)
  assert(r, 'Der Eintrag ist nicht mehr verfügbar.')
  editor(c, t, r)
}
export function newRow(c, spec, extra = {}, opt = {}) {
  const [t, id, state] = spec.split(':')
  assert(allowed(c.rights, t), 'Diese Änderung ist für deine Rolle gesperrt.')
  const project =
    id || c.focus || c.visible[0]?.id || c.s.projects.find((p) => p.phase !== 'archived')?.id || ''
  if (
    [
      'tasks',
      'decisions',
      'logs',
      'timers',
      'amounts',
      'files',
      'comments',
      'notes',
      'risks',
      'nodes',
    ].includes(t) &&
    !project
  ) {
    c.modal(
      'Projekt erforderlich',
      '<p>Lege zuerst das Projekt für diesen Eintrag an.</p>',
      btn('close', 'Schließen') +
        (allowed(c.rights, 'structure') ? btn('new', 'Neues Projekt', 'Plus', 'projects', 'primary') : '')
    )
    return
  }
  if (['logs', 'timers', 'absences'].includes(t) && !c.s.people.length) {
    c.modal(
      'Eine Person auswählen',
      '<p>Lege zuerst eine Person mit Arbeitszeit und Stundensatz an.</p>',
      btn('close', 'Schließen') +
        (allowed(c.rights, 'staff') ? btn('new', 'Person anlegen', 'Plus', 'people', 'primary') : '')
    )
    return
  }
  const row = blank(c.s, t, t === 'absences' && !id && !c.focus ? '' : project)
  if ('portfolio' in row && c.portfolio) row.portfolio = c.portfolio
  if (t === 'tasks' && Object.hasOwn(statuses, state)) Object.assign(row, movedTask(row, state))
  if (t === 'comments' && c.me) row.author = c.me
  if ((t === 'logs' || t === 'timers') && c.me && !extra.person) row.person = c.me
  Object.assign(row, extra)
  if (t === 'logs') {
    const p = find(c.s, 'people', row.person)
    row.rate = p?.rate || 0
    row.billRate = p?.billRate || 0
  }
  editor(c, t, row, opt)
}
export function resume(c, draft) {
  const { table: t, row } = draft
  const latest = find(c.s, t, row.id)
  if (row.v != null && latest?.v !== row.v) {
    c.modal(
      'Inzwischen geändert',
      note(
        'Diese Fassung hat sich seit dem Entwurf geändert. Prüfe deinen Text vor einer erneuten Eingabe.',
        'warn'
      ) +
        keyval(
          draft.values.filter(([, v]) => v).map(([k, v]) => [k, esc(v)]),
          'vertical'
        ),
      btn('close', 'Schließen') +
        (latest ? btn('edit', 'Aktuellen Eintrag öffnen', 'Pencil', t + ':' + row.id) : '')
    )
    return
  }
  editor(c, t, latest || row, { draft })
}
export function evaluate(c, id) {
  const r = find(c.s, 'requests', id)
  assert(r?.status === 'review', 'Der Antrag befindet sich nicht mehr in Prüfung.')
  const grant = allowed(c.rights, 'approve') && allowed(c.rights, 'structure')
  const portfolio = find(c.s, 'portfolios', r.portfolio),
    reserved = sum(
      c.s.projects.filter((p) => p.portfolio === r.portfolio && p.phase !== 'archived'),
      (p) => p.budget
    )
  c.modal(
    'Antrag beurteilen',
    blockTitle(r.title) +
      keyval([
        ['Verantwortlich', person(c.s, r.owner)],
        ['Bewertung', score(r) + ' / 100'],
        ['Budget', money(r.budget)],
        ['Zeitraum', fmtDay(r.start) + ' – ' + fmtDay(r.end)],
      ]) +
      (portfolio?.cap && reserved + r.budget > portfolio.cap
        ? note(
            'Die Freigabe übersteigt den Portfoliorahmen um ' +
              money(reserved + r.budget - portfolio.cap) +
              '.',
            'warn'
          )
        : '') +
      '<p class="pre">' +
      esc(r.description) +
      '</p><form id="review">' +
      textArea('reason', 'Begründung', r.reason, {
        maxlength: 4000,
        help: 'Bei einer Ablehnung erforderlich. Die Freigabe legt das geplante Projekt an.',
      }) +
      '</form>',
    btn('close', 'Abbrechen') +
      btn('decline', 'Ablehnen', 'X', id, 'danger') +
      (grant ? btn('approve', 'Projekt freigeben', 'Check', id, 'primary') : '')
  )
  c.review = r
  c.reviewRev = c.s.rev
}
export function assignment(c, id) {
  const t = find(c.s, 'tasks', id)
  assert(t, 'Aufgabe nicht vorhanden.')
  const rows = suggestions(c.s, t)
  c.modal(
    'Aufgabe zuweisen',
    blockTitle(t.title, '', fmtDay(t.start) + ' – ' + fmtDay(t.end) + ' · ' + fmtHours(t.estimate)) +
      note(
        'Freie Kapazität für die ersten 90 Tage des Zeitraums vor Zuweisung. Negative Werte kennzeichnen Überlastung. Fähigkeiten: ' +
          esc(t.skills || 'keine Vorgabe')
      ) +
      table(
        ['Person', 'Treffer', 'Frei', ''],
        rows.map((r) => [
          avatar(r.person),
          r.matches + ' / ' + r.skills,
          fmtHours(r.free),
          t.person === r.person.id
            ? chip('Zugewiesen', 'green')
            : btn('assigned', 'Zuweisen', 'ArrowRight', r.person.id, 'small'),
        ]),
        'Kapazität für die Aufgabe'
      ),
    btn('close', 'Abbrechen')
  )
  c.assignment = t
}
