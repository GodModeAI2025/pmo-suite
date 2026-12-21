import {
  dealStages,
  dealOpen,
  grants,
  allowed,
  categories,
  methods,
  taskTypes,
  priorities,
  statuses,
  accountTypes,
  kinds,
  reqStatus,
  decisionStatus,
  riskStatus,
  phases,
  colors,
  icons,
  tables,
  names,
  norm,
  labelOf,
  uid,
  assert,
  validDay,
  days,
  safeUrl,
  index,
  sum,
} from './core.js'
const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const integer = (n, max = 1e11, min = 0) => Number.isSafeInteger(n) && n >= min && n <= max
const text = (s, n = 240, required = false) =>
  typeof s === 'string' && s.length <= n && (!required || !!s.trim()) && !s.includes('\0')
const id = (x) =>
  typeof x === 'string' &&
  /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,69}$/.test(x) &&
  !['constructor', 'prototype'].includes(x)
const member = (x, m) => typeof x === 'string' && Object.hasOwn(m, x)
const inRange = (x) => integer(x, 5, 1)
const dateSpan = (r, limit = 7305) =>
  validDay(r.start) && validDay(r.end) && r.end >= r.start && days(r.start, r.end) <= limit
const distinct = (a) => new Set(a).size === a.length
export const MAXFILE = 5 * 1024 * 1024
export const MAXTOTAL = 24 * 1024 * 1024
export const MAXJSON = 42 * 1024 * 1024
const cleanKeys = (o, str) => obj(o) && Object.keys(o).every((k) => str.split(' ').includes(k))
const fields = {
  portfolios: 'name goal cap color',
  people: 'name team skills email role week rate billRate color',
  projects:
    'title number portfolio manager description start end budget method phase priority fields color icon objective sponsor requires template',
  requests:
    'title description portfolio owner sponsor start end budget effort strategy value urgency risk status reason project',
  tasks:
    'title project body kind person start end estimate status priority progress depends checks fields group skills source',
  absences: 'title project start end person type minutes external',
  logs: 'project task person day minutes billable rate billRate note',
  timers: 'project task person started billable note',
  amounts: 'project day kind stage amount category note',
  risks: 'project title owner probability impact end status response cost',
  decisions: 'project title owner body resolution status end',
  nodes: 'project title parent task color body',
  notes: 'project title task body',
  files: 'project title task url description versions',
  comments: 'project task author body mentions at',
  baselines: 'project title at items',
}
const textField = {
  name: 110,
  title: 180,
  number: 32,
  goal: 2000,
  skills: 320,
  team: 90,
  email: 254,
  role: 100,
  description: 10000,
  objective: 3000,
  sponsor: 120,
  body: 20000,
  reason: 4000,
  group: 120,
  source: 750,
  external: 750,
  note: 1600,
  category: 90,
  response: 4000,
  resolution: 4000,
}
const required = new Set(['title', 'name', 'number', 'category'])
function extraFields(a) {
  return (
    Array.isArray(a) &&
    a.length <= 40 &&
    a.every((x) => cleanKeys(x, 'key value') && text(x.key, 60, true) && text(x.value, 600)) &&
    distinct(a.map((x) => norm(x.key)))
  )
}
function depList(a) {
  return Array.isArray(a) && a.length <= 1000 && a.every(id) && distinct(a)
}
function personWeek(r) {
  return Array.isArray(r.week) && r.week.length === 7 && r.week.every((m) => integer(m, 1440))
}
export function sortGraph(rows, prop, category) {
  const byId = index(rows),
    degrees = new Map(),
    edges = new Map()
  const available = []
  for (const row of rows) {
    const ps = prop === 'parent' ? (row.parent ? [row.parent] : []) : row[prop]
    assert(depList(ps), 'Die Verknüpfungen sind ungültig oder doppelt.')
    degrees.set(row.id, ps.length)
    if (!ps.length) available.push(row)
    for (const k of ps) {
      assert(byId.has(k), category + ' verweist auf einen fehlenden Eintrag.')
      if (!edges.has(k)) edges.set(k, [])
      edges.get(k).push(row)
    }
  }
  for (let i = 0; i < available.length; i++) {
    for (const to of edges.get(available[i].id) || []) {
      degrees.set(to.id, degrees.get(to.id) - 1)
      if (!degrees.get(to.id)) available.push(to)
    }
  }
  assert(
    available.length === rows.length,
    'Die Abhängigkeiten bilden einen Kreis. Prüfe die Verknüpfungen im Bereich „' + category + '“.'
  )
  return available
}
function fileVersion(v) {
  return (
    cleanKeys(v, 'name size data at') &&
    text(v.name, 220, true) &&
    !/[\\/]/.test(v.name) &&
    integer(v.size, MAXFILE, 1) &&
    integer(v.at, 9e12, 1) &&
    typeof v.data === 'string' &&
    v.data.length === Math.ceil(v.size / 3) * 4 &&
    /^[a-zA-Z0-9+/]+={0,2}$/.test(v.data) &&
    (v.data.length / 4) * 3 - (v.data.endsWith('==') ? 2 : v.data.endsWith('=') ? 1 : 0) === v.size
  )
}
const auditOk = (e) =>
  cleanKeys(e, 'id rev at who action table label row project count') &&
  id(e.id) &&
  integer(e.rev) &&
  integer(e.at, 9e12, 1) &&
  text(e.who, 120, true) &&
  ['create', 'edit', 'delete', 'group'].includes(e.action) &&
  tables.includes(e.table) &&
  text(e.label, 240, true) &&
  id(e.row) &&
  (!e.project || id(e.project)) &&
  integer(e.count, 5001, 1)
export function validate(s) {
  assert(
    cleanKeys(s, 'id schema rev name updated created demo history ' + tables.join(' ')) &&
      s.schema === 1 &&
      id(s.id) &&
      integer(s.rev) &&
      text(s.name, 90, true) &&
      typeof s.demo === 'boolean' &&
      integer(s.updated, 9e12, 1) &&
      integer(s.created, 9e12, 1),
    'Kein gültiger PMO-Arbeitsbereich der Version 1.'
  )
  assert(
    Array.isArray(s.history) && s.history.length <= 500 && s.history.every(auditOk),
    'Der Änderungsverlauf ist ungültig.'
  )
  const store = {}
  for (const t of tables) {
    assert(
      Array.isArray(s[t]) &&
        s[t].length <= 20000 &&
        s[t].every((r) => obj(r) && id(r.id) && integer(r.v, s.rev)),
      'Die Daten für „' + names[t] + '“ sind unvollständig oder zu umfangreich.'
    )
    store[t] = index(s[t])
    assert(store[t].size === s[t].length, 'Doppelte Kennung bei „' + names[t] + '“.')
  }
  const ref = (key, val, empty = false) => (empty && val === '') || store[key].has(val)
  let total = 0
  for (const table of tables) {
    const keys = fields[table].split(' '),
      valid = new Set([...keys, 'id', 'v'])
    if (table === 'projects') valid.add('deal')
    for (const r of s[table]) {
      const prefix = names[table] + ' „' + String(labelOf(r)).slice(0, 55) + '“'
      const ok = (b, msg = 'Bitte Werte und Pflichtfelder prüfen.') => assert(b, prefix + ' – ' + msg)
      ok(
        Object.keys(r).every((k) => valid.has(k)) && keys.every((k) => Object.hasOwn(r, k)),
        'Unbekannte oder fehlende Felder.'
      )
      for (const k of keys)
        if (Object.hasOwn(textField, k))
          ok(
            text(r[k], textField[k], required.has(k)),
            'Bitte Länge und Inhalt prüfen (' + k + ', höchstens ' + textField[k] + ' Zeichen).'
          )
      if ('color' in r) ok(colors.includes(r.color))
      if ('portfolio' in r)
        ok(
          ref('portfolios', r.portfolio, true),
          'Das verknüpfte Portfolio fehlt. Ordne den Eintrag zuerst neu zu.'
        )
      if ('project' in r)
        ok(
          ref('projects', r.project, ['requests', 'absences'].includes(table)),
          'Das zugehörige Projekt fehlt. Archiviere verknüpfte Projekte, statt sie zu löschen.'
        )
      for (const k of ['manager', 'person', 'owner', 'author'])
        if (k in r)
          ok(
            ref('people', r[k], !['logs', 'timers', 'absences'].includes(table)),
            'Die zugeordnete Person fehlt. Prüfe Team und Verknüpfungen.'
          )
      if ('task' in r)
        ok(
          ref('tasks', r.task, true) && (!r.task || store.tasks.get(r.task).project === r.project),
          'Die verknüpfte Aufgabe fehlt oder gehört zu einem anderen Projekt.'
        )
      if ('fields' in r)
        ok(extraFields(r.fields), 'Eigene Felder benötigen eindeutige Namen. Höchstens 40 Felder.')
      if ('start' in r)
        ok(
          dateSpan(r, table === 'absences' ? 366 : table === 'tasks' ? 3652 : 7305),
          'Bitte einen gültigen Zeitraum mit Start vor oder am Ende wählen.'
        )
      if ('budget' in r) ok(integer(r.budget), 'Ungültiges Budget.')
      switch (table) {
        case 'portfolios':
          ok(integer(r.cap))
          break
        case 'people':
          ok(
            personWeek(r) &&
              integer(r.rate, 10000000) &&
              integer(r.billRate, 10000000) &&
              (!r.email || /^[^@\s]+@[^@\s]+$/.test(r.email)),
            'Arbeitszeiten, E-Mail und Stundensätze prüfen.'
          )
          break
        case 'projects':
          if ('deal' in r) {
            const x = r.deal
            ok(
              cleanKeys(x, 'stage chance amount contact next action') &&
                member(x.stage, dealStages) &&
                integer(x.chance, 100) &&
                integer(x.amount) &&
                text(x.contact, 120) &&
                text(x.action, 180) &&
                (x.next === '' || validDay(x.next)),
              'Vertriebsphase, Wert, Wahrscheinlichkeit und Wiedervorlage prüfen.'
            )
            ok(
              !!r.sponsor.trim(),
              'Bitte für ein Vertriebsprojekt den Auftraggeber oder Interessenten angeben.'
            )
            ok(
              dealOpen(x) || x.chance === (x.stage === 'won' ? 100 : 0),
              'Der Abschluss muss zur Wahrscheinlichkeit passen.'
            )
          }
          ok(
            member(r.phase, phases) &&
              member(r.method, methods) &&
              member(r.priority, priorities) &&
              icons.includes(r.icon) &&
              typeof r.template === 'boolean' &&
              depList(r.requires),
            'Projektphase, Verfahren, Priorität und Abhängigkeiten prüfen.'
          )
          break
        case 'requests':
          ok(
            member(r.status, reqStatus) &&
              [r.effort, r.strategy, r.value, r.urgency, r.risk].every(inRange) &&
              (r.status === 'approved') === !!r.project &&
              (r.status !== 'declined' || !!r.reason.trim()),
            'Bitte Bewertung, Projekt und Begründung prüfen.'
          )
          break
        case 'tasks':
          ok(
            member(r.status, statuses) &&
              member(r.kind, taskTypes) &&
              member(r.priority, priorities) &&
              integer(r.estimate, 6000000) &&
              integer(r.progress, 100) &&
              (r.status === 'done') === (r.progress === 100) &&
              (r.status !== 'todo' || r.progress === 0),
            'Status, Aufwand und Fortschritt passen nicht zusammen.'
          )
          ok(
            r.kind !== 'milestone' || (r.end === r.start && r.estimate === 0),
            'Ein Meilenstein liegt auf einem Tag und hat keinen eigenen Aufwand.'
          )
          ok(
            depList(r.depends) &&
              Array.isArray(r.checks) &&
              r.checks.length <= 150 &&
              r.checks.every(
                (c) => cleanKeys(c, 'text done') && text(c.text, 350, true) && typeof c.done === 'boolean'
              ),
            'Abhängigkeiten oder Checkliste prüfen.'
          )
          if (r.status === 'done')
            ok(
              r.depends.every((key) => store.tasks.get(key)?.status === 'done') &&
                r.checks.every((c) => c.done),
              'Erst alle Voraussetzungen und Schritte abschließen. Beim Wiederöffnen einer Voraussetzung zuerst die Nachfolger öffnen.'
            )
          break
        case 'absences':
          ok(member(r.type, categories) && integer(r.minutes, 1440))
          break
        case 'logs':
          ok(
            validDay(r.day) &&
              integer(r.minutes, 1440, 1) &&
              integer(r.rate, 10000000) &&
              integer(r.billRate, 10000000) &&
              typeof r.billable === 'boolean',
            'Gültiges Datum und eine Dauer zwischen einer Minute und 24 Stunden angeben.'
          )
          break
        case 'timers':
          ok(integer(r.started, 9e12, 1) && typeof r.billable === 'boolean')
          break
        case 'amounts':
          ok(
            validDay(r.day) &&
              member(r.kind, kinds) &&
              member(r.stage, accountTypes) &&
              integer(r.amount, 1e11, 1),
            'Datum und Betrag von mindestens einem Cent angeben.'
          )
          break
        case 'risks':
          ok(
            member(r.status, riskStatus) &&
              validDay(r.end) &&
              inRange(r.probability) &&
              inRange(r.impact) &&
              integer(r.cost)
          )
          break
        case 'decisions':
          ok(
            member(r.status, decisionStatus) &&
              validDay(r.end) &&
              (r.status === 'open' || !!r.resolution.trim()),
            'Für eine Entscheidung ist eine Begründung erforderlich.'
          )
          break
        case 'comments':
          ok(
            text(r.body, 20000, true) &&
              depList(r.mentions) &&
              r.mentions.every((key) => store.people.has(key)) &&
              integer(r.at, 9e12, 1),
            'Kommentar und erwähnte Personen prüfen.'
          )
          break
        case 'notes':
          ok(text(r.body, 20000, true), 'Bitte einen Notiztext eingeben.')
          break
        case 'nodes':
          ok(
            !r.parent || store.nodes.get(r.parent)?.project === r.project,
            'Die übergeordnete Idee muss im selben Projekt bestehen.'
          )
          break
        case 'files':
          ok(
            Array.isArray(r.versions) &&
              r.versions.length <= 12 &&
              r.versions.every(fileVersion) &&
              text(r.url, 2048) &&
              (!r.url || safeUrl(r.url)) &&
              (!!r.url || r.versions.length > 0),
            'Ein Weblink oder eine Datei bis 5 MiB ist nötig. Maximal zwölf Versionen.'
          )
          total += sum(r.versions, (v) => v.size)
          break
        case 'baselines':
          ok(
            integer(r.at, 9e12, 1) &&
              Array.isArray(r.items) &&
              r.items.length <= 5000 &&
              r.items.every(
                (i) =>
                  cleanKeys(i, 'id title start end estimate') &&
                  id(i.id) &&
                  text(i.title, 180, true) &&
                  dateSpan(i) &&
                  integer(i.estimate, 6000000)
              )
          )
          break
      }
    }
  }
  assert(total <= MAXTOTAL, 'Die Dokumente belegen mehr als 24 MiB. Bitte ältere Versionen entfernen.')
  assert(distinct(s.projects.map((p) => norm(p.number))), 'Diese Projektnummer ist schon vergeben.')
  assert(distinct(s.portfolios.map((p) => norm(p.name))), 'Ein Portfolio mit diesem Namen existiert bereits.')
  assert(distinct(s.timers.map((t) => t.person)), 'Für diese Person läuft bereits eine Stoppuhr.')
  assert(
    distinct(s.absences.filter((a) => a.external).map((a) => a.person + '|' + a.external)),
    'Dieser Termin ist bereits im Kalender.'
  )
  assert(
    distinct(s.requests.map((a) => a.project).filter(Boolean)),
    'Für dieses Projekt existiert bereits ein freigegebener Antrag.'
  )
  const used = new Map()
  for (const r of s.logs) {
    const key = r.person + ':' + r.day
    used.set(key, (used.get(key) || 0) + r.minutes)
    assert(used.get(key) <= 1440, 'Eine Person kann höchstens 24 Stunden je Tag buchen.')
  }
  sortGraph(s.tasks, 'depends', 'Aufgaben')
  sortGraph(s.nodes, 'parent', 'Ideen')
  sortGraph(s.projects, 'requires', 'Projekte')
  return s
}
export function parseBackup(raw) {
  assert(
    typeof raw === 'string' && raw.length <= MAXJSON,
    'Datei zu groß. Bitte eine PMO-Sicherung bis 42 MiB verwenden.'
  )
  let v
  try {
    v = JSON.parse(raw)
  } catch {
    throw new Error('Diese Datei enthält keine lesbare JSON-Sicherung.')
  }
  const s = validate(v)
  assert(new TextEncoder().encode(raw).length <= MAXJSON, 'Die Sicherung überschreitet 42 MiB.')
  return s
}
export const put = (table, row) => ({ table, id: row.id, expected: row.v ?? null, row })
export const remove = (table, row) => ({ table, id: row.id, expected: row.v, row: null })
export class Conflict extends Error {
  constructor(
    message = 'Der Eintrag wurde inzwischen geändert. Dein Entwurf bleibt offen. Bitte prüfe beide Fassungen.'
  ) {
    super(message)
    this.name = 'Conflict'
  }
}
export function transact(s, ops, ctx = {}) {
  const rights = ctx.rights || grants,
    who = ctx.who || 'Lokal',
    rev = s.rev + 1
  assert(
    Array.isArray(ops) && ops.length > 0 && ops.length <= 5000,
    'Bitte 1 bis 5.000 Änderungen gleichzeitig wählen.'
  )
  const used = new Set(),
    pending = new Map()
  for (const op of ops) {
    const { table: t, id: key, row: r, expected } = op
    assert(
      tables.includes(t) && id(key) && !used.has(t + ':' + key),
      'Änderung ist ungültig oder enthält doppelte Einträge.'
    )
    used.add(t + ':' + key)
    assert(allowed(rights, t), 'Deine Rolle erlaubt diese Änderung nicht.')
    if (!pending.has(t)) pending.set(t, index(s[t]))
    const m = pending.get(t),
      old = m.get(key)
    if ((old?.v ?? null) !== expected) throw new Conflict()
    assert(r === null ? !!old : obj(r) && r.id === key, 'Datensatz und Kennung stimmen nicht überein.')
    if (t === 'requests') {
      const closed = (v) => ['approved', 'declined'].includes(v?.status)
      if (closed(old) || closed(r))
        assert(allowed(rights, 'approve'), 'Zum Entscheiden ist eine Freigaberolle erforderlich.')
      if (old?.status === 'approved')
        assert(false, 'Ein freigegebener Antrag bleibt als Entscheidungsnachweis erhalten.')
      if (r?.status === 'approved')
        assert(
          old?.status === 'review' &&
            ops.some((x) => x.table === 'projects' && x.id === r.project && x.expected === null && x.row),
          'Eine Freigabe erfordert einen eingereichten Antrag und ein neues Projekt.'
        )
    }
    if (t === 'decisions' && ((r && r.status !== 'open') || (old && old.status !== 'open')))
      assert(allowed(rights, 'approve'), 'Für den Beschluss fehlt die Freigabe.')
    if (t === 'baselines' && old && r) assert(false, 'Basispläne werden als neue Version gesichert.')
    if (r) m.set(key, { ...r, v: rev })
    else m.delete(key)
  }
  const next = { ...s, rev, updated: Date.now() }
  for (const [t, m] of pending) next[t] = Array.from(m.values())
  const history = ops.slice(0, 500).map((op) => {
    const t = op.table,
      r = op.row || s[t].find((x) => x.id === op.id)
    return {
      id: uid(),
      rev,
      at: next.updated,
      who,
      action: !op.row ? 'delete' : op.expected == null ? 'create' : 'edit',
      table: t,
      row: r.id,
      label: labelOf(r).trim().slice(0, 220) || names[t],
      project: t === 'projects' ? r.id : r.project || '',
      count: ops.length,
    }
  })
  next.history = [...history, ...s.history].slice(0, 500)
  validate(next)
  assert(
    new TextEncoder().encode(JSON.stringify(next)).length <= MAXJSON,
    'Der Bereich ist größer als 42 MiB. Reduziere die Anhänge oder lege einen neuen Bereich an.'
  )
  return next
}
