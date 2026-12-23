import {
  today,
  fmtDay,
  fmtHours,
  fmtClock,
  perc,
  money,
  sum,
  priorities,
  statuses,
  compare,
  contains,
  find,
  allowed,
  dayLabels,
  taskTypes,
  blockers,
  days,
  addDays,
  range,
  monday,
  weekday,
  month,
  unique,
  categories,
  isComplete,
  clamp,
} from './core.js'
import { capacity, getStats, scopeProjects, scoped, criticalPath } from './metrics.js'
import {
  I,
  esc,
  act,
  initialsEl,
  btn,
  iconBtn,
  select,
  asOptions,
  avatar,
  personOpts,
  header,
  blockTitle,
  card,
  metrics,
  table,
  actions,
  keyval,
  queryInput,
  toolbar,
  empty,
  chip,
  dot,
  progress,
  person,
  taskLink,
  note,
  urgency,
  dateCell,
  toggle,
  startBtn,
  personName,
  taskChip,
  projectName,
} from './ui.js'
import { scopeSelect } from './frame.js'
export function subhead(c, title, buttons = '', subtitle = '') {
  return c.project ? blockTitle(title, buttons, subtitle) : header(title, scopeSelect(c) + buttons, subtitle)
}
export const projectPick = (c, required = false) =>
  c.project
    ? ''
    : select(
        'project',
        required ? 'Projekt wählen' : 'Nach Projekt filtern',
        asOptions(
          scopeProjects(c.s, c.portfolio),
          required ? '' : 'Alle Projekte',
          (p) => p.number + ' · ' + p.title
        ),
        c.focus,
        'Folder'
      )
export const showRows = (c, table) => scoped(c.s, c.visible, table)
export const projectList = (c, required = false) => {
  const all = scopeProjects(c.s, c.portfolio)
  return c.project
    ? [c.project]
    : c.f.project
      ? all.filter((p) => p.id === c.f.project)
      : required
        ? all.slice(0, 1)
        : all
}
export const changePeriod = (f, key, description, kind = 'week') =>
  `<div class="date-nav">${iconBtn('date', kind === 'month' ? 'Vorheriger Monat' : 'Früher', 'ChevronLeft', key + ':-1')}<b>${esc(description)}</b>${iconBtn('date', kind === 'month' ? 'Nächster Monat' : 'Später', 'ChevronRight', key + ':1')}${btn('date', 'Heute', '', key + ':0', 'plain small')}</div>`
export function taskRows(c) {
  const { s, f } = c
  const list = showRows(c, 'tasks').filter(
    (t) =>
      (!f.owner || f.owner === t.person || (f.owner === 'none' && !t.person)) &&
      (!f.priority || t.priority === f.priority) &&
      (!f.kind || t.kind === f.kind) &&
      (!f.state ||
        f.state === t.status ||
        (f.state === 'late' && t.end < today() && !isComplete(t)) ||
        (f.state === 'blocked' && blockers(s, t).length)) &&
      contains(
        [
          t.title,
          t.group,
          t.body,
          t.skills,
          ...t.fields.map((x) => x.key + ' ' + x.value),
          projectName(s, t.project),
        ].join(' '),
        f.q
      )
  )
  const sortValue = (t, key) =>
    key === 'project'
      ? projectName(s, t.project)
      : key === 'person'
        ? personName(s, t.person)
        : key === 'status'
          ? statuses[t.status]
          : t[key]
  return list.sort(
    (a, b) => (f.desc ? -1 : 1) * compare(sortValue(a, f.sort || 'end'), sortValue(b, f.sort || 'end'))
  )
}
export const statusPicker = (t, rights) =>
  allowed(rights, 'tasks')
    ? `<label class="picker small status-pick">${I('CircleDot', 14)}<select autocomplete="off" data-move="${t.id}" aria-label="Status, ${esc(t.title)}">${Object.entries(
        statuses
      )
        .map(([v, n]) => `<option value="${v}" ${t.status === v ? 'selected' : ''}>${n}</option>`)
        .join('')}</select>${I('ChevronDown', 14)}</label>`
    : taskChip(t.status)
function taskTable(c, rows) {
  const { f, s } = c
  const heads = Object.entries({
    title: 'Aufgabe',
    project: 'Projekt',
    person: 'Zuständig',
    status: 'Status',
    end: 'Fällig',
    estimate: 'Aufwand',
  }).map(([key, title]) => ({
    label: btn(
      'sort',
      title,
      (f.sort || 'end') === key ? (f.desc ? 'ArrowDown' : 'ArrowUp') : 'ArrowUpDown',
      key,
      'plain tiny reverse'
    ),
    sort: (f.sort || 'end') === key ? (f.desc ? 'descending' : 'ascending') : '',
  }))
  return card(
    '',
    table(
      [...heads, 'Fortschritt', ''],
      rows.map((t) => [
        `<div class="task-entity">${allowed(c.rights, 'tasks') ? iconBtn('finish', (isComplete(t) ? 'Wieder öffnen, ' : 'Abschließen, ') + t.title, isComplete(t) ? 'CircleCheck' : 'Circle', t.id, isComplete(t) ? 'done' : '') : ''}${taskLink(t, [t.kind === 'task' ? '' : taskTypes[t.kind], t.group, blockers(s, t).length ? 'Blockiert' : ''].filter(Boolean).join(' · '))}</div>`,
        esc(projectName(s, t.project)),
        person(s, t.person),
        statusPicker(t, c.rights),
        dateCell(t.end, t.end < today() && !isComplete(t)),
        fmtHours(t.estimate),
        progress(t.progress),
        actions(c, 'tasks', t),
      ]),
      'Aufgaben'
    ),
    '',
    'flush'
  )
}
function taskBoard(c, rows) {
  return `<div class="board">${Object.entries(statuses)
    .map(([status, text], i) => {
      const items = rows.filter((t) => t.status === status),
        color = ['slate', 'violet', 'orange', 'green'][i]
      return `<section data-drop="${status}" class="lane"><div class="lane-title">${dot(color)}<h2>${text}</h2><span class="count">${items.length}</span>${allowed(c.rights, 'tasks') ? iconBtn('new', 'Aufgabe erstellen, ' + text, 'Plus', 'tasks:' + c.focus + ':' + status) : ''}</div>
  ${items
    .map((t) => {
      const due = t.end < today() && !isComplete(t),
        ch = t.checks,
        blocked = blockers(c.s, t)
      return `<article class="card kanban-task" data-card="${t.id}" draggable="${allowed(c.rights, 'tasks')}"><div class="tussen">${chip(projectName(c.s, t.project), find(c.s, 'projects', t.project).color)}${iconBtn('edit', 'Aufgabe bearbeiten, ' + t.title, 'Ellipsis', 'tasks:' + t.id)}</div>${taskLink(t)}
    <div class="task-meta">${t.kind !== 'task' ? chip(taskTypes[t.kind]) : ''}${t.priority === 'high' ? urgency(t.priority) : ''}${blocked.length ? chip('Blockiert', 'orange') : ''}${ch.length ? I('ListChecks', 14) + ch.filter((v) => v.done).length + '/' + ch.length : ''}${t.estimate ? I('Clock3', 13) + fmtHours(t.estimate) : ''}</div>
    ${progress(t.progress, color)}
    <div class="between"><span class="due ${due ? 'danger-text' : ''}">${I('CalendarDays', 14)}${fmtDay(t.end, 'medium')}</span>${person(c.s, t.person, false)}</div>
    ${statusPicker(t, c.rights)}
   </article>`
    })
    .join('')}
  ${!items.length ? '<p class="placeholder">Keine Aufgaben</p>' : ''}</section>`
    })
    .join('')}</div>`
}
export function tasksPage(c) {
  const { s, f } = c,
    rows = taskRows(c)
  const actions =
    (allowed(c.rights, 'export') ? btn('export', 'CSV', 'Download', 'tasks') : '') +
    (allowed(c.rights, 'tasks') ? btn('assistant', 'Aufgabenassistent', 'Sparkles') : '') +
    startBtn(c, 'tasks', c.focus)
  return (
    subhead(
      c,
      'Aufgaben',
      actions,
      rows.length +
        (rows.length === 1 ? ' Aufgabe · ' : ' Aufgaben · ') +
        fmtHours(sum(rows, (t) => t.estimate)) +
        ' geplant'
    ) +
    toolbar(
      projectPick(c),
      queryInput(f.q, 'Aufgaben suchen'),
      select('owner', 'Zuständig', [...personOpts(s), ['none', 'Nicht zugewiesen']], f.owner, 'UserRound'),
      select(
        'state',
        'Aufgabenstatus',
        { '': 'Alle Status', late: 'Überfällig', blocked: 'Blockiert', ...statuses },
        f.state
      ),
      select('kind', 'Aufgabentyp', { '': 'Alle Typen', ...taskTypes }, f.kind),
      select('priority', 'Priorität', { '': 'Alle Prioritäten', ...priorities }, f.priority),
      toggle(
        'board',
        [
          ['list', 'Liste', 'List'],
          ['board', 'Board', 'Columns3'],
        ],
        f.board,
        'Aufgabenansicht'
      )
    ) +
    (f.board === 'board'
      ? taskBoard(c, rows)
      : rows.length
        ? taskTable(c, rows)
        : card(
            '',
            empty(
              'Keine Aufgaben in dieser Auswahl',
              'Starte mit einer Aufgabe oder passe die Filter an.',
              startBtn(c, 'tasks', c.focus),
              'ListChecks'
            )
          ))
  )
}
export function timeline(c) {
  const { s, f, focus } = c
  const n = Number(f.span),
    start = f.from,
    last = addDays(start, n - 1),
    daysPer = n === 14 ? 1 : n === 42 ? 7 : 14
  const all = showRows(c, 'tasks')
  const baseline = s.baselines.find((b) => b.id === f.base && b.project === focus)
  const list =
    f.mode === 'projects'
      ? c.visible
      : all.filter((t) => (!f.owner || f.owner === t.person) && (!f.kind || f.kind === t.kind))
  const byProj = new Map(c.visible.map((p, i) => [p.id, i]))
  const rows = list
    .filter((t) => t.end >= start && t.start <= last)
    .sort((a, b) =>
      f.mode === 'projects'
        ? compare(a.start, b.start)
        : byProj.get(a.project) - byProj.get(b.project) || compare(a.start, b.start)
    )
  const projectMode = f.mode === 'projects'
  const critical = f.path && !projectMode ? criticalPath(all) : null
  const dates = range(start, n / daysPer, daysPer)
  const px = n === 14 ? 47 : n === 42 ? 17 : 8
  const h = 57,
    offset = (x) => (days(start, x) / n) * 100,
    now = offset(today())
  const left = (x) => clamp(offset(x), 0, 100),
    right = (x) => left(addDays(x, 1))
  const connectors = []
  const lines = rows
    .map((r, i) => {
      const x = left(r.start),
        end = right(r.end),
        w = end - x
      const p = projectMode ? r : find(s, 'projects', r.project)
      const isM = r.kind === 'milestone',
        color = p.color
      const predecessors = projectMode ? r.requires : r.depends
      const date = fmtDay(r.start, 'short') + ' – ' + fmtDay(r.end, 'short')
      const pc = projectMode ? getStats(s, r).progress : r.progress
      const old = baseline?.items.find((k) => k.id === r.id)
      for (const key of predecessors) {
        const j = rows.findIndex((x) => x.id === key)
        if (j === -1) continue
        const a = rows[j],
          x1 = right(a.end) * 10,
          y1 = j * h + h / 2,
          x2 = x * 10,
          y2 = i * h + h / 2
        const clash = a.end >= r.start
        const m = (x2 + x1) / 2
        const path =
          x2 - x1 >= 18
            ? `M${x1} ${y1} H${m} V${y2} H${x2}`
            : `M${x1} ${y1} h9 V${y2 + (i < j ? 22 : -22)} H${x2 - 10} V${y2} H${x2}`
        connectors.push(
          `<path d="${path}" class="${clash ? 'clash' : ''}" vector-effect="non-scaling-stroke" marker-end="url(#arrow)"/>`
        )
      }
      const action = projectMode ? 'project' : 'task'
      const warning = predecessors.some((k) => find(s, projectMode ? 'projects' : 'tasks', k).end >= r.start)
      return `<div class="g-row"><div class="g-label">${act(action, r.id, I(isM ? 'Diamond' : projectMode ? p.icon : 'SquareCheckBig', 15) + '<span class="line"><strong>' + esc(r.title) + '</strong><small>' + (warning ? 'Konflikt · ' : '') + esc(date) + ' · ' + pc + ' %</small></span>', 'entity ' + (warning ? 'danger-text' : ''))}</div>
    <div class="g-line">${old && old.start <= last && old.end >= start ? `<span class="baseline" style="left:${left(old.start)}%;width:${right(old.end) - left(old.start)}%" title="Basisplan ${fmtDay(old.start)} – ${fmtDay(old.end)}"></span>` : ''}
      ${act(action, r.id, isM ? '<i></i>' : '<i style="width:' + pc + '%"></i><span>' + esc(r.title) + '</span>', 'g-bar ' + color + (isM ? ' milestone' : '') + (critical?.ids.includes(r.id) ? ' critical' : ''), r.title + ' · ' + date + ' · ' + pc + ' %', `style="left:${x}%;width:${w}%" ${!projectMode && allowed(c.rights, 'tasks') ? 'data-shift="' + r.id + '"' : ''}`)}
    </div></div>`
    })
    .join('')
  const deps = all.filter((t) => t.depends.some((k) => find(s, 'tasks', k).end >= t.start))
  const snapshots = s.baselines.filter((b) => b.project === focus).reverse()
  const dateLabel = fmtDay(start, 'medium') + ' – ' + fmtDay(last)
  return (
    subhead(
      c,
      'Zeitplan',
      (!projectMode && focus && allowed(c.rights, 'tasks')
        ? btn('baseline', 'Basisplan', 'BookmarkPlus', focus) +
          btn('replan', 'Neu planen', 'CalendarSync', focus)
        : '') + startBtn(c, 'tasks', focus)
    ) +
    toolbar(
      changePeriod(f, 'from', dateLabel),
      projectPick(c),
      toggle(
        'span',
        [
          ['14', '2 W.'],
          ['42', '6 W.'],
          ['168', '24 W.'],
        ],
        f.span,
        'Zeitraum'
      ),
      !c.project ? select('mode', 'Planebene', { tasks: 'Aufgaben', projects: 'Projekte' }, f.mode) : '',
      projectMode ? '' : select('kind', 'Aufgabentyp', { '': 'Alle Typen', ...taskTypes }, f.kind),
      !projectMode && snapshots.length
        ? select('base', 'Basisplan', asOptions(snapshots, 'Ohne Basisplan'), f.base)
        : '',
      !projectMode
        ? btn('path', 'Längste Kette', 'Route', '', 'plain small', 'aria-pressed="' + !!f.path + '"')
        : ''
    ) +
    (deps.length && !projectMode
      ? note(
          deps.length +
            ' Terminüberschneidung' +
            (deps.length === 1 ? '' : 'en') +
            ' mit Vorgängern. ' +
            (focus ? '„Neu planen“ zeigt mögliche Verschiebungen.' : 'Wähle ein Projekt für die Neuplanung.'),
          'warn',
          'TriangleAlert'
        )
      : '') +
    (critical
      ? note(
          'Längste Abhängigkeitskette mit ' +
            critical.duration +
            ' Kalendertagen. Die Markierung berücksichtigt Aufgabenlängen, keine Wartezeiten.'
        )
      : '') +
    (lines
      ? `<section class="card flush"><div class="g-scroll" role="region" aria-label="Zeitplan, horizontal verschiebbar" tabindex="0"><div class="gantt" style="--units:${dates.length};--chart:${n * px}px;--row:${h}px">
 <div class="g-header"><div class="g-label">${projectMode ? 'Projekt' : 'Aufgabe'} · ${rows.length}</div><div class="g-dates">${dates.map((d) => '<div class="' + (weekday(d) > 4 && daysPer === 1 ? 'weekend' : '') + '">' + (daysPer === 1 ? dayLabels[weekday(d)] + ' ' + d.slice(8) : fmtDay(d, 'medium')) + '</div>').join('')}</div></div>
 <div class="g-area">${lines}<div class="g-overlay"><svg preserveAspectRatio="none" viewBox="0 0 1000 ${h * rows.length}" aria-hidden="true"><defs><marker id="arrow" markerWidth="5" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0 L5 3 L0 6Z" fill="currentColor"/></marker></defs>${connectors.join('')}</svg>${now >= 0 && now < 100 ? '<span class="today-line" style="left:' + now + '%"></span>' : ''}</div></div>
 </div></div><div class="footnote">${projectMode ? 'Projekt für Details öffnen.' : 'Balken öffnen, ziehen oder mit Alt und Pfeiltaste verschieben.'} Rote Pfeile kennzeichnen Terminkonflikte. ${now >= 0 && now < 100 ? 'Die senkrechte violette Linie zeigt den heutigen Tag.' : ''} ${f.path ? 'Gestrichelt umrandet ist die längste Vorgängerkette.' : ''} ${baseline ? 'Die dünne graue Linie zeigt den Basisplan.' : ''}</div></section>`
      : card(
          '',
          empty(
            'Keine Einträge in diesem Zeitraum',
            'Wähle ein anderes Datum oder öffne den ersten geplanten Eintrag.',
            list.length
              ? btn('date', 'Zum ersten Termin', 'Calendar', 'start:' + list.map((r) => r.start).sort()[0])
              : startBtn(c, 'tasks', focus),
            'CalendarDays'
          )
        ))
  )
}
export function resources(c) {
  const { s, f } = c,
    rows = capacity(s, f.from, 7, c.visible).filter(
      (r) =>
        (!f.team || r.person.team === f.team) &&
        contains([r.person.name, r.person.skills, r.person.role].join(' '), f.q)
    )
  const dates = range(f.from, 7),
    cap = sum(rows, (r) => r.cap),
    planned = sum(rows, (r) => r.planned),
    over = rows.filter((r) => r.over.length)
  const byTeam = unique(s.people.map((p) => p.team).filter(Boolean)).sort(compare)
  const stats = metrics([
    ['Personen', rows.length, byTeam.length + ' Teams', 'Users', 'blue'],
    ['Kapazität', fmtHours(cap), 'Nach Terminen und Abwesenheit', 'CalendarCheck', 'teal'],
    [
      'Geplant',
      fmtHours(planned),
      (cap ? perc(planned, cap) + ' %' : '–') + ' Auslastung',
      'ChartNoAxesCombined',
      'violet',
    ],
    [
      'Engpässe',
      over.length,
      over.length === 1 ? 'Person mit Überlastung' : 'Personen mit Überlastung',
      'TriangleAlert',
      'orange',
    ],
  ])
  const teams = unique(rows.map((r) => r.person.team)).map((t) => {
    const part = rows.filter((r) => r.person.team === t)
    return {
      team: t || 'Ohne Team',
      cap: sum(part, (r) => r.cap),
      load: sum(part, (r) => r.planned),
      count: part.length,
    }
  })
  const workload = table(
    ['Person', ...dates.map((day, i) => dayLabels[weekday(day)] + ' ' + fmtDay(day, 'short')), 'Woche'],
    rows.map((r) => [
      act(
        'edit',
        'people:' + r.person.id,
        initialsEl(r.person.name, r.person.color) +
          '<span class="line"><strong>' +
          esc(r.person.name) +
          '</strong><small>' +
          esc(r.person.team || 'Ohne Team') +
          '</small></span>',
        'entity'
      ),
      ...r.cells.map((cell) => {
        const n = cell.planned,
          x = cell.capacity,
          cls = n > x ? 'red' : !x ? 'slate' : n >= x * 0.86 ? 'orange' : n ? 'green' : 'slate'
        return act(
          'load',
          r.person.id + ':' + cell.day,
          '<b>' + fmtHours(n) + '</b> <small>von ' + fmtHours(x) + '</small>',
          'load ' + cls,
          r.person.name + ', ' + fmtDay(cell.day) + ', ' + fmtHours(n) + ' von ' + fmtHours(x)
        )
      }),
      r.load === null ? chip('Überlastet', 'red') : progress(r.load, r.load > 100 ? 'red' : 'violet'),
    ]),
    'Kalender der Auslastung',
    'workload'
  )
  return (
    subhead(c, 'Ressourcen', startBtn(c, 'people')) +
    toolbar(
      changePeriod(f, 'from', fmtDay(f.from, 'medium') + ' – ' + fmtDay(dates.at(-1))),
      queryInput(f.q, 'Name oder Fähigkeit'),
      select('team', 'Team', [['', 'Alle Teams'], ...byTeam.map((t) => [t, t])], f.team),
      toggle(
        'view',
        [
          ['list', 'Auslastung', 'ChartColumn'],
          ['cards', 'Profile', 'Contact'],
        ],
        f.view,
        'Ressourcenansicht'
      )
    ) +
    stats +
    (!rows.length
      ? card(
          '',
          empty(
            'Keine Personen in dieser Auswahl',
            'Prüfe deine Suche oder lege ein Teammitglied an.',
            startBtn(c, 'people'),
            'Users'
          )
        )
      : f.view === 'cards'
        ? '<div class="cards">' +
          rows
            .map(({ person: p }) =>
              card(
                '',
                `<div class="between">${avatar(p)}${actions(c, 'people', p)}</div><p>${esc([p.team, p.role].filter(Boolean).join(' · '))}</p><div class="chips">${p.skills
                  .split(/[,;]+/)
                  .filter(Boolean)
                  .map((x) => chip(x.trim(), 'violet'))
                  .join(
                    ''
                  )}</div><small>${fmtHours(sum(p.week))} pro Woche · ${money(p.rate, true)} pro Stunde</small>`,
                '',
                'project-tile'
              )
            )
            .join('') +
          '</div>'
        : card(
            'Wochenplanung',
            workload +
              '<p class="footnote">Die Zellen zeigen die geplante Arbeit offener Aufgaben. Rote Tage überschreiten die verfügbare Zeit. Wähle einen Tag, um Arbeit umzuverteilen.</p>',
            btn('page', 'Kalender', 'Calendar', '', 'small text'),
            'flush'
          ) +
          card(
            'Teams',
            table(
              ['Team', 'Personen', 'Kapazität', 'Geplant', 'Verbleibend', 'Auslastung'],
              teams.map((t) => [
                esc(t.team),
                t.count,
                fmtHours(t.cap),
                fmtHours(t.load),
                fmtHours(t.cap - t.load),
                t.cap ? progress(perc(t.load, t.cap), t.load > t.cap ? 'red' : 'violet') : '–',
              ]),
              'Summen je Team'
            ),
            '',
            'flush'
          ))
  )
}
export function capacityDetail(c, id, day) {
  const row = capacity(c.s, day, 1, c.visible).find((x) => x.person.id === id)
  const cell = row.cells[0]
  return (
    blockTitle(row.person.name, '', fmtDay(day, 'long')) +
    keyval([
      ['Regulär', fmtHours(cell.scheduled)],
      ['Verfügbar', fmtHours(cell.capacity)],
      ['Geplant', fmtHours(cell.planned)],
      ['Gebucht', fmtHours(cell.booked)],
    ]) +
    '<h3>Aufgaben</h3>' +
    (cell.work.length
      ? '<div class="list">' +
        cell.work
          .map(
            (w) =>
              `<div class="list-item">${taskLink(w.task, projectName(c.s, w.task.project))}${fmtHours(w.minutes)}${allowed(c.rights, 'tasks') ? btn('assign', 'Zuweisen', 'Users', w.task.id, 'small') : ''}</div>`
          )
          .join('') +
        '</div>'
      : empty('Keine geplanten Aufgaben')) +
    '<h3>Termine und Abwesenheiten</h3>' +
    cell.absent
      .map(
        (a) =>
          `<div class="list-item"><span class="line">${esc(a.title)}<small>${a.minutes ? fmtHours(a.minutes) : 'Ganztägig'}</small></span>${actions(c, 'absences', a)}</div>`
      )
      .join('') +
    (allowed(c.rights, 'staff') ? btn('appointment', 'Kalendereintrag', 'CalendarPlus', id + ':' + day) : '')
  )
}
export function calendarPage(c) {
  const { s, f } = c,
    start = month(f.from),
    first = monday(start)
  const dates = range(first, Math.ceil(days(first, month(start, 1)) / 7) * 7)
  const full = usageEvents(c, dates[0], dates.at(-1))
  const markup = dates
    .map((day) => {
      const entries = full.filter((t) => day >= t.start && day <= t.end)
      return `<div class="day ${day.slice(0, 7) === start.slice(0, 7) ? '' : 'other'} ${today() === day ? 'now' : ''}">
    ${act('day', day, esc(Number(day.slice(8))), 'day-number', fmtDay(day, 'long') + ', ' + entries.length + ' Einträge')}
    ${entries
      .slice(0, 3)
      .map((e) => act(e.action, e.id, esc(e.title), 'entry ' + e.color, fmtDay(day) + ', ' + e.title))
      .join('')}<span class="markers" aria-hidden="true">${entries
      .slice(0, 3)
      .map((e) => dot(e.color))
      .join('')}</span>
    ${entries.length > 3 ? act('day', day, '+' + (entries.length - 3) + ' weitere', 'more-events', '+' + (entries.length - 3) + ' weitere Einträge, ' + fmtDay(day)) : ''}
   </div>`
    })
    .join('')
  const list = full
    .filter((t) => month(t.start) <= start && month(t.end) >= start)
    .sort((a, b) => compare(a.start, b.start))
  return (
    subhead(
      c,
      'Kalender',
      (allowed(c.rights, 'absences') ? btn('importAgenda', 'Importieren', 'FileInput') : '') +
        startBtn(c, 'absences', c.focus)
    ) +
    toolbar(
      changePeriod(f, 'month', fmtDay(start, 'month'), 'month'),
      projectPick(c),
      select('owner', 'Personen', personOpts(s), f.owner),
      select('events', 'Termintyp', { '': 'Alle Einträge', due: 'Fälligkeiten', ...categories }, f.events),
      toggle(
        'cal',
        [
          ['grid', 'Monat', 'CalendarDays'],
          ['list', 'Agenda', 'List'],
        ],
        f.cal,
        'Kalenderansicht'
      )
    ) +
    (f.cal === 'grid'
      ? card(
          '',
          `<div class="scroll"><div class="calendar">${dayLabels.map((d) => '<strong>' + d + '</strong>').join('')}${markup}</div></div><div class="footnote">Die Aufgaben stehen an ihrem Endtermin. Für einen neuen Eintrag wähle den Tag aus.</div>`,
          '',
          'flush'
        )
      : card('Agenda', list.length ? eventList(c, list) : empty('Keine Einträge im Monat')))
  )
}
function usageEvents(c, start, end) {
  const { s, f } = c,
    filter = (r) => !f.owner || f.owner === r.person
  const dates = s.absences
    .filter(
      (a) =>
        filter(a) &&
        a.end >= start &&
        a.start <= end &&
        (!f.events || a.type === f.events) &&
        (!c.focus || a.project === c.focus || !a.project)
    )
    .map((a) => ({
      ...a,
      color: a.type === 'meeting' ? 'blue' : a.type === 'leave' ? 'orange' : 'teal',
      id: 'absences:' + a.id,
      action: 'edit',
      type: categories[a.type],
    }))
  const due = showRows(c, 'tasks')
    .filter((t) => filter(t) && t.end >= start && t.end <= end && (!f.events || f.events === 'due'))
    .map((t) => ({
      ...t,
      start: t.end,
      action: 'task',
      color: isComplete(t) ? 'green' : t.end < today() ? 'red' : 'violet',
      type: taskTypes[t.kind],
    }))
  return [...dates, ...due]
}
const eventList = (c, items) =>
  '<div class="list">' +
  items
    .map(
      (a) =>
        `<div class="list-item">${dot(a.color)}${act(a.action, a.id, '<span class="line"><strong>' + esc(a.title) + '</strong><small>' + a.type + ' · ' + esc(personName(c.s, a.person)) + ' · ' + fmtDay(a.start) + (a.start === a.end ? '' : ' – ' + fmtDay(a.end)) + '</small></span>', 'entity')}${a.action === 'edit' && allowed(c.rights, 'logs') ? btn('eventLog', 'Zeit buchen', 'Clock', a.id.split(':')[1], 'small') : ''}</div>`
    )
    .join('') +
  '</div>'
export function dayDetails(c, day) {
  const items = usageEvents(c, day, day)
  return (
    (items.length ? eventList(c, items) : empty('Keine Einträge an diesem Tag')) +
    toolbar(
      allowed(c.rights, 'staff')
        ? btn('appointment', 'Termin anlegen', 'CalendarPlus', (c.f.owner || '') + ':' + day, 'primary')
        : '',
      allowed(c.rights, 'plan') ? btn('dueTask', 'Aufgabe anlegen', 'Plus', day) : ''
    )
  )
}
export function timePage(c) {
  const { s, f } = c,
    rows = showRows(c, 'logs')
      .filter(
        (r) =>
          (!f.owner || f.owner === r.person) &&
          (!f.bill || String(r.billable) === f.bill) &&
          contains([r.note, personName(s, r.person), projectName(s, r.project)].join(' '), f.q)
      )
      .sort((a, b) => compare(b.day, a.day))
  const active = c.s.timers.filter((t) => !c.focus || t.project === c.focus)
  return (
    subhead(
      c,
      'Zeiterfassung',
      (allowed(c.rights, 'time') ? btn('new', 'Stoppuhr starten', 'Play', 'timers:' + c.focus) : '') +
        startBtn(c, 'logs', c.focus)
    ) +
    toolbar(
      projectPick(c),
      queryInput(f.q, 'Zeiten suchen'),
      select('owner', 'Zeitbuchungen nach Person', personOpts(s), f.owner),
      select(
        'bill',
        'Abrechenbarkeit',
        { '': 'Alle Buchungen', true: 'Abrechenbar', false: 'Intern' },
        f.bill
      )
    ) +
    (active.length
      ? card(
          'Laufende Stoppuhren',
          active
            .map(
              (r) =>
                `<div class="list-item">${person(s, r.person)}<div class="line"><b>${esc(projectName(s, r.project))}</b><small>${esc(find(s, 'tasks', r.task)?.title || r.note)}</small></div><b data-clock="${r.started}">${fmtClock(Math.max(0, (Date.now() - r.started) / 1000))}</b>${allowed(c.rights, 'time') ? btn('stopTimer', 'Stoppen', 'Square', r.id, 'primary') + iconBtn('delete', 'Stoppuhr verwerfen, ' + personName(s, r.person), 'Trash2', 'timers:' + r.id) : ''}</div>`
            )
            .join('')
        )
      : '') +
    metrics([
      ['Arbeitszeit', fmtHours(sum(rows, (r) => r.minutes)), rows.length + ' Buchungen', 'Clock', 'violet'],
      [
        'Abrechenbar',
        fmtHours(
          sum(
            rows.filter((r) => r.billable),
            (r) => r.minutes
          )
        ),
        'Für die Weiterberechnung',
        'ReceiptText',
        'blue',
      ],
      [
        'Personalkosten',
        money(sum(rows, (r) => Math.round((r.rate * r.minutes) / 60))),
        'In den Ist-Kosten enthalten',
        'Wallet',
        'orange',
      ],
      [
        'Leistungswert',
        money(
          sum(
            rows.filter((r) => r.billable),
            (r) => Math.round((r.billRate * r.minutes) / 60)
          )
        ),
        'Noch kein Zahlungseingang',
        'Banknote',
        'teal',
      ],
    ]) +
    card(
      'Zeitbuchungen',
      rows.length
        ? table(
            ['Datum', 'Person', 'Projekt und Aufgabe', 'Dauer', 'Kosten', 'Leistungswert', ''],
            rows.map((r) => [
              fmtDay(r.day, 'numeric'),
              person(s, r.person),
              `<span class="line"><strong>${esc(projectName(s, r.project))}</strong><small>${esc([find(s, 'tasks', r.task)?.title, r.note].filter(Boolean).join(' · '))}</small></span>`,
              fmtHours(r.minutes),
              money(Math.round((r.rate * r.minutes) / 60), true),
              r.billable ? money(Math.round((r.billRate * r.minutes) / 60), true) : '–',
              actions(c, 'logs', r),
            ]),
            'Gebuchte Zeiten'
          )
        : empty('Keine Zeitbuchungen', 'Erfasse Zeit direkt an einer Aufgabe oder nutze die Stoppuhr.'),
      allowed(c.rights, 'export') ? btn('export', 'CSV', 'Download', 'logs', 'small') : '',
      'flush'
    )
  )
}
