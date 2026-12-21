import {
  sum,
  index,
  lineCost,
  isComplete,
  isCurrent,
  addDays,
  days,
  month,
  weekday,
  fmtDay,
  perc,
  today,
  range,
  compare,
  available,
  assert,
  uid,
  find,
  blank,
  nextNumber,
  norm,
} from './core.js'
import { sortGraph, put } from './schema.js'
export function costLine(log) {
  return lineCost(log.minutes, log.rate)
}
export function salesLine(log) {
  return log.billable ? lineCost(log.minutes, log.billRate) : 0
}
const fromPortfolio = (project, scope) => !scope || project.portfolio === scope
export const scopeProjects = (s, scope, all = false) =>
  s.projects.filter((p) => fromPortfolio(p, scope) && (all || p.phase !== 'archived'))
export function scoped(s, projects, table) {
  const ids = new Set(projects.map((p) => p.id))
  return s[table].filter((r) => ids.has(r.project))
}
function groupBy(rows, k) {
  const lookup = new Map()
  for (const row of rows) {
    const key = row[k]
    if (!lookup.has(key)) lookup.set(key, [])
    lookup.get(key).push(row)
  }
  return lookup
}
export function getStats(s, project, date = today(), cache = null) {
  const rows = (t) => (cache ? cache[t].get(project.id) || [] : s[t].filter((r) => r.project === project.id)),
    tasks = rows('tasks'),
    risks = rows('risks').filter((x) => x.status !== 'closed'),
    logs = rows('logs'),
    ledger = rows('amounts'),
    plannedTasks = tasks.filter((x) => x.kind !== 'milestone')
  const byStatus = (stage, kind) =>
    sum(
      ledger.filter((r) => r.stage === stage && r.kind === kind),
      (r) => r.amount
    )
  const estimate = sum(tasks, (t) => t.estimate)
  const effort = sum(logs, (x) => x.minutes)
  const weighted = estimate
    ? Math.floor(sum(tasks, (t) => t.progress * t.estimate) / estimate)
    : Math.floor(sum(tasks, (t) => t.progress) / (tasks.length || 1))
  const done = tasks.filter(isComplete).length
  const progress = !tasks.length
    ? project.phase === 'done'
      ? 100
      : 0
    : done === tasks.length
      ? 100
      : Math.min(99, weighted)
  const people = cache?.people || index(s.people)
  const expense = byStatus('actual', 'expense'),
    revenue = byStatus('actual', 'income'),
    labor = sum(logs, costLine),
    billable = sum(logs, salesLine),
    planExpense = byStatus('plan', 'expense'),
    planRevenue = byStatus('plan', 'income')
  const plannedLabor = sum(plannedTasks, (t) => lineCost(t.estimate, people.get(t.person)?.rate || 0))
  const remainingLabor = sum(plannedTasks, (t) =>
    lineCost((t.estimate * (100 - t.progress)) / 100, people.get(t.person)?.rate || 0)
  )
  const actual = expense + labor,
    plan = planExpense + plannedLabor
  const forecast = labor + remainingLabor + Math.max(planExpense, expense)
  const remaining = project.budget - actual,
    margin = revenue - actual
  const late = tasks.filter((t) => !isComplete(t) && t.end < date)
  const high = risks.filter((r) => r.impact * r.probability >= 15)
  const riskValue = sum(risks, (r) => Math.round((r.cost * r.probability) / 5))
  const byTask = cache?.byTask || index(s.tasks),
    byProject = cache?.byProject || index(s.projects)
  const conflicting = tasks.filter(
    (t) =>
      t.depends.some((k) => byTask.get(k).end >= t.start) || t.end > project.end || t.start < project.start
  )
  const projectDeps = project.requires.map((k) => byProject.get(k)).filter((p) => p.end >= project.start)
  const red = [],
    amber = []
  if (remaining < 0) red.push('Budget überschritten')
  else if (isCurrent(project) && forecast > project.budget && forecast > 0) amber.push('Prognose über Budget')
  else if (isCurrent(project) && project.budget > 0 && actual / project.budget >= 0.9 && progress < 90)
    amber.push('Budget fast ausgeschöpft')
  if (isCurrent(project)) {
    if (project.end < date) red.push('Projekttermin überschritten')
    if (late.some((t) => t.kind === 'milestone' || days(t.end, date) > 7))
      red.push('Wichtiger Termin überfällig')
    else if (late.length) amber.push('Aufgaben überfällig')
    if (high.length) red.push('Hohes Risiko')
    else if (risks.some((r) => r.probability * r.impact >= 8 || r.end < date))
      amber.push('Risiko erfordert Prüfung')
    if (conflicting.length || projectDeps.length) amber.push('Terminüberschneidung')
    if (project.phase === 'hold') amber.push('Projekt pausiert')
    if (project.end >= date && days(date, project.end) <= 7 && progress < 80) amber.push('Termin steht bevor')
  } else if (project.phase === 'done' && done < tasks.length) amber.push('Offene Aufgaben')
  return {
    project,
    progress,
    done,
    estimate,
    effort,
    expense,
    revenue,
    labor,
    billable,
    planExpense,
    planRevenue,
    plannedLabor,
    actual,
    plan,
    forecast,
    remaining,
    margin,
    planMargin: planRevenue - plan,
    late,
    high,
    riskValue,
    conflicting,
    projectDeps,
    risks,
    tasks,
    logs,
    ledger,
    health: red.length ? 'bad' : amber.length ? 'warn' : 'good',
    warnings: [...red, ...amber],
  }
}
export function summary(s, projects, date = today()) {
  const cache = { people: index(s.people), byTask: index(s.tasks), byProject: index(s.projects) }
  for (const k of ['tasks', 'risks', 'logs', 'amounts']) cache[k] = groupBy(s[k], 'project')
  const list = projects.map((p) => getStats(s, p, date, cache))
  const total = (k) => sum(list, (q) => q[k])
  const ledger = list.flatMap((r) => r.ledger),
    logs = list.flatMap((r) => r.logs),
    tasks = list.flatMap((r) => r.tasks),
    risks = list.flatMap((r) => r.risks)
  return {
    list,
    budget: sum(projects, (p) => p.budget),
    actual: total('actual'),
    plan: total('plan'),
    planRevenue: total('planRevenue'),
    revenue: total('revenue'),
    margin: total('margin'),
    forecast: total('forecast'),
    remaining: total('remaining'),
    labor: total('labor'),
    expense: total('expense'),
    billable: total('billable'),
    effort: total('effort'),
    estimate: total('estimate'),
    riskValue: total('riskValue'),
    late: list.flatMap((r) => r.late),
    high: list.flatMap((r) => r.high),
    ledger,
    logs,
    tasks,
    risks,
    open: tasks.filter((t) => !isComplete(t)),
    health: ['good', 'warn', 'bad'].map((h) => list.filter((q) => q.health === h).length),
  }
}
export function series(s, stats, months = 6, metric = 'cost', date = today()) {
  const people = index(s.people),
    points = []
  for (let i = months - 1; i >= 0; i--) {
    const start = month(date, -i),
      end = addDays(month(start, 1), -1)
    const inRange = (d) => start <= d && d <= end
    const lines = stats.ledger.filter((r) => inRange(r.day)),
      logs = stats.logs.filter((r) => inRange(r.day)),
      booked = sum(logs, costLine)
    const line = (stage, kind) =>
      sum(
        lines.filter((x) => x.stage === stage && x.kind === kind),
        (x) => x.amount
      )
    let planned = 0,
      actual = 0
    for (const t of stats.tasks) {
      if (t.end < start || t.start > end) continue
      const length = days(t.start, t.end) + 1,
        period = days(t.start > start ? t.start : start, t.end < end ? t.end : end) + 1
      const minutes = (t.estimate * period) / length
      planned += metric === 'hours' ? minutes / 60 : lineCost(minutes, people.get(t.person)?.rate || 0)
    }
    if (metric === 'revenue') {
      actual = line('actual', 'income')
      planned = line('plan', 'income')
    } else if (metric === 'hours') actual = sum(logs, (x) => x.minutes) / 60
    else {
      planned += line('plan', 'expense')
      actual = booked + line('actual', 'expense')
    }
    points.push({
      start,
      end,
      label: fmtDay(start, 'axis'),
      actual: Math.round(actual * 100) / 100,
      plan: Math.round(planned * 100) / 100,
    })
  }
  return points
}
// Each assignment's minutes are apportioned across working days. Busy time reduces
// capacity but leaves the assigned effort visible, even during a week of leave.
export function capacity(s, start, length = 7, projects = scopeProjects(s, ''), skipTask = '') {
  const active = new Set(projects.filter(isCurrent).map((p) => p.id)),
    dates = range(start, length),
    last = dates.at(-1)
  const visible = new Set(projects.map((p) => p.id))
  const absences = groupBy(
      s.absences.filter((a) => a.start <= last && a.end >= start),
      'person'
    ),
    tasks = groupBy(s.tasks, 'person'),
    logs = groupBy(s.logs, 'person')
  return s.people.map((person) => {
    const off = absences.get(person.id) || []
    const cells = dates.map((day) => {
      const absent = off.filter((a) => a.start <= day && a.end >= day),
        scheduled = person.week[weekday(day)]
      return {
        day,
        scheduled,
        capacity: available(person, s, day, absent),
        booked: 0,
        planned: 0,
        work: [],
        absent,
      }
    })
    for (const t of tasks.get(person.id) || []) {
      if (
        t.id === skipTask ||
        !active.has(t.project) ||
        isComplete(t) ||
        !t.estimate ||
        t.start > last ||
        t.end < start
      )
        continue
      const duration = days(t.start, t.end) + 1,
        offset = days(start, t.start)
      let weight = 0
      const week = weekday(t.start)
      for (let i = 0; i < duration; i++) weight += person.week[(week + i) % 7]
      let carried = 0,
        used = 0
      for (let i = 0; i < duration; i++) {
        carried += weight ? person.week[(week + i) % 7] : 1
        const assigned = Math.round((t.estimate * carried) / (weight || duration))
        const cell = cells[offset + i]
        if (cell && assigned !== used) {
          cell.planned += assigned - used
          cell.work.push({ task: t, minutes: assigned - used })
        }
        used = assigned
      }
    }
    for (const l of logs.get(person.id) || [])
      if (visible.has(l.project) && l.day >= start && l.day <= last)
        cells[days(start, l.day)].booked += l.minutes
    const cap = sum(cells, (c) => c.capacity),
      planned = sum(cells, (c) => c.planned),
      booked = sum(cells, (c) => c.booked)
    return {
      person,
      cells,
      cap,
      planned,
      booked,
      free: cap - planned,
      load: cap ? perc(planned, cap) : planned ? null : 0,
      over: cells.filter((x) => x.planned > x.capacity),
    }
  })
}
export const riskRating = (r) => r.impact * r.probability
export function replan(s, project) {
  const tasks = sortGraph(s.tasks, 'depends', 'Aufgaben')
  const updates = [],
    lookup = index(tasks)
  for (const t of tasks) {
    if (t.project !== project || isComplete(t)) continue
    const earliest = t.depends.reduce((d, k) => {
      const end = lookup.get(k).end
      return end >= d ? addDays(end, 1) : d
    }, t.start)
    if (earliest === t.start) continue
    const row = { ...t, start: earliest, end: addDays(earliest, days(t.start, t.end)) }
    lookup.set(t.id, row)
    updates.push(row)
  }
  return updates
}
export function criticalPath(tasks) {
  const ids = new Set(tasks.map((t) => t.id)),
    sorted = sortGraph(
      tasks.map((t) => ({ ...t, depends: t.depends.filter((k) => ids.has(k)) })),
      'depends',
      'Aufgaben'
    )
  let best = null
  const acc = new Map()
  for (const t of sorted) {
    let prev = null
    for (const id of t.depends) {
      const x = acc.get(id)
      if (!prev || x.n > prev.n) prev = x
    }
    const node = { id: t.id, n: (prev?.n || 0) + 1 + days(t.start, t.end), prev }
    acc.set(t.id, node)
    if (!best || node.n > best.n) best = node
  }
  const chain = []
  let cur = best
  while (cur) {
    chain.unshift(cur.id)
    cur = cur.prev
  }
  return { ids: chain, duration: best?.n || 0 }
}
export function movedTask(task, status) {
  return {
    ...task,
    status,
    progress:
      status === 'done'
        ? 100
        : status === 'todo'
          ? 0
          : status === 'review'
            ? Math.max(90, Math.min(task.progress, 99))
            : task.progress === 0 || task.progress >= 90
              ? 25
              : task.progress,
  }
}
export function approveRequest(s, request) {
  assert(request.status === 'review', 'Der Antrag muss zuerst eingereicht werden.')
  const project = blank(s, 'projects', '', {
    number: nextNumber(s),
    title: request.title,
    description: request.description,
    portfolio: request.portfolio,
    manager: request.owner,
    sponsor: request.sponsor,
    budget: request.budget,
    start: request.start,
    end: request.end,
    phase: 'planned',
  })
  return [put('requests', { ...request, status: 'approved', project: project.id }), put('projects', project)]
}
export function templateOps(s, p, source) {
  if (!source) return []
  if (['standard', 'iterations', 'event'].includes(source)) {
    const specs = {
      standard: [
        ['Auftakt', 1],
        ['Ziele und Umfang klären', 16],
        ['Konzept abstimmen', 24],
        ['Umsetzung', 64],
        ['Qualität prüfen', 16],
        ['Abnahme', 0],
      ],
      iterations: [
        ['Produktziel festlegen', 4],
        ['Backlog ordnen', 8],
        ['Iteration 1', 32],
        ['Review und Rückblick', 4],
        ['Iteration 2', 32],
        ['Freigabe', 0],
      ],
      event: [
        ['Rahmen abstecken', 5],
        ['Ort und Technik sichern', 8],
        ['Einladungen versenden', 6],
        ['Generalprobe', 4],
        ['Veranstaltung', 0],
        ['Auswertung', 4],
      ],
    }[source]
    const n = days(p.start, p.end) + 1
    assert(
      n >= specs.length,
      'Für diese Vorlage braucht das Projekt mindestens ' + specs.length + ' Kalendertage.'
    )
    const ops = []
    for (const [i, [title, h]] of specs.entries()) {
      const start = addDays(p.start, Math.floor((i * n) / specs.length))
      const end = addDays(p.start, Math.floor(((i + 1) * n) / specs.length) - 1)
      const task = blank(s, 'tasks', p.id, {
        title,
        start: h ? start : end,
        end,
        person: p.manager,
        estimate: h * 60,
        kind: h ? 'task' : 'milestone',
        depends: i ? [ops.at(-1).id] : [],
      })
      ops.push(put('tasks', task))
    }
    return ops
  }
  const old = find(s, 'projects', source)
  assert(old, 'Die Vorlage wurde inzwischen entfernt.')
  const shift = days(old.start, p.start),
    list = s.tasks.filter((r) => r.project === source),
    ids = new Map(list.map((t) => [t.id, uid()]))
  return list.map((t) =>
    put('tasks', {
      ...t,
      id: ids.get(t.id),
      v: undefined,
      project: p.id,
      start: addDays(t.start, shift),
      end: addDays(t.end, shift),
      progress: 0,
      status: 'todo',
      source: '',
      checks: t.checks.map((c) => ({ ...c, done: false })),
      depends: t.depends.filter((d) => ids.has(d)).map((d) => ids.get(d)),
    })
  )
}
export function suggestions(s, task) {
  const duration = 1 + days(task.start, task.end)
  assert(Number.isFinite(duration) && duration > 0, 'Prüfe Beginn und Ende des Zeitraums.')
  // Disregard the original booking, not the current unsaved estimate. This matters
  // when the date, person or estimate has changed, or when reassigning long tasks.
  const rows = capacity(s, task.start, Math.min(90, duration), undefined, task.id)
  const skills = task.skills
    .split(/[,;]+/)
    .map((x) => norm(x.trim()))
    .filter(Boolean)
  return rows
    .map(({ person, cap, planned, free }) => ({
      person,
      cap,
      planned,
      free,
      matches: skills.filter((k) => norm(person.skills).includes(k)).length,
      skills: skills.length,
    }))
    .sort((a, b) => b.matches - a.matches || b.free - a.free)
}
export function alerts(s, projects, d = today()) {
  const rows = []
  const decisions = groupBy(
    s.decisions.filter((a) => a.status === 'open'),
    'project'
  )
  for (const x of summary(s, projects, d).list) {
    const p = x.project
    if (p.deal?.next && p.deal.next <= d)
      rows.push({
        kind: 'projects',
        row: p,
        route: 'project',
        detail: 'Wiedervorlage · ' + (p.deal.action || p.sponsor),
        day: p.deal.next,
        level: p.deal.next < d ? 'bad' : 'warn',
      })
    for (const t of x.late)
      rows.push({
        kind: 'tasks',
        row: t,
        detail: p.title + ' · fällig ' + fmtDay(t.end),
        level: 'bad',
        day: t.end,
      })
    if (x.remaining < 0 || x.forecast > p.budget)
      rows.push({
        kind: 'projects',
        row: p,
        detail: x.remaining < 0 ? 'Budget überschritten' : 'Prognose über Budget',
        level: x.remaining < 0 ? 'bad' : 'warn',
        day: p.end,
      })
    for (const r of x.risks.filter((r) => riskRating(r) >= 15 || r.end <= d))
      rows.push({
        kind: 'risks',
        row: r,
        detail: p.title + ' · Risiko ' + riskRating(r) + '/25',
        level: 'bad',
        day: r.end,
      })
    for (const t of x.tasks.filter((t) => !isComplete(t) && t.end >= d && days(d, t.end) <= 7))
      rows.push({
        kind: 'tasks',
        row: t,
        detail: p.title + ' · fällig ' + fmtDay(t.end),
        level: 'warn',
        day: t.end,
      })
    for (const r of decisions.get(p.id) || [])
      rows.push({ kind: 'decisions', row: r, detail: 'Entscheidung · ' + p.title, level: 'warn', day: r.end })
  }
  return rows.sort((a, b) => compare(a.day, b.day))
}

// A scenario is a pure projection. Funds are never transferred between portfolios.
export function budgetScenario(s, portfolio = '', requests) {
  const match = (x) => !portfolio || x.portfolio === portfolio
  const candidates = s.requests.filter((r) => r.status === 'review' && match(r))
  const ids = requests === undefined ? null : new Set(requests)
  const rows = ids ? candidates.filter((r) => ids.has(r.id)) : candidates
  if (ids)
    assert(
      ids.size === requests.length && rows.length === ids.size,
      'Bitte nur eindeutige Anträge in Prüfung aus der gewählten Auswahl angeben.'
    )
  const groups = new Map()
  for (const p of s.portfolios)
    if (!portfolio || p.id === portfolio)
      groups.set(p.id, { id: p.id, name: p.name, cap: p.cap, committed: 0, proposed: 0, titles: [] })
  if (!portfolio)
    groups.set('', { id: '', name: 'Ohne Portfolio', cap: 0, committed: 0, proposed: 0, titles: [] })
  for (const p of s.projects)
    if (p.phase !== 'archived' && match(p)) groups.get(p.portfolio).committed += p.budget
  for (const x of rows) {
    const g = groups.get(x.portfolio)
    g.proposed += x.budget
    g.titles.push(x.title)
  }
  const showEmpty =
    candidates.some((r) => !r.portfolio) || s.projects.some((p) => !p.portfolio && p.phase !== 'archived')
  return Array.from(groups.values())
    .filter((g) => g.id || showEmpty)
    .map((g) => {
      const total = g.committed + g.proposed
      return { ...g, count: g.titles.length, total, remaining: g.cap ? g.cap - total : null }
    })
}
