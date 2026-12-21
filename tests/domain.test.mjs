import test from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyState,
  blank,
  grants,
  score,
  validDay,
  days,
  addDays,
  decimal,
  amount,
  minutes,
  monday,
} from '../src/core.js'
import { put, remove, transact, Conflict, parseBackup } from '../src/schema.js'
import { demoState } from '../src/demo.js'
import {
  budgetScenario,
  summary,
  getStats,
  capacity,
  suggestions,
  replan,
  criticalPath,
  series,
  approveRequest,
  templateOps,
  movedTask,
} from '../src/metrics.js'
import { readTool, prepareTool, availableTools, tools } from '../src/tools.js'
import { eventFile, agendaLines } from '../src/calendar-io.js'
import { manifest } from '../tools/outlook.mjs'

const tag = '2026-12-21'
function tiny() {
  const s = emptyState('Test')
  const p = blank(s, 'projects', '', {
    id: 'p',
    title: 'Projekt',
    manager: 'anna',
    start: tag,
    end: addDays(tag, 90),
    budget: 70000,
  })
  const a = blank(s, 'people', '', { name: 'Anna', id: 'anna', rate: 5400, billRate: 8000 })
  const b = blank(s, 'people', '', { name: 'Clara', id: 'clara', rate: 6000, billRate: 9000 })
  const job = blank(s, 'tasks', 'p', {
    id: 'job',
    person: 'anna',
    title: 'Planung',
    estimate: 600,
    start: tag,
    end: addDays(tag, 6),
    progress: 25,
    status: 'doing',
  })
  return transact(s, [put('people', a), put('people', b), put('projects', p), put('tasks', job)])
}
test('Datumsgrenzen und Centgenauigkeit', () => {
  assert.equal(decimal('1.234.567,89'), 1234567.89)
  assert.equal(amount('3,05 €'), 305)
  assert.equal(minutes('1,75'), 105)
  for (const x of ['x', '-1', '1,2.4', '2,008', '1e8']) assert.throws(() => decimal(x))
  assert.equal(isNaN(+new Date(tag)), false)
  assert.equal(days('2026-03-28', '2026-03-30'), 2)
  assert.equal(addDays('2024-02-28', 2), '2024-03-01')
  assert.equal(monday('2026-12-27'), tag)
  for (const d of ['2025-02-29', '2026-12-32', '2026-01-0', 'Heute', '2026-01-01T10:00'])
    assert.equal(validDay(d), false)
})
test('Demodaten und Sicherung an Monats-, Jahres- und Schalttagsgrenzen', () => {
  for (const t of ['2026-01-01', '2024-02-29', '2026-04-30', '2026-12-31', tag]) {
    const s = demoState(t),
      total = summary(s, s.projects, t)
    assert.equal(s.projects.length, 12)
    assert.equal(s.tasks.length, 60)
    assert.deepEqual(parseBackup(JSON.stringify(s)), s)
    assert.ok(total.actual > 0 && total.high.length)
    assert.equal(
      total.health.reduce((a, b) => a + b),
      12
    )
    for (const metric of ['cost', 'revenue', 'hours'])
      assert.equal(series(s, total, 12, metric, t).length, 12)
  }
})
test('Kosten, Verkaufswert, Deckung, Risiken, Ampel und Prognose', () => {
  const s = tiny()
  const change = (t, extra) => put(t, blank(s, t, 'p', extra))
  const saved = transact(s, [
    change('logs', { day: tag, person: 'anna', rate: 5400, billRate: 8500, billable: true, minutes: 120 }),
    change('amounts', { category: 'Honorar', day: tag, amount: 90000, kind: 'income' }),
    change('amounts', { category: 'Material', day: tag, amount: 20000, stage: 'plan' }),
    change('amounts', { category: 'Material', day: tag, amount: 15000 }),
    change('risks', { title: 'Lieferzeit', cost: 50000, probability: 3, impact: 5, end: tag }),
  ])
  const stats = getStats(saved, saved.projects[0], tag)
  assert.equal(stats.progress, 25)
  assert.equal(stats.actual, 25800)
  assert.equal(stats.plan, 74000)
  assert.equal(stats.forecast, 71300)
  assert.equal(stats.billable, 17000)
  assert.equal(stats.revenue, 90000)
  assert.equal(stats.margin, 64200)
  assert.equal(stats.remaining, 44200)
  assert.equal(stats.riskValue, 30000)
  assert.equal(stats.health, 'bad')
  const point = series(saved, summary(saved, saved.projects, tag), 1, 'cost', tag)[0]
  assert.equal(point.actual, 25800)
  assert.equal(point.plan, 74000)
  assert.equal(getStats(s, s.projects[0], tag).health, 'good')
})
test('Mehrere Arbeitszeitkalender, gebuchte Termine und Auslastung', () => {
  const s = tiny()
  const absent = blank(s, 'absences', '', {
    title: 'Blockiert',
    start: tag,
    end: tag,
    person: 'anna',
    minutes: 0,
  })
  const next = transact(s, [put('absences', absent)])
  const a = capacity(next, tag, 7)[0]
  assert.equal(a.planned, 600)
  assert.equal(a.cap, 1920)
  assert.equal(a.over.length, 1)
  assert.equal(a.over[0].day, tag)
  assert.equal(a.cells[0].planned, 120)
  assert.equal(a.cells[0].capacity, 0)
  assert.equal(a.cells[5].planned, 0)
  assert.equal(suggestions(next, next.tasks[0])[0].person.id, 'clara')
  assert.equal(capacity(next, tag, 1)[0].load, null)
  assert.equal(capacity(next, tag, 7, [])[0].planned, 0)
})
test('Stoppuhren, gebuchte Tage und externe Termine sind eindeutig', () => {
  const s = tiny()
  for (const t of ['timers', 'logs', 'absences']) {
    const extra = {
      person: 'anna',
      ...(t === 'logs' ? { minutes: 761 } : t === 'absences' ? { title: 'Abstimmung', external: 'uid' } : {}),
    }
    assert.throws(() => transact(s, [put(t, blank(s, t, 'p', extra)), put(t, blank(s, t, 'p', extra))]))
    assert.equal(s[t].length, 0)
  }
})
test('Konflikte am selben Eintrag, unabhängige Änderungen und kein Überschreiben', () => {
  const s = tiny()
  const p1 = put('projects', { ...s.projects[0], title: 'Neuer Titel' })
  const p2 = put('projects', { ...s.projects[0], title: 'Später' })
  const editTask = put('tasks', { ...s.tasks[0], title: 'Andere Aufgabe' })
  const next = transact(s, [p1])
  assert.throws(() => transact(next, [editTask, p2]), Conflict)
  assert.equal(next.tasks[0].title, 'Planung')
  const latest = transact(next, [editTask])
  assert.deepEqual(
    latest.history.slice(0, 2).map((x) => x.label),
    ['Andere Aufgabe', 'Neuer Titel']
  )
  assert.throws(() => transact(latest, [remove('projects', latest.projects[0])]))
  assert.throws(() => transact(latest, [remove('people', latest.people[0])]))
  assert.throws(() => transact(latest, [put('tasks', { ...latest.tasks[0], extra: 'bad' })]))
  assert.throws(() => parseBackup('{"schema":1,"__proto__":{}}'))
})
test('Terminabhängigkeiten, Planung und Abschlusssperren im Verbund', () => {
  let s = tiny()
  const second = blank(s, 'tasks', 'p', {
    title: 'Freigabe',
    start: addDays(tag, 1),
    end: addDays(tag, 1),
    kind: 'milestone',
    estimate: 0,
    depends: ['job'],
  })
  s = transact(s, [put('tasks', second)])
  const [a, b] = s.tasks
  assert.throws(() => transact(s, [put('tasks', { ...a, depends: [b.id] })]), /Kreis/)
  assert.throws(() => transact(s, [put('tasks', movedTask(b, 'done'))]), /Voraussetzungen/)
  assert.deepEqual(criticalPath(s.tasks), { ids: ['job', b.id], duration: 8 })
  assert.equal(replan(s, 'p')[0].start, '2026-12-28')
  assert.equal(getStats(s, s.projects[0], tag).conflicting.length, 1)
  s = transact(
    s,
    replan(s, 'p').map((t) => put('tasks', t))
  )
  assert.equal(getStats(s, s.projects[0], tag).conflicting.length, 0)
  s = transact(
    s,
    s.tasks.map((t) => put('tasks', movedTask(t, 'done')))
  )
  assert.equal(getStats(s, s.projects[0], tag).progress, 100)
  assert.throws(() => transact(s, [put('tasks', movedTask(s.tasks[0], 'doing'))]))
})
test('Freigabe ist eine atomare Entscheidung mit neuem Projekt', () => {
  let s = tiny()
  const draft = blank(s, 'requests', '', {
    title: 'Beantragt',
    effort: 1,
    risk: 1,
    strategy: 5,
    value: 5,
    urgency: 5,
  })
  assert.equal(score(draft), 100)
  s = transact(s, [put('requests', draft)])
  const ops = approveRequest(s, s.requests[0])
  assert.throws(() => transact(s, ops, { rights: ['ideas', 'structure'] }))
  assert.throws(() => transact(s, [ops[0]]))
  const result = transact(s, ops)
  assert.equal(result.requests[0].project, result.projects[1].id)
  assert.throws(() => transact(result, ops), Conflict)
  assert.throws(() => transact(result, [remove('requests', result.requests[0])]))
})
test('Kopiervorlagen erzeugen eigene, intern verknüpfte Aufgaben', () => {
  for (const name of ['standard', 'iterations', 'event', 'p']) {
    const s = tiny(),
      p = blank(s, 'projects', '', { title: 'Kopie', start: tag, end: addDays(tag, 90) })
    const rows = templateOps(s, p, name)
    const copied = transact(s, [put('projects', p), ...rows])
    assert.equal(copied.tasks.length, name === 'p' ? 2 : 7)
    const merged = copied.tasks.slice(1)
    assert(merged.every((t) => t.status === 'todo' && t.id !== 'job' && t.start >= p.start && t.end <= p.end))
    if (name !== 'p') assert.deepEqual(merged.at(-1).depends, [merged.at(-2).id])
  }
})
test('WebMCP-Fragen liefern paginierte, eingeschränkte Ergebnisse', () => {
  const s = demoState(tag)
  s.people[0].email = 'unsichtbar@example.invalid'
  s.projects[0].description = 'Keine Freigabe'
  s.tasks[0].body = 'Streng intern'
  const reads = availableTools(grants, false)
  assert.equal(reads.length, 11)
  assert.equal(availableTools(['plan'], true).length, 0)
  assert.equal(availableTools(['export', 'plan'], true).length, 13)
  for (const t of reads) {
    const payload = readTool(s, t)
    assert(!/unsichtbar@|Keine Freigabe|Streng intern|@Mila/.test(JSON.stringify(payload)))
    assert.throws(() => readTool(s, t, { unexpected: 1 }))
    if (t.inputSchema.properties.limit) assert.throws(() => readTool(s, t, { limit: 101 }))
  }
  const projects = tools.find((t) => t.name === 'pmo_projects')
  assert.equal(readTool(s, projects, { limit: 2 }).next, 2)
  assert.equal(readTool(s, projects, { q: 'kundenPORTAL' }).items[0].id, 'p1')
  assert.throws(() => readTool(s, projects, { portfolio: 'xyz' }))
})
test('Alle sechs Schreibvorschläge prüfen die Rolle und verändern erst nach Freigabe Daten', () => {
  const s = tiny()
  const args = {
    create_task: { title: 'Abnahme', start: tag, end: tag, project: 'p', kind: 'milestone' },
    change_task: { task: 'job', version: 1, status: 'review' },
    add_request: { title: 'Antrag', budgetCents: 65000, start: tag, end: tag },
    create_project: { title: 'Plan', budgetCents: 1200, start: tag, end: tag },
    add_risk: { project: 'p', title: 'Risiko', end: tag, probability: 1, impact: 3 },
    log_time: { project: 'p', day: tag, person: 'anna', minutes: 35 },
  }
  for (const [name, value] of Object.entries(args)) {
    const spec = tools.find((t) => t.name === 'pmo_' + name)
    assert.throws(() => prepareTool(s, spec, value, ['export']))
    assert.throws(() => prepareTool(s, spec, { ...value, hidden: true }, grants))
    const { ops, details } = prepareTool(s, spec, value, grants)
    assert(details.length > 1)
    assert.equal(s.rev, 1)
    assert.equal(transact(s, ops).rev, 2)
  }
})
test('iCalendar maskiert Zeilen, faltet Unicode und trennt Tagesanteile', () => {
  const title = 'Ä 😀 '.repeat(24) + '\nEND:VEVENT,;'
  const ics = eventFile('s', [{ title, start: tag, end: '2026-12-31', v: 3, id: 'w' }])
  assert(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75))
  assert(ics.includes('DTEND;VALUE=DATE:20270101'))
  assert.equal(ics.split('\r\nEND:VEVENT').length, 2)
  assert(ics.replaceAll('\r\n ', '').includes('\\nEND:VEVENT\\,\\;'))
  const result = agendaLines(
    'Gespräch',
    'i1',
    new Date(2026, 11, 21, 23, 43),
    new Date(2026, 11, 22, 0, 19),
    false
  )
  assert.deepEqual(
    result.map((x) => x.minutes),
    [17, 19]
  )
  assert.equal(agendaLines('Frei', 'i2', tag, '2026-12-23', true)[0].end, '2026-12-22')
})
test('Outlook-Manifest verlangt HTTPS und nur Zugriff auf das gewählte Element', () => {
  for (const url of ['http://pmo.example/', 'https://x:y@pmo.example/', 'https://pmo.example/#a'])
    assert.throws(() => manifest(url))
  const text = manifest('https://pmo.example/add-in/')
  assert(text.includes('<Permissions>ReadItem</Permissions>'))
  assert(text.includes('https://pmo.example/add-in/index.html'))
  assert(!text.includes('ReadWrite'))
})

test('Personenvorschläge ziehen nur die ursprüngliche Buchung im betrachteten Zeitraum ab', () => {
  const s = tiny()
  const a = s.tasks[0],
    job = blank(s, 'tasks', 'p', {
      id: 'weiter',
      title: 'Unabhängige Belegung',
      person: 'anna',
      start: tag,
      end: addDays(tag, 2),
      estimate: 330,
    })
  const v = transact(s, [put('tasks', job)])
  for (const task of [
    { ...a, estimate: 4800 },
    { ...a, person: 'clara' },
    { ...a, start: addDays(tag, 7), end: addDays(tag, 13) },
    { ...a, end: addDays(tag, 250), estimate: 60000 },
  ]) {
    const rows = suggestions(v, task)
    const baseline = capacity(
      { ...v, tasks: v.tasks.filter((t) => t.id !== a.id) },
      task.start,
      Math.min(days(task.start, task.end) + 1, 90)
    )
    for (const item of rows) {
      const expected = baseline.find((r) => r.person.id === item.person.id)
      assert.equal(item.free, expected.free)
      assert.equal(item.planned, expected.planned)
      assert.ok(item.free <= item.cap)
    }
  }
  assert.throws(() => suggestions(s, { ...a, start: addDays(a.end, 1) }), /Beginn/)
})

test('Antragsbudgets werden separat je Portfolio und ohne Freigabe simuliert', () => {
  const s = demoState(tag)
  const one = s.portfolios[0].id,
    two = s.portfolios[1].id
  const req = (id, portfolio, budget, status = 'review') => ({
    id,
    title: 'Antrag ' + id,
    status,
    portfolio,
    budget,
  })
  s.requests = [
    req('r1', one, 250),
    req('r2', one, 760),
    req('r3', two, 420),
    req('r4', '', 120),
    req('r5', one, 880, 'draft'),
  ]
  s.projects = [
    { phase: 'archived', portfolio: one, budget: 3000 },
    { phase: 'finished', portfolio: one, budget: 60 },
    { phase: 'active', portfolio: '', budget: 90 },
  ]
  s.portfolios[0].cap = 1000
  s.portfolios[1].cap = 0
  const prior = structuredClone(s)
  const all = budgetScenario(s)
  const group = (id) => all.find((g) => g.id === id)
  assert.equal(group(one).proposed, 1010)
  assert.equal(group(one).count, 2)
  assert.equal(group(one).remaining, -70)
  assert.equal(group(two).remaining, null)
  assert.equal(group('').total, 210)
  const read = (requests) =>
    readTool(
      s,
      tools.find((t) => t.name === 'pmo_scenario'),
      { portfolio: one, requests }
    )
  assert.equal(read(['r1']).items[0].remainingCents, 690)
  assert.equal(read([]).items[0].remainingCents, 940)
  for (const bad of ['r1', null, [2], ['r1', 'r1'], ['r5'], ['r3'], ['r7'], ['r4'], Array(101).fill('r1')])
    assert.throws(() => read(bad))
  assert.deepEqual(s, prior)
})
