// Calendar days are ISO strings. Monetary amounts are integer cents, effort is in minutes.
export const DAY = 86400000
export const uid = (prefix = 'r') =>
  prefix +
  '_' +
  (crypto.randomUUID?.().replaceAll('-', '') ||
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''))
export const atDay = (d) => new Date(d + 'T00:00:00.000Z')
export const today = () => localDate(new Date())
export const localDate = (d) =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
export const iso = (d) => d.toISOString().slice(0, 10)
export const addDays = (d, n) => iso(new Date(atDay(d).getTime() + n * DAY))
export const days = (a, b) => Math.round((atDay(b) - atDay(a)) / DAY)
export const monday = (d) => addDays(d, -((atDay(d).getUTCDay() + 6) % 7))
export const month = (d, offset = 0) => {
  const a = atDay(d.slice(0, 7) + '-01')
  a.setUTCMonth(a.getUTCMonth() + offset)
  return iso(a)
}
export const range = (start, n, step = 1) =>
  Array.from({ length: Math.max(0, Math.floor(n)) }, (_, i) => addDays(start, i * step))
export const weekday = (d) => (atDay(d).getUTCDay() + 6) % 7
export const validDay = (s) =>
  typeof s === 'string' &&
  /^(19|20|21)\d{2}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(+atDay(s)) &&
  iso(atDay(s)) === s
export function fmtDay(s, style = 'full') {
  if (!s) return '–'
  const [y, m, d] = s.split('-')
  if (style === 'numeric') return d + '.' + m + '.' + y
  if (style === 'short') return d + '.' + m + '.'
  const opts =
    style === 'long'
      ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
      : style === 'axis'
        ? { month: 'short' }
        : style === 'month'
          ? { month: 'long', year: 'numeric' }
          : style === 'medium'
            ? { day: 'numeric', month: 'short' }
            : { day: 'numeric', month: 'short', year: 'numeric' }
  return new Intl.DateTimeFormat('de-DE', { ...opts, timeZone: 'UTC' })
    .format(atDay(s))
    .replace(/(\p{L})\.(?=\s|$)/gu, '$1')
}
export const fmtTime = (t) =>
  new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(t))
export const fmtHours = (n) => num(n / 60, 2) + ' h'
export const fmtClock = (sec) =>
  [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, Math.floor(sec) % 60]
    .map((t) => String(t).padStart(2, '0'))
    .join(':')
export const num = (n, dec = 1) => Number(n || 0).toLocaleString('de-DE', { maximumFractionDigits: dec })
export function money(v, precise = !!(v % 100)) {
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: precise ? 2 : 0,
    maximumFractionDigits: precise ? 2 : 0,
  }).format(v / 100)
}
export const moneyK = (n) =>
  Math.abs(n) >= 100000000
    ? num(n / 100000000, 2) + ' Mio. €'
    : Math.abs(n) >= 1000000
      ? num(n / 100000, 1) + ' Tsd. €'
      : money(n)
export const perc = (x, y) => (y ? Math.round((x / y) * 100) : 0)
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
export const sum = (xs, f = (x) => x) => xs.reduce((a, x) => a + f(x), 0)
export const unique = (xs) => [...new Set(xs)]
export const index = (xs) => new Map(xs.map((x) => [x.id, x]))
export const find = (s, t, id) => s[t]?.find((x) => x.id === id)
export const labelOf = (x) => x?.title || x?.name || x?.note || x?.category || x?.day || x?.id || '–'
export const norm = (s) =>
  String(s ?? '')
    .toLocaleLowerCase('de')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .trim()
export const contains = (s, q) =>
  norm(q)
    .split(/\s+/)
    .every((w) => norm(s).includes(w))
export const compare = (a, b) =>
  typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a ?? '').localeCompare(String(b ?? ''), 'de', { numeric: true, sensitivity: 'base' })
export const initials = (name) => {
  const parts = (name || '').trim().split(/\s+/)
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts.at(-1)[0] : '')).toLocaleUpperCase('de')
}
export function assert(ok, message) {
  if (!ok) throw new Error(message)
}
// Vom Anwender abgebrochen, also ohne Meldung.
export class Cancelled extends Error {}
// Browser melden eigene Fehler auf Englisch.
export function explain(error) {
  if (error?.name === 'QuotaExceededError')
    return 'Der Browserspeicher ist voll. Erstelle eine Sicherung und gib Speicher frei.'
  if (error instanceof DOMException || error instanceof RangeError)
    return 'Der Browser hat die Aktion abgebrochen. Lade die Seite neu und versuche es noch einmal.'
  return error?.message || 'Die Aktion konnte nicht abgeschlossen werden.'
}
export function decimal(s) {
  const raw = String(s ?? '')
    .trim()
    .replace(/[\s€]/g, '')
  const normalized = raw.includes(',')
    ? raw.replace(/^(\d{1,3}(?:\.\d{3})+)(?=,)/, (p) => p.replaceAll('.', '')).replace(',', '.')
    : raw
  assert(
    /^\d+(?:\.\d{1,2})?$/.test(normalized),
    'Bitte eine positive Zahl mit maximal zwei Nachkommastellen eingeben.'
  )
  return Number(normalized)
}
export const amount = (s) => Math.round(decimal(s) * 100)
export const minutes = (s) => Math.round(decimal(s) * 60)
export function safeUrl(s) {
  if (!s || typeof s !== 'string') return ''
  try {
    const u = new URL(s)
    return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password ? u.href : ''
  } catch {
    return ''
  }
}
export const tables = [
  'portfolios',
  'people',
  'projects',
  'requests',
  'tasks',
  'absences',
  'logs',
  'timers',
  'amounts',
  'risks',
  'decisions',
  'notes',
  'files',
  'comments',
  'nodes',
  'baselines',
]
export const names = {
  portfolios: 'Portfolio',
  people: 'Person',
  projects: 'Projekt',
  requests: 'Antrag',
  tasks: 'Aufgabe',
  absences: 'Kalendereintrag',
  logs: 'Zeitbuchung',
  timers: 'Stoppuhr',
  amounts: 'Finanzposten',
  risks: 'Risiko',
  decisions: 'Entscheidung',
  notes: 'Notiz',
  files: 'Dokument',
  comments: 'Kommentar',
  nodes: 'Idee',
  baselines: 'Basisplan',
}
export const dealStages = {
  lead: 'Interesse',
  offer: 'Angebot',
  talks: 'Verhandlung',
  won: 'Gewonnen',
  lost: 'Verloren',
}
export const dealOpen = (x) => !!x && !['won', 'lost'].includes(x.stage)
export const weightedValue = (x) => (dealOpen(x) ? Math.round((x.amount * x.chance) / 100) : 0)
export const phases = {
  planned: 'Geplant',
  active: 'Laufend',
  hold: 'Pausiert',
  done: 'Abgeschlossen',
  archived: 'Archiviert',
}
export const statuses = { todo: 'Offen', doing: 'In Arbeit', review: 'In Prüfung', done: 'Erledigt' }
export const priorities = { high: 'Hoch', normal: 'Normal', low: 'Niedrig' }
export const methods = { hybrid: 'Hybrid', classic: 'Klassisch', agile: 'Agil' }
export const icons = [
  'Layers',
  'Rocket',
  'Compass',
  'Leaf',
  'Blocks',
  'PanelsTopLeft',
  'Package',
  'Warehouse',
  'Route',
  'Radio',
  'Globe',
  'GraduationCap',
  'Smartphone',
  'Sparkles',
  'Wrench',
  'ShoppingBag',
  'BookOpen',
  'Landmark',
  'Lightbulb',
  'ShoppingCart',
  'FlaskConical',
  'Headphones',
  'ShieldCheck',
  'Cpu',
  'Box',
]
export const colors = [
  'violet',
  'blue',
  'teal',
  'orange',
  'pink',
  'indigo',
  'sky',
  'green',
  'red',
  'amber',
  'slate',
]
export const traffic = { good: 'Im Plan', warn: 'Beobachten', bad: 'Kritisch' }
export const reqStatus = {
  draft: 'Entwurf',
  review: 'In Prüfung',
  approved: 'Freigegeben',
  declined: 'Abgelehnt',
}
export const taskTypes = { task: 'Aufgabe', milestone: 'Meilenstein', issue: 'Problem' }
export const kinds = { expense: 'Ausgabe', income: 'Einnahme' }
export const accountTypes = { plan: 'Plan', actual: 'Ist' }
export const riskStatus = { open: 'Offen', monitor: 'Überwachen', closed: 'Geschlossen' }
export const decisionStatus = { open: 'Ausstehend', yes: 'Angenommen', no: 'Abgelehnt' }
export const categories = { meeting: 'Termin', leave: 'Urlaub', training: 'Fortbildung', other: 'Sonstiges' }
export const rowActions = { create: 'angelegt', edit: 'geändert', delete: 'entfernt' }
export const accessLabels = {
  control: 'Bereich verwalten',
  structure: 'Portfolios und Projekte',
  approve: 'Anträge und Entscheidungen freigeben',
  plan: 'Aufgaben und Pläne',
  staff: 'Team und Kalender',
  time: 'Arbeitszeit',
  money: 'Finanzposten',
  ideas: 'Ideen und Anträge',
  risks: 'Risiken und Beschlüsse',
  discuss: 'Kommentare und Dokumente',
  export: 'Berichte und Daten exportieren',
}
export const grants = Object.keys(accessLabels)
export const permissions = {
  portfolios: 'structure',
  people: 'staff',
  projects: 'structure',
  requests: 'ideas',
  tasks: 'plan',
  logs: 'time',
  timers: 'time',
  amounts: 'money',
  absences: 'staff',
  risks: 'risks',
  decisions: 'risks',
  nodes: 'ideas',
  comments: 'discuss',
  files: 'discuss',
  notes: 'discuss',
  baselines: 'plan',
}
export const allowed = (rights, table) => rights.includes(permissions[table] || table)
export function emptyState(name = 'Arbeitsbereich', demo = false) {
  return {
    schema: 1,
    id: uid('w'),
    rev: 0,
    name,
    demo,
    created: Date.now(),
    updated: Date.now(),
    history: [],
    ...Object.fromEntries(tables.map((t) => [t, []])),
  }
}
export const commonFields = (s, table) =>
  unique(s[table].flatMap((r) => (r.fields || []).map((x) => x.key))).sort(compare)
export function nextNumber(s) {
  let n = 1
  for (const p of s.projects) {
    const v = p.number.match(/^P-(\d+)$/)
    if (v) n = Math.max(n, 1 + Number(v[1]))
  }
  return 'P-' + String(n).padStart(3, '0')
}
export const score = (q) =>
  Math.round(
    ((q.value * 4 + q.strategy * 3 + q.urgency * 2 + (6 - q.effort) * 2 + (6 - q.risk) - 12) / 48) * 100
  )
export const isCurrent = (p) => p.phase !== 'archived' && p.phase !== 'done'
export const dayLabels = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
export const lineCost = (minutes, cents) => Math.round((minutes * cents) / 60)
export const isComplete = (t) => t.status === 'done'
export function taskProgress(t) {
  return isComplete(t) ? 100 : t.progress
}
export function blockers(s, t) {
  return t.depends.map((id) => find(s, 'tasks', id)).filter((p) => p && !isComplete(p))
}
export const defaultWeek = [480, 480, 480, 480, 480, 0, 0]
export function available(
  person,
  s,
  d,
  absent = s.absences.filter((a) => a.person === person.id && a.start <= d && d <= a.end)
) {
  const regular = person.week[weekday(d)]
  return Math.max(0, regular - sum(absent, (x) => x.minutes || regular))
}
export function eventFor(s, project, person = '') {
  const p = find(s, 'projects', project)
  return {
    id: uid(),
    title: '',
    project: project || '',
    start: today(),
    end: today(),
    person: person || p?.manager || '',
    type: 'meeting',
    minutes: 60,
    external: '',
  }
}
export function blank(s, table, project = '', extra = {}) {
  let start = today(),
    p = find(s, 'projects', project),
    person = p?.manager || s.people[0]?.id || '',
    portfolio = p?.portfolio || s.portfolios[0]?.id || ''
  let base = { id: uid(), title: '', project }
  const choices = {
    portfolios: { name: '', goal: '', cap: 0, color: 'violet' },
    people: {
      name: '',
      team: '',
      skills: '',
      email: '',
      role: '',
      week: [...defaultWeek],
      rate: 0,
      billRate: 0,
      color: colors[s.people.length % colors.length],
    },
    projects: {
      number: nextNumber(s),
      title: '',
      portfolio,
      manager: person,
      description: '',
      start,
      end: addDays(start, 90),
      budget: 0,
      method: 'hybrid',
      phase: 'active',
      priority: 'normal',
      fields: [],
      color: colors[s.projects.length % colors.length],
      icon: icons[s.projects.length % icons.length],
      objective: '',
      sponsor: '',
      requires: [],
      template: false,
    },
    requests: {
      title: '',
      description: '',
      portfolio,
      owner: person,
      sponsor: '',
      start,
      end: addDays(start, 90),
      budget: 0,
      effort: 3,
      strategy: 3,
      value: 3,
      urgency: 3,
      risk: 3,
      status: 'review',
      reason: '',
      project: '',
    },
    tasks: {
      ...base,
      body: '',
      kind: 'task',
      person,
      start,
      end: addDays(start, 6),
      estimate: 480,
      status: 'todo',
      priority: 'normal',
      progress: 0,
      depends: [],
      checks: [],
      fields: [],
      group: '',
      skills: '',
      source: '',
    },
    absences: eventFor(s, project, person),
    logs: {
      project,
      task: '',
      person,
      day: start,
      minutes: 60,
      billable: false,
      rate: find(s, 'people', person)?.rate || 0,
      billRate: find(s, 'people', person)?.billRate || 0,
      note: '',
    },
    timers: { project, task: '', person, started: Date.now(), billable: false, note: '' },
    amounts: {
      project,
      day: start,
      kind: 'expense',
      stage: 'actual',
      amount: 0,
      category: 'Sachkosten',
      note: '',
    },
    risks: {
      ...base,
      owner: person,
      probability: 3,
      impact: 3,
      end: addDays(start, 14),
      status: 'open',
      response: '',
      cost: 0,
    },
    decisions: { ...base, owner: person, body: '', resolution: '', status: 'open', end: addDays(start, 14) },
    nodes: { ...base, parent: '', task: '', color: 'violet', body: '' },
    notes: { ...base, task: '', body: '' },
    files: { ...base, task: '', url: '', description: '', versions: [] },
    comments: { project, task: '', author: person, body: '', mentions: [], at: Date.now() },
    baselines: { ...base, at: Date.now(), items: [] },
  }
  assert(tables.includes(table), 'Unbekannte Tabelle.')
  return { id: base.id, ...choices[table], ...extra }
}
