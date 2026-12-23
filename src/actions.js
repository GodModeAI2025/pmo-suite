import {
  today,
  localDate,
  fmtTime,
  fmtDay,
  allowed,
  find,
  names,
  assert,
  blank,
  addDays,
  validDay,
  month,
  monday,
  money,
  labelOf,
  isComplete,
  statuses,
} from './core.js'
import { summary, getStats, alerts, replan, movedTask, approveRequest, scopeProjects } from './metrics.js'
import { put, remove } from './schema.js'
import { setPref } from './store.js'
import {
  $,
  $$,
  esc,
  I,
  act,
  btn,
  blockTitle,
  table,
  empty,
  note,
  keyval,
  taskLink,
  projectName,
  projLink,
  circle,
  health,
} from './ui.js'
import { input, bool, newRow, editRow, evaluate, assignment, showSuggest, taskDetail } from './forms.js'
import { monthDetails } from './dashboard.js'
import { capacityDetail, dayDetails } from './work.js'
import { formula } from './control.js'
import { settingActions } from './settings.js'
import { connectionActions } from './connections.js'
import { assistant, acceptSteps, importButton } from './importer.js'
import { backup, downloadAttachment, exportData } from './files.js'
import { protectActions } from './protect.js'
import { sealedActions } from './sealed-backup.js'
import { candidates } from './scenario.js'
import { previewTool } from './webmcp.js'

const current = (c, t, id) => {
  const r = find(c.s, t, id)
  assert(r, 'Der Eintrag ist nicht mehr verfügbar.')
  return r
}
function healthInfo(c, id) {
  const p = current(c, 'projects', id)
  const r = getStats(c.s, p)
  c.modal(
    'Projektstatus',
    blockTitle(p.title, health(r.health)) +
      (r.warnings.length
        ? note(esc(r.warnings.join(' · ')), 'warn', 'TriangleAlert')
        : note('Im aktuellen Plan ist keine Warnschwelle erreicht.')) +
      keyval([
        ['Budget', money(p.budget, true)],
        ['Ist-Kosten', money(r.actual, true)],
        ['Prognose', money(r.forecast, true)],
        ['Terminziel', fmtDay(p.end)],
        ['Überfällige Aufgaben', r.late.length],
        ['Hohe Risiken', r.high.length],
      ]) +
      (r.late.length ? '<h3>Überfällig</h3>' + r.late.map((t) => taskLink(t, fmtDay(t.end))).join('') : '') +
      (r.high.length
        ? '<h3>Hohe Risiken</h3>' +
          r.high.map((t) => btn('edit', t.title, 'ShieldAlert', 'risks:' + t.id, 'plain')).join('')
        : '') +
      (r.conflicting.length
        ? '<h3>Terminkonflikte</h3>' + r.conflicting.map((t) => taskLink(t, fmtDay(t.end))).join('')
        : '') +
      (r.projectDeps.length
        ? '<h3>Projektabhängigkeiten</h3>' + r.projectDeps.map((t) => projLink(t)).join('')
        : ''),
    btn('healthHelp', 'Berechnung', 'Info') + btn('project', 'Zum Projekt', 'ArrowRight', id, 'primary')
  )
}
function alertList(c) {
  const items = alerts(c.s, scopeProjects(c.s, c.portfolio))
  c.modal(
    'Hinweise',
    items.length
      ? '<div class="list">' +
          items
            .map(({ kind, row, level, detail, route }) =>
              act(
                route || (kind === 'tasks' ? 'task' : kind === 'projects' ? 'health' : 'edit'),
                kind === 'tasks' || kind === 'projects' ? row.id : kind + ':' + row.id,
                circle(level === 'bad' ? 'TriangleAlert' : 'Bell', level === 'bad' ? 'red' : 'orange') +
                  '<span class="line"><strong>' +
                  esc(row.title) +
                  '</strong><small>' +
                  esc(detail) +
                  '</small></span>' +
                  I('ChevronRight'),
                'list-item result'
              )
            )
            .join('') +
          '</div>'
      : empty('Keine Hinweise', 'Zurzeit gibt es keine fälligen Aufgaben oder Warnungen.', '', 'Bell')
  )
}
function projectMenu(c, id) {
  const p = current(c, 'projects', id)
  c.modal(
    p.title,
    '<div class="action-list">' +
      btn('project', 'Projekt öffnen', 'FolderOpen', id) +
      btn(
        'edit',
        allowed(c.rights, 'projects') ? 'Projekt bearbeiten' : 'Projektdaten',
        'Pencil',
        'projects:' + id
      ) +
      btn('health', 'Status prüfen', 'Activity', id) +
      (allowed(c.rights, 'tasks') ? btn('new', 'Aufgabe anlegen', 'SquarePlus', 'tasks:' + id) : '') +
      btn('openPlan', 'Zeitplan öffnen', 'ChartGantt', id) +
      (allowed(c.rights, 'projects')
        ? btn('archive', p.phase === 'archived' ? 'In Planung zurückholen' : 'Archivieren', 'Archive', id)
        : '') +
      '</div>'
  )
  c.modalRow = p
}
async function archive(c, id) {
  const p = c.modalRow
  assert(p && p.id === id, 'Dieses Projekt ist nicht mehr verfügbar.')
  const restore = p.phase === 'archived'
  if (!restore)
    assert(
      !c.s.timers.some((t) => t.project === id),
      'Bitte zuerst alle Stoppuhren für dieses Projekt beenden.'
    )
  if (
    await c.confirm(
      restore ? 'Projekt wieder aktivieren?' : 'Projekt archivieren?',
      esc(p.title) +
        ' · ' +
        (restore
          ? 'Das Projekt wechselt in die Planung.'
          : 'Das Projekt verschwindet aus den laufenden Übersichten. Sämtliche Einträge bleiben über den Phasenfilter verfügbar.'),
      restore ? 'Aktivieren' : 'Archivieren'
    )
  ) {
    await c.save(
      [put('projects', { ...p, phase: restore ? 'planned' : 'archived' })],
      restore ? 'Projekt ist wieder in Planung' : 'Projekt archiviert'
    )
  }
}
export function filter(c, k, v) {
  if (k === 'portfolio') {
    c.portfolio = v
    c.f.project = ''
    c.f.base = ''
    c.f.scenario = null
    if ($('#dialog').open) {
      c.go('home')
      return
    }
  } else if (['metric', 'graph', 'ring', 'lower', 'months'].includes(k)) {
    c.display[k] = v
    setPref('display:' + c.s.id, c.display)
  } else if (Object.hasOwn(c.f, k)) {
    if (k === 'project') c.f.base = ''
    c.f[k] = v
  } else throw new Error('Unbekannter Filter.')
  c.render(false, k !== 'portfolio')
}
function dateChange(c, spec) {
  const [kind, step] = spec.split(':')
  const t = c.page === 'timeline' || c.tab === 'timeline'
  const shift = t ? Number(c.f.span) : 7
  const f = c.f
  let next
  if (kind === 'start') next = monday(step)
  else if (kind === 'month') next = step === '0' ? month(today()) : month(f.from, Number(step))
  else
    next =
      step === '0'
        ? t
          ? addDays(monday(today()), -7)
          : monday(today())
        : addDays(f.from, shift * Number(step))
  assert(validDay(next) && validDay(addDays(next, shift - 1)), 'Ende des Kalenders erreicht.')
  f.from = next
  c.render(false, true)
}
function inspectTask(c, id) {
  taskDetail(c, id)
  c.detail = find(c.s, 'tasks', id)
}
async function review(c, id, approve) {
  const r = c.review
  assert(r?.id === id, 'Dieser Antrag wurde inzwischen geschlossen.')
  const reason = $('#review').elements.reason.value.trim()
  if (!approve) assert(reason, 'Bitte begründe die Ablehnung.')
  const ops = approve
    ? approveRequest(c.s, { ...r, reason })
    : [put('requests', { ...r, reason, status: 'declined' })]
  if (approve)
    assert(
      c.s.rev === c.reviewRev,
      'Der Bereich wurde aktualisiert. Prüfe den Antrag und den Budgetrahmen erneut.'
    )
  if (
    !(await c.confirm(
      approve ? 'Projekt freigeben?' : 'Antrag ablehnen?',
      keyval(
        [
          ['Antrag', esc(r.title)],
          ['Budget', money(r.budget, true)],
          ['Begründung', esc(reason || '–')],
        ],
        'vertical'
      ),
      approve ? 'Freigeben' : 'Ablehnen',
      !approve
    ))
  )
    return
  await c.save(
    ops,
    approve ? 'Projekt freigegeben' : 'Antrag abgelehnt',
    approve ? { revision: c.reviewRev } : {}
  )
  if (approve) c.go('project', {}, ops[1].id)
}
async function discard(c, spec) {
  const [t, id] = spec.split(':')
  const r = c.edit?.row.id === id && c.edit.table === t ? c.edit.row : current(c, t, id)
  const message =
    t === 'timers'
      ? 'Die laufende Zeit wird nicht gebucht.'
      : 'Verknüpfte Einträge müssen zuerst gelöst werden.'
  if (
    await c.confirm(
      names[t] + ' löschen?',
      note('„' + esc(labelOf(r)) + '“ entfernen? ' + message, 'warn'),
      'Löschen',
      true
    )
  )
    await c.save([remove(t, r)], names[t] + ' entfernt')
}
export async function move(c, row, status) {
  assert(row && Object.hasOwn(statuses, status), 'Der gewählte Status ist ungültig.')
  if (row.status === status) return
  await c.save([put('tasks', movedTask(row, status))], row.title + ' · ' + statuses[status])
}
export async function step(c, el) {
  const [id, n, v] = el.dataset.step.split(':')
  const task = current(c, 'tasks', id)
  assert(task.v === +v, 'Die Aufgabe wurde inzwischen geändert. Bitte öffne sie erneut.')
  const checks = task.checks.map((x, i) => (i === +n ? { ...x, done: el.checked } : x))
  const updated = task.status === 'done' && !el.checked ? movedTask(task, 'doing') : task
  await c.save([put('tasks', { ...updated, checks })], 'Checkliste gespeichert', { stay: true })
  inspectTask(c, id)
  $$('[data-step]')[Number(n)]?.focus()
}
export async function shiftTask(c, t, delta) {
  if (!delta) return
  const row = { ...t, start: addDays(t.start, delta), end: addDays(t.end, delta) }
  const project = find(c.s, 'projects', row.project)
  const conflict = c.s.tasks.some(
    (x) =>
      (x.depends.includes(row.id) && x.start <= row.end) || (row.depends.includes(x.id) && x.end >= row.start)
  )
  if (
    await c.confirm(
      'Termin verschieben?',
      blockTitle(t.title) +
        keyval(
          [
            ['Bisher', fmtDay(t.start) + ' – ' + fmtDay(t.end)],
            ['Neu', fmtDay(row.start) + ' – ' + fmtDay(row.end)],
          ],
          'vertical'
        ) +
        (conflict
          ? note(
              'Es entsteht eine Überschneidung mit mindestens einem verknüpften Termin. Nutze anschließend „Neu planen“.',
              'warn'
            )
          : '') +
        (project.end < row.end || project.start > row.start
          ? note('Dieser Termin liegt außerhalb des Projektzeitraums.', 'warn')
          : ''),
      'Verschieben'
    )
  )
    await c.save([put('tasks', row)], 'Termin verschoben')
}
function baseline(c, id) {
  const p = current(c, 'projects', id)
  const tasks = c.s.tasks.filter((t) => t.project === id)
  assert(tasks.length, 'Bitte zuerst mindestens eine Aufgabe einplanen.')
  const items = tasks.map(({ id, title, start, end, estimate }) => ({ id, title, start, end, estimate }))
  newRow(
    c,
    'baselines:' + id,
    {
      title: 'Plan ' + fmtDay(today()) + ' · ' + (c.s.baselines.filter((b) => b.project === id).length + 1),
      items,
    },
    {
      special: true,
      info: note(
        esc(p.title) + ' · ' + items.length + ' Termine werden mit ihrem aktuellen Stand gesichert.'
      ),
      done: (r) => {
        c.f.base = r.id
        c.render()
      },
    }
  )
}
async function reschedule(c, id) {
  const p = current(c, 'projects', id)
  const changes = replan(c.s, id),
    rev = c.s.rev
  if (!changes.length)
    return c.modal(
      'Terminplan',
      note(
        'Alle offenen Aufgaben beginnen nach dem Ende ihrer Vorgänger. Erledigte Aufgaben und das Projektende bleiben unverändert.'
      )
    )
  const outside = changes.filter((t) => t.end > p.end)
  c.modal(
    'Abhängigkeiten einplanen',
    note(
      'Offene Aufgaben beginnen frühestens am Tag nach ihrem letzten Vorgänger. Die Dauer bleibt gleich. Termine anderer Projekte bleiben erhalten.'
    ) +
      (outside.length
        ? note(
            'Das Projektende wird bei ' +
              outside.length +
              ' Einträgen überschritten. Passe es gegebenenfalls im Projekt an.',
            'warn'
          )
        : '') +
      table(
        ['Aufgabe', 'Bisheriger Start', 'Neuer Start', 'Neues Ende'],
        changes.map((t) => [
          esc(t.title),
          fmtDay(find(c.s, 'tasks', t.id).start),
          fmtDay(t.start),
          fmtDay(t.end),
        ]),
        'Terminänderungen'
      ) +
      '<form id="reschedule"></form>',
    importButton('reschedule', 'Termine übernehmen')
  )
  c.submit = () =>
    c.save(
      changes.map((r) => put('tasks', r)),
      'Terminplan aktualisiert',
      { revision: rev }
    )
}

export function timerLines(timer, now) {
  assert(now >= timer.started, 'Die Systemzeit liegt vor dem Start der Stoppuhr.')
  assert(
    now - timer.started < 367 * 86400000,
    'Die Stoppuhr läuft länger als ein Jahr. Bitte die Zeiten manuell buchen und den Timer verwerfen.'
  )
  const lines = []
  let a = new Date(timer.started),
    running = 0
  do {
    const next = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1)
    const end = Math.min(+next, now),
      minutes = Math.max(1, Math.round((end - timer.started) / 60000))
    const span = minutes - running
    if (span > 0) lines.push({ day: localDate(a), minutes: span })
    running = minutes
    a = next
  } while (+a < now)
  return lines
}
function stopTimer(c, id) {
  const timer = current(c, 'timers', id),
    p = current(c, 'people', timer.person),
    now = Date.now()
  const lines = timerLines(timer, now)
  c.modal(
    'Zeitbuchung prüfen',
    blockTitle(
      projectName(c.s, timer.project),
      '',
      p.name + ' · ' + fmtTime(timer.started) + ' – ' + fmtTime(now)
    ) +
      (timer.task ? '<p>' + esc(find(c.s, 'tasks', timer.task)?.title) + '</p>' : '') +
      note(
        'Die Buchung reicht bis zum Klick auf „Stoppen“, gerundet auf volle Minuten. Beim Abbrechen läuft die Stoppuhr weiter.'
      ) +
      '<form id="booking"><div class="fields">' +
      lines
        .map((r, i) =>
          input('time' + i, fmtDay(r.day) + ' · Minuten', Math.min(r.minutes, 1440), {
            type: 'number',
            attr: 'min="0" max="1440" step="1"',
            required: true,
          })
        )
        .join('') +
      input('note', 'Hinweis', timer.note, { wide: true, maxlength: 1600 }) +
      bool('billable', 'Abrechenbar', timer.billable) +
      '</div></form>',
    importButton('booking', 'Buchen und beenden')
  )
  c.submit = async () => {
    const form = $('#booking').elements
    const ops = lines
      .map((r, i) =>
        blank(c.s, 'logs', timer.project, {
          day: r.day,
          person: p.id,
          task: timer.task,
          minutes: Number(form['time' + i].value),
          rate: p.rate,
          billRate: p.billRate,
          note: form.note.value,
          billable: form.billable.checked,
        })
      )
      .filter((x) => x.minutes > 0)
      .map((x) => put('logs', x))
    assert(ops.length, 'Erfasse mindestens eine Minute oder verwirf die Stoppuhr.')
    await c.save([...ops, remove('timers', timer)], 'Arbeitszeit gebucht')
  }
}
export const actions = {
  ...settingActions,
  ...connectionActions,
  close: (c) => c.dismiss(),
  toggleNav: (c) => {
    if (c.mobile.matches) c.nav(!c.navOpen)
    else {
      c.compact = !c.compact
      setPref('compact', c.compact)
      c.nav(false)
    }
  },
  hideNav: (c) => {
    c.nav(false)
    $('[data-act=toggleNav]').focus()
  },
  page: (c, id) => {
    if (id === 'time' && c.s.timers.some((t) => !c.visible.some((p) => p.id === t.project))) c.portfolio = ''
    c.go(id)
  },
  tab: (c, tab) => c.go('project', {}, c.projectId, tab),
  project: (c, id) => {
    const p = current(c, 'projects', id)
    if (c.portfolio && p.portfolio !== c.portfolio) c.portfolio = p.portfolio
    c.go('project', {}, id)
  },
  util: (c) => c.go('resources', { from: today() }),
  refresh: async (c) => {
    await c.refresh(true)
    c.toast('Bereich aktualisiert')
  },
  byHealth: (c, id) => c.go('projects', { health: id }),
  health: healthInfo,
  alerts: alertList,
  archive,
  projectMenu,
  openPlan: (c, id) => c.go('project', {}, id, 'timeline'),
  sort: (c, k) => {
    c.f.desc = c.f.sort === k ? !c.f.desc : false
    c.f.sort = k
    c.render(false, true)
  },
  batch: (c, id) => {
    c.f.scenario = id === 'all' ? candidates(c).map((x) => x.id) : []
    c.render(false, true)
  },
  switch: (c, id) => filter(c, ...id.split(':')),
  healthHelp: (c) =>
    c.modal(
      'Wie wird die Ampel berechnet?',
      `<div class="vstack"><div>${health('bad')}<p>Budget überschritten, Projekt überfällig, offener Meilenstein verpasst, Aufgabe mehr als sieben Tage überfällig oder offenes Risiko ab 15 Punkten.</p></div>
 <div>${health('warn')}<p>Beispiele sind eine Prognose über Budget, sich überschneidende Termine, ein fälliges Risiko, ein pausiertes Projekt oder offene Aufgaben nach Abschluss.</p></div><div>${health('good')}<p>Keine Warnschwelle erreicht. Fehlende Plandaten allein lösen keine Warnung aus.</p></div>${note('Kritische Hinweise haben Vorrang. Archivierte Projekte sind in der Hauptübersicht ausgeblendet.')}</div>`
    ),
  monthDetail: (c, day) => c.modal('Monatsvergleich', monthDetails(c, day, summary(c.s, c.visible))),
  scores: (c) =>
    c.modal(
      'Wie wird priorisiert?',
      note(
        'Die fünf Bewertungen reichen von 1 bis 5. Hoher Nutzen und strategische Bedeutung heben den Wert. Hoher Aufwand und hohe Risiken senken ihn.'
      ) +
        keyval([
          ['Nutzen', '4-fach'],
          ['Strategie', '3-fach'],
          ['Dringlichkeit', '2-fach'],
          ['Geringer Aufwand', '2-fach'],
          ['Niedriges Risiko', '1-fach'],
        ]) +
        '<p>Die gewichtete Summe wird auf 0 bis 100 Punkte umgerechnet. Ein hoher Wert erleichtert den Vergleich. Die Freigabe triffst du selbst.</p>'
    ),
  new: (c, id) => newRow(c, id),
  edit: editRow,
  delete: discard,
  suggest: showSuggest,
  usePerson: (c, id) => {
    const el = $('#record').elements.person
    el.value = id
    el.dispatchEvent(new Event('input', { bubbles: true }))
    $('#suggest').hidden = true
    el.focus()
  },
  task: inspectTask,
  finish: (c, id) => {
    const t = c.detail?.id === id ? c.detail : current(c, 'tasks', id)
    return move(c, t, isComplete(t) ? 'doing' : 'done')
  },
  evaluate,
  approve: (c, id) => review(c, id, true),
  decline: (c, id) => review(c, id, false),
  assign: assignment,
  assigned: (c, id) => c.save([put('tasks', { ...c.assignment, person: id })], 'Aufgabe neu zugewiesen'),
  linked: (c, spec) => {
    const [key, id] = spec.split(':'),
      task = current(c, 'tasks', id)
    newRow(c, key + ':' + task.project, {
      task: id,
      ...(['logs', 'timers'].includes(key) && task.person ? { person: task.person } : {}),
    })
  },
  download: downloadAttachment,
  assistant,
  acceptSteps,
  baseline,
  replan: reschedule,
  path: (c) => {
    c.f.path = !c.f.path
    c.render(false, true)
  },
  date: dateChange,
  load: (c, spec) => c.modal('Tagesplanung', capacityDetail(c, ...spec.split(':'))),
  appointment: (c, spec) => {
    const [person, day] = spec.split(':')
    newRow(c, 'absences:' + c.focus, { start: day, end: day, ...(person ? { person } : {}) })
  },
  day: (c, day) => c.modal(fmtDay(day, 'long'), dayDetails(c, day)),
  dueTask: (c, day) =>
    newRow(c, 'tasks:' + c.focus, { start: day, end: day, ...(c.f.owner ? { person: c.f.owner } : {}) }),
  eventLog: (c, id) => {
    const e = current(c, 'absences', id)
    newRow(
      c,
      'logs:' + e.project,
      { note: e.title, day: e.start, person: e.person, minutes: e.minutes || 480 },
      { info: note('Prüfe den Buchungstag und die Dauer. Eine Buchung gilt immer für einen einzelnen Tag.') }
    )
  },
  stopTimer,
  export: exportData,
  print: (c) => exportData(c, 'print'),
  backup,
  formula: (c) => c.modal('Kosten und Prognose', formula()),
  cell: (c, id) => filter(c, 'cell', c.f.cell === id ? '' : id),
  convert: (c, id) => {
    const node = current(c, 'nodes', id)
    assert(!node.task, 'Zu dieser Idee gibt es schon eine Aufgabe.')
    newRow(
      c,
      'tasks:' + node.project,
      { title: node.title, body: node.body },
      { title: 'Idee als Aufgabe planen', after: (t) => [put('nodes', { ...node, task: t.id })] }
    )
  },
  child: (c, id) => newRow(c, 'nodes:' + c.focus, { parent: id || '' }),
  mcpOn: (c, id) => c.mcp.enable(id === 'write'),
  mcpOff: (c) => {
    c.mcp.stop()
    c.render()
    c.toast('WebMCP-Freigabe beendet')
  },
  toolLocal: previewTool,
  ...protectActions,
  ...sealedActions,
}
