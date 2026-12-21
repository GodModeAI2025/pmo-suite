import { salesTable, dealInfo } from './sales.js'
import {
  dealStages,
  clamp,
  today,
  fmtDay,
  fmtHours,
  perc,
  num,
  money,
  sum,
  phases,
  methods,
  traffic,
  compare,
  contains,
  isCurrent,
  find,
  allowed,
  score,
  reqStatus,
} from './core.js'
import { capacity, summary, series, getStats, scopeProjects } from './metrics.js'
import {
  I,
  esc,
  act,
  btn,
  iconBtn,
  select,
  personOpts,
  header,
  blockTitle,
  card,
  metrics,
  table,
  actions,
  keyval,
  circle,
  queryInput,
  toolbar,
  empty,
  chip,
  dot,
  progress,
  projLink,
  person,
  taskLink,
  health,
  historyList,
  note,
  urgency,
  dateCell,
  colorsCss,
  tabs,
  toggle,
  startBtn,
  personName,
} from './ui.js'
import { scopeSelect } from './frame.js'
const chartKeys = { cost: 'Kostenentwicklung', revenue: 'Einnahmen', hours: 'Arbeitsaufwand' }
const pointScale = (n, metric) =>
  metric === 'hours' ? num(n, 0) + ' h' : n >= 100000 ? num(n / 100000, 1) + ' Tsd.' : num(n / 100, 2)
const metricLabels = { cost: 'Kosten', revenue: 'Einnahmen', hours: 'Stunden' }
function smoothPath(series) {
  return series
    .map(([x, y], i) => {
      if (i === 0) return 'M' + x + ' ' + y
      const [x0, y0] = series[i - 1]
      const mid = (x0 + x) / 2
      return 'C' + mid + ' ' + y0 + ' ' + mid + ' ' + y + ' ' + x + ' ' + y
    })
    .join(' ')
}
export function lineGraph(points, metric, style = 'line') {
  const peak = Math.max(1, ...points.flatMap((p) => [p.plan, p.actual]))
  const size = 10 ** Math.floor(Math.log10(peak / 4))
  const gap = Math.ceil(peak / (size * 4)) * size
  const max = gap * 4
  const point = (p, i, key) => [(i * 600) / (points.length - 1), 196 - 196 * (p[key] / max)]
  const actual = points.map((p, i) => point(p, i, 'actual')),
    plan = points.map((p, i) => point(p, i, 'plan'))
  const zero = points.every((p) => !p.actual && !p.plan)
  if (zero)
    return empty(
      'Noch keine Werte im Zeitraum',
      'Projekte planen oder die ersten Buchungen erfassen.',
      '',
      'ChartSpline'
    )
  const lines = Array.from(
    { length: 5 },
    (_, i) =>
      `<div class="gridline" style="top:${i * 25}%"><span>${esc(pointScale(gap * (4 - i), metric))}</span></div>`
  ).join('')
  const line = `<svg viewBox="0 0 600 196" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient id="fade" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="var(--accent)" stop-opacity=".2"/><stop offset="100%" stop-color="var(--accent)" stop-opacity=".015"/></linearGradient></defs>
 <path d="${smoothPath(actual)} L600 196 H0 Z" fill="url(#fade)"/>
 <path d="${smoothPath(plan)}" stroke="var(--planned)" stroke-width="2.3" stroke-dasharray="6 6" fill="none" vector-effect="non-scaling-stroke" stroke-linecap="round"/>
 <path d="${smoothPath(actual)}" fill="none" stroke="var(--accent)" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>
 </svg>`
  const bars = (p, i) =>
    `<div class="compare-bars" style="left:${(100 * (i + 0.5)) / points.length}%;width:${52 / points.length}%"><span style="height:${(p.actual * 100) / max}%"></span><span style="height:${(p.plan * 100) / max}%"></span></div>`
  return `<div class="plot-inner" role="group" aria-label="Monatswerte, Plan und Ist">${lines}
 ${style === 'line' ? line : points.map(bars).join('')}
 ${points
   .map((p, i) => {
     const x = style === 'line' ? (100 * i) / (points.length - 1) : (100 * (i + 0.5)) / points.length
     const actualText = metric === 'hours' ? num(p.actual, 2) + ' h' : money(p.actual, true),
       planText = metric === 'hours' ? num(p.plan, 2) + ' h' : money(p.plan, true)
     return `<span class="chart-date ${points.length > 6 && i % 2 ? 'even' : ''}" style="left:${x}%">${esc(p.label)}</span>
 ${act('monthDetail', p.start, `<span class="cross"></span>${style === 'line' ? '<span class="point" style="top:' + (actual[i][1] / 196) * 100 + '%"></span>' : ''}<span class="chart-tip" aria-hidden="true"><strong>${fmtDay(p.start, 'month')}</strong><span>Ist <b>${actualText}</b></span><span>Plan <b>${planText}</b></span></span>`, 'month-point ' + (x < 32 ? 'to-right' : x > 68 ? 'to-left' : ''), fmtDay(p.start, 'month') + ', Ist ' + actualText + ', Plan ' + planText, 'style="left:' + x + '%;width:' + Math.min(11, 95 / points.length) + '%"')}`
   })
   .join('')}</div>`
}
export function linePanel(c, stats) {
  const { metric, graph, months } = c.display
  const points = series(c.s, stats, Number(months), metric)
  return `<section class="card chart-card"><div class="block-title"><h2>${chartKeys[metric]}</h2><div class="buttons">${select('months', 'Zeitraum in Monaten', { 3: '3 Monate', 6: '6 Monate', 12: '12 Monate' }, months, '', 'small')}</div></div><div class="legend"><span><i class="solid"></i>Ist${metric === 'cost' ? '-Kosten' : ''}</span><span><i class="dash"></i>Plan${metric === 'cost' ? '-Kosten' : ''}</span><small>${metric === 'hours' ? 'Stunden' : 'in Euro'}</small></div><div class="chart-plot">${lineGraph(points, metric, graph)}</div></section>`
}
export function monthDetails(c, start, stats) {
  const metric = c.display.metric
  const points = series(c.s, stats, 1, metric, start)
  const grouped = stats.list
    .map((q) => ({
      project: q.project,
      ...series(c.s, { ledger: q.ledger, tasks: q.tasks, logs: q.logs }, 1, metric, start)[0],
    }))
    .filter((x) => x.plan || x.actual)
  const show = (n) => (metric === 'hours' ? num(n, 2) + ' h' : money(n, true))
  return (
    blockTitle(chartKeys[metric] + ' · ' + fmtDay(start, 'month')) +
    table(
      ['Projekt', 'Plan', 'Ist', 'Differenz'],
      grouped.map((row) => [
        projLink(row.project),
        show(row.plan),
        show(row.actual),
        show(row.actual - row.plan),
      ]),
      'Werte je Projekt'
    ) +
    note(
      'Plan ' +
        show(points[0].plan) +
        ' · Ist ' +
        show(points[0].actual) +
        '. Geplanter Aufwand verteilt sich hier gleichmäßig über die Laufzeit. Gebuchte Zeiten zählen am Buchungstag.'
    )
  )
}
const segments = [
  ['good', 'green'],
  ['warn', 'orange'],
  ['bad', 'red'],
]
export function ring(stats, mode = 'ring') {
  const total = stats.list.length
  if (!total)
    return empty(
      'Noch keine Projekte',
      'Sobald du ein Projekt anlegst, erscheint hier sein Status.',
      '',
      'ChartPie'
    )
  let offset = 0
  const pieces = stats.health
    .map((n, i) => {
      if (!n) return ''
      const value = (100 * n) / total,
        gap = n === total ? 0 : Math.min(1.25, value / 3)
      const arc = `<circle cx="80" cy="80" r="65" fill="none" stroke="${colorsCss[segments[i][1]]}" stroke-width="19" pathLength="100" stroke-dasharray="${value - gap} ${100 - value + gap}" stroke-dashoffset="${-offset - gap / 2}" transform="rotate(-90 80 80)"/>`
      offset += value
      return arc
    })
    .join('')
  const graphic =
    mode === 'ring'
      ? `<div class="donut"><svg viewBox="0 0 160 160" aria-hidden="true">${pieces}</svg><div><b>${total}</b><small>${total === 1 ? 'Projekt' : 'Projekte'}</small></div></div>`
      : `<strong class="big-number">${total} ${total === 1 ? 'Projekt' : 'Projekte'}</strong><div class="stack">${segments.map(([, color], i) => '<span style="background:' + colorsCss[color] + ';width:' + (stats.health[i] * 100) / total + '%"></span>').join('')}</div>`
  return `<div class="ring-layout ${mode === 'ring' ? '' : 'stacked'}">${graphic}<div class="ring-key">${segments.map(([id, color], i) => act('byHealth', id, dot(color) + esc(traffic[id]) + '<b>' + stats.health[i] + '</b><small>' + perc(stats.health[i], total) + ' %</small>', 'key-line', '', 'title="Projekte anzeigen"')).join('')}</div></div>`
}
export const dashboardChoices = {
  metric: metricLabels,
  graph: { line: 'Linie', bar: 'Säulen' },
  ring: { ring: 'Ring', stack: 'Balken' },
  months: { 3: '3 Monate', 6: '6 Monate', 12: '12 Monate' },
  lower: { projects: 'Projekte', milestones: 'Meilensteine', risks: 'Risiken', capacity: 'Teamkapazität' },
}
export const defaultDisplay = {
  metric: 'cost',
  graph: 'line',
  ring: 'ring',
  months: '6',
  lower: 'projects',
  showLines: true,
  showRing: true,
}
export const formGroup = (s, name, items, value) => select(name, s, items, value)
export function dashboard(c) {
  const { s } = c,
    projects = scopeProjects(s, c.portfolio),
    data = summary(s, projects)
  const running = projects.filter((p) => p.phase === 'active'),
    done = projects.filter((p) => p.phase === 'done')
  const budget = data.budget,
    used = perc(data.actual, budget)
  const alloc = capacity(s, today(), 7, projects),
    cap = sum(alloc, (r) => r.cap),
    load = sum(alloc, (r) => r.planned),
    usage = perc(load, cap)
  const top = header(
    'Portfolioübersicht',
    scopeSelect(c) +
      iconBtn('custom', 'Dashboard anpassen', 'SlidersHorizontal', '', 'boxed') +
      startBtn(c, 'projects'),
    fmtDay(today(), 'long')
  )
  if (!projects.length)
    return (
      top +
      card(
        '',
        empty(
          'Dein Portfolio ist bereit',
          'Lege ein Projekt an, prüfe einen Antrag oder importiere einen bestehenden Plan.',
          startBtn(c, 'projects') + btn('page', 'Anträge ansehen', 'Inbox', 'requests'),
          'Layers'
        )
      )
    )
  const cards = metrics([
    [
      'Projekte',
      projects.length,
      `<span><b>${running.length} laufend</b> · ${done.length ? done.length + ' abgeschlossen' : projects.filter((p) => p.phase === 'planned').length + ' geplant'}</span>`,
      'FolderKanban',
      'violet',
      'page',
      'projects',
    ],
    [
      'Gesamtbudget',
      money(budget),
      esc(money(data.remaining)) + (data.remaining >= 0 ? ' verfügbar' : ' Restbudget'),
      'Wallet',
      'blue',
      'page',
      'finance',
    ],
    [
      'Ist-Kosten',
      money(data.actual),
      `<span class="mini-track"><i style="width:${budget ? clamp(used, 0, 100) : 0}%"></i></span>${budget ? used + ' % des Budgets' : 'Kein Budget'}`,
      'ChartColumn',
      'teal',
      'page',
      'finance',
    ],
    [
      'Auslastung',
      cap ? usage + ' %' : '–',
      esc(fmtHours(load)) + ' von ' + esc(fmtHours(cap)) + '',
      'Users',
      'orange',
      'util',
      '',
    ],
  ])
  const visuals = `<div class="visuals ${!c.display.showLines || !c.display.showRing ? 'one' : ''}">${c.display.showLines ? linePanel(c, data) : ''}${c.display.showRing ? card('Projektstatus', ring(data, c.display.ring), iconBtn('healthHelp', 'Berechnung der Projektampel', 'Info'), 'ring-card') : ''}</div>`
  const toAll = (label, page) => btn('page', label, 'ArrowRight', page, 'text reverse')
  const lower = {
    projects: () =>
      card(
        'Projekte im Fokus',
        projectTable(c, data.list.slice(0, 6), true),
        toAll('Alle Projekte', 'projects'),
        'flush'
      ),
    milestones: () =>
      card('Nächste Meilensteine', milestoneRows(c, data.tasks, 6), toAll('Zeitplan', 'timeline'), 'flush'),
    risks: () =>
      card(
        'Größte Risiken',
        data.risks.length
          ? table(
              ['Risiko', 'Projekt', 'Bewertung', 'Verantwortlich', 'Prüfung'],
              data.risks
                .sort((a, b) => b.impact * b.probability - a.impact * a.probability)
                .slice(0, 5)
                .map((r) => [
                  act('edit', 'risks:' + r.id, esc(r.title), 'text-link'),
                  esc(find(s, 'projects', r.project).title),
                  r.impact * r.probability + ' / 25',
                  person(s, r.owner),
                  dateCell(r.end, r.end < today()),
                ]),
              'Offene Risiken'
            )
          : empty('Keine offenen Risiken'),
        toAll('Alle Risiken', 'risks'),
        'flush'
      ),
    capacity: () =>
      card(
        'Kapazität für die nächsten sieben Tage',
        alloc.length
          ? table(
              ['Teammitglied', 'Geplant', 'Verfügbar', 'Auslastung'],
              alloc
                .slice(0, 6)
                .map((r) => [
                  person(s, r.person.id),
                  fmtHours(r.planned),
                  fmtHours(r.cap),
                  r.load === null ? 'Keine Kapazität' : progress(r.load, r.load > 100 ? 'red' : 'violet'),
                ]),
              'Kapazität'
            )
          : empty('Noch keine Personen'),
        toAll('Alle Ressourcen', 'resources'),
        'flush'
      ),
  }
  return top + cards + visuals + lower[c.display.lower]()
}
export function milestoneRows(c, tasks, limit = 999) {
  const rows = tasks
    .filter((t) => t.kind === 'milestone' && t.status !== 'done')
    .sort((a, b) => compare(a.end, b.end))
  return rows.length
    ? table(
        ['Meilenstein', 'Projekt', 'Verantwortlich', 'Fällig'],
        rows
          .slice(0, limit)
          .map((t) => [
            taskLink(t),
            esc(find(c.s, 'projects', t.project).title),
            person(c.s, t.person),
            dateCell(t.end, t.end < today()),
          ]),
        'Nächste Meilensteine'
      )
    : empty('Keine offenen Meilensteine')
}
export function projectTable(c, list, small = false) {
  const f = c.f
  const keys = {
    title: 'Projekt',
    manager: 'Leitung',
    health: 'Status',
    progress: 'Fortschritt',
    end: 'Endtermin',
    budget: 'Budget',
  }
  const head = Object.entries(keys).map(([k, label]) =>
    small
      ? label
      : {
          label: btn(
            'sort',
            label,
            f.sort === k ? (f.desc ? 'ArrowDown' : 'ArrowUp') : 'ArrowUpDown',
            k,
            'plain tiny reverse'
          ),
          sort: f.sort === k ? (f.desc ? 'descending' : 'ascending') : '',
        }
  )
  const sorted = [...list]
  const value = (r, key) =>
    key === 'manager'
      ? personName(c.s, r.project.manager)
      : key === 'health'
        ? ['good', 'warn', 'bad'].indexOf(r.health)
        : (r[key] ?? r.project[key])
  if (!small && f.sort) sorted.sort((a, b) => (f.desc ? -1 : 1) * compare(value(a, f.sort), value(b, f.sort)))
  if (!list.length)
    return empty(
      'Keine passenden Projekte',
      'Passe die Filter an oder lege ein Projekt an.',
      startBtn(c, 'projects')
    )
  const rows = sorted.map((row) => {
    const p = row.project
    return [
      projLink(p, small ? p.number : true),
      person(c.s, p.manager),
      act(
        'health',
        p.id,
        health(row.health),
        'badge-button',
        'Status von ' + p.title + ', ' + traffic[row.health]
      ),
      progress(row.progress),
      dateCell(p.end, p.end < today() && isCurrent(p)),
      money(p.budget),
      ...(small ? [] : [chip(phases[p.phase]), money(row.actual)]),
      small
        ? iconBtn('project', 'Projektdetails, ' + p.title, 'ChevronRight', p.id)
        : iconBtn('projectMenu', 'Aktionen, ' + p.title, 'Ellipsis', p.id),
    ]
  })
  return table(
    [...head, ...(small ? [] : ['Phase', 'Ist-Kosten']), ''],
    rows,
    'Projektliste',
    'portfolio-table'
  )
}
export function projectsPage(c) {
  const { s, f } = c
  const sales = f.view === 'sales'
  const all = scopeProjects(s, c.portfolio, true),
    rows = summary(s, all).list.filter(
      ({ project: p, health }) =>
        (!sales || (p.deal && (!f.deal || f.deal === p.deal.stage))) &&
        (f.phase === 'all' || (f.phase ? p.phase === f.phase : p.phase !== 'archived')) &&
        (!f.owner || f.owner === p.manager) &&
        (!f.health || health === f.health) &&
        contains(
          [
            p.number,
            p.title,
            p.objective,
            p.description,
            p.sponsor,
            ...(sales ? [p.deal?.contact, p.deal?.action] : []),
            ...p.fields.map((x) => x.key + ' ' + x.value),
          ].join(' '),
          f.q
        )
    )
  const cards = rows
    .map(({ project: p, health: h, progress: pc, actual }) =>
      card(
        '',
        `<div class="between">${projLink(p)}${iconBtn('projectMenu', 'Aktionen, ' + p.title, 'Ellipsis', p.id)}</div><p class="muted limit-text">${esc(p.objective || p.description || 'Kein Ziel hinterlegt')}</p><div class="between">${health(h)}${chip(phases[p.phase])}</div><div>${progress(pc)}</div><div class="between">${person(s, p.manager)}${dateCell(p.end, p.end < today() && isCurrent(p))}</div>`,
        '',
        'project-tile'
      )
    )
    .join('')
  return (
    header(
      'Projekte',
      scopeSelect(c) + btn('portfolios', 'Portfolios', 'Layers') + startBtn(c, 'projects'),
      rows.length + ' von ' + all.length + ' Projekten'
    ) +
    toolbar(
      queryInput(f.q, 'Projekte suchen'),
      select('phase', 'Projektphase', { '': 'Ohne Archiv', all: 'Alle Phasen', ...phases }, f.phase),
      select('owner', 'Projektleitung', personOpts(s, 'Alle Leitungen'), f.owner),
      select('health', 'Status', { '': 'Alle Status', ...traffic }, f.health),
      sales ? select('deal', 'Vertriebsphase', { '': 'Alle Vertriebsphasen', ...dealStages }, f.deal) : '',
      toggle(
        'view',
        [
          ['list', 'Liste', 'List'],
          ['cards', 'Karten', 'LayoutGrid'],
          ['sales', 'Vertrieb', 'Target'],
        ],
        f.view,
        'Darstellung'
      )
    ) +
    (sales
      ? salesTable(c, rows)
      : f.view === 'cards' && rows.length
        ? '<div class="cards">' + cards + '</div>'
        : card('', projectTable(c, rows), '', 'flush'))
  )
}
import { scenarioView } from './scenario.js'
export function requestsPage(c) {
  const { s, f } = c
  const list = s.requests
    .filter(
      (r) =>
        (!c.portfolio || r.portfolio === c.portfolio) &&
        (!f.state || f.state === r.status) &&
        contains([r.title, r.description, r.sponsor].join(' '), f.q)
    )
    .sort((a, b) => score(b) - score(a))
  const simulation = f.view === 'scenario'
  const top = header(
    'Projektanträge',
    scopeSelect(c) +
      btn(
        'switch',
        simulation ? 'Zur Liste' : 'Budget simulieren',
        simulation ? 'List' : 'Calculator',
        simulation ? 'view:list' : 'view:scenario'
      ) +
      startBtn(c, 'requests'),
    simulation
      ? 'Welche Anträge passen noch in den Budgetrahmen?'
      : 'Ideen bewerten, priorisieren und als Projekte freigeben.'
  )
  if (simulation) return top + scenarioView(c)
  return (
    top +
    toolbar(
      queryInput(f.q, 'Anträge suchen'),
      select('state', 'Antragsstatus', { '': 'Alle Status', ...reqStatus }, f.state),
      btn('scores', 'Bewertung verstehen', 'Info', '', 'plain')
    ) +
    (list.length
      ? card(
          '',
          table(
            ['Antrag', 'Bewertung', 'Verantwortlich', 'Budget', 'Status', ''],
            list.map((r) => [
              act(
                'edit',
                'requests:' + r.id,
                '<span class="line"><strong>' +
                  esc(r.title) +
                  '</strong><small>' +
                  esc(find(s, 'portfolios', r.portfolio)?.name || 'Ohne Portfolio') +
                  '</small></span>',
                'entity'
              ),
              progress(score(r), score(r) >= 70 ? 'green' : 'violet'),
              person(s, r.owner),
              money(r.budget),
              chip(
                reqStatus[r.status],
                { approved: 'green', draft: 'slate', review: 'blue', declined: 'red' }[r.status]
              ),
              actions(
                c,
                'requests',
                r,
                r.project
                  ? btn('project', 'Projekt', 'ArrowRight', r.project, 'small')
                  : r.status === 'review' && allowed(c.rights, 'approve') && allowed(c.rights, 'requests')
                    ? btn('evaluate', 'Prüfen', 'ClipboardCheck', r.id, 'small')
                    : ''
              ),
            ]),
            'Anträge nach Bewertung'
          ),
          '',
          'flush'
        )
      : card(
          '',
          empty(
            'Keine Anträge in dieser Auswahl',
            'Neue Anträge starten als Entwurf oder direkt in der Prüfung.',
            startBtn(c, 'requests')
          )
        ))
  )
}
export function portfolioList(c) {
  const { s } = c
  return (
    (s.portfolios.length
      ? '<div class="list">' +
        s.portfolios
          .map((r) => {
            const projects = scopeProjects(s, r.id),
              stats = summary(s, projects)
            return `<div class="list-item">${circle('Layers', r.color)}<div class="line">${act('switch', 'portfolio:' + r.id, esc(r.name), 'text-link')}<small>${projects.length} Projekte · ${money(stats.budget)} geplant${r.cap ? ' / ' + money(r.cap) + ' Rahmen' : ''}</small><small>${esc(r.goal)}</small>${r.cap && stats.budget > r.cap ? chip('Rahmen überschritten', 'red') : ''}</div>${actions(c, 'portfolios', r)}</div>`
          })
          .join('') +
        '</div>'
      : empty('Keine Portfolios')) + startBtn(c, 'portfolios')
  )
}
export const projectTabs = [
  ['overview', 'Übersicht'],
  ['tasks', 'Aufgaben'],
  ['timeline', 'Zeitplan'],
  ['finance', 'Finanzen'],
  ['risks', 'Risiken'],
  ['time', 'Zeiten'],
  ['decisions', 'Entscheidungen'],
  ['mind', 'Mindmap'],
  ['documents', 'Dokumente'],
  ['messages', 'Aktivität'],
]
export function projectDetail(c, render) {
  const { s, project: p } = c
  if (!p)
    return card(
      '',
      empty(
        'Projekt nicht gefunden',
        'Es wurde möglicherweise gelöscht.',
        btn('page', 'Zu den Projekten', 'ArrowLeft', 'projects')
      )
    )
  const q = getStats(s, p)
  const top = `<div class="project-heading">${act('page', 'projects', I('ArrowLeft', 16) + 'Projekte', 'back')}<div class="between"><div class="project-title">${circle(p.icon, p.color, 23)}<div><small>${esc(p.number)} · ${esc(find(s, 'portfolios', p.portfolio)?.name || 'Ohne Portfolio')}</small><h1>${esc(p.title)}</h1></div></div><div class="buttons">${health(q.health)}${btn('edit', allowed(c.rights, 'projects') ? 'Projekt bearbeiten' : 'Details', 'Pencil', 'projects:' + p.id)}${iconBtn('projectMenu', 'Weitere Projektaktionen', 'Ellipsis', p.id, 'boxed')}</div></div></div>`
  if (c.tab !== 'overview') return top + tabs(projectTabs, c.tab) + render(c.tab)
  return (
    top +
    tabs(projectTabs, c.tab) +
    metrics([
      [
        'Fortschritt',
        q.progress + ' %',
        q.done + ' von ' + q.tasks.length + ' erledigt',
        'CircleCheckBig',
        'violet',
        'tab',
        'tasks',
      ],
      ['Verfügbar', money(q.remaining), 'Budget ' + money(p.budget), 'Wallet', 'blue', 'tab', 'finance'],
      ['Zeitaufwand', fmtHours(q.effort), fmtHours(q.estimate) + ' geplant', 'Clock3', 'teal', 'tab', 'time'],
      ['Risiken', q.risks.length, q.high.length + ' hoch bewertet', 'ShieldAlert', 'orange', 'tab', 'risks'],
    ]) +
    (q.warnings.length
      ? note(
          esc(q.warnings.join(' · ')) + ' ' + btn('health', 'Details', '', '' + p.id, 'plain small'),
          q.health === 'bad' ? 'warn' : '',
          'TriangleAlert'
        )
      : '') +
    '<div class="two-col">' +
    card(
      'Projektauftrag',
      `<div class="vstack"><p class="pre">${esc(p.objective || 'Kein Ziel hinterlegt')}</p>${p.description ? '<p class="pre muted">' + esc(p.description) + '</p>' : ''}${keyval([['Projektleitung', person(s, p.manager)], ['Auftraggeber', esc(p.sponsor) || '–'], ...dealInfo(p), ['Phase', chip(phases[p.phase])], ['Vorgehen', methods[p.method]], ['Start', fmtDay(p.start)], ['Ende', fmtDay(p.end)], ['Priorität', urgency(p.priority)], ...p.fields.map((x) => [x.key, esc(x.value)])])}${p.requires.map((k) => projLink(find(s, 'projects', k))).join('')}</div>`
    ) +
    card(
      'Nächste Schritte',
      q.tasks.length
        ? '<div class="list">' +
            q.tasks
              .filter((t) => t.status !== 'done')
              .sort((a, b) => compare(a.end, b.end))
              .slice(0, 6)
              .map(
                (t) =>
                  `<div class="list-item">${I(t.kind === 'milestone' ? 'Diamond' : 'Circle', 16)}${taskLink(t, personName(s, t.person))}${dateCell(t.end, t.end < today())}</div>`
              )
              .join('') +
            (q.tasks.every((t) => t.status === 'done') ? empty('Alle Aufgaben erledigt') : '') +
            '</div>'
        : empty('Keine Aufgaben', 'Lege den ersten Arbeitsschritt an.'),
      startBtn(c, 'tasks', p.id)
    ) +
    '</div>' +
    card(
      'Änderungen',
      historyList(
        s.history.filter((e) => e.project === p.id),
        5
      ),
      btn('tab', 'Aktivität', 'ArrowRight', 'messages', 'text reverse')
    )
  )
}
