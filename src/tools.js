import {
  dealStages,
  weightedValue,
  find,
  allowed,
  blank,
  assert,
  today,
  monday,
  validDay,
  score,
  contains,
  compare,
  addDays,
  phases,
  taskTypes,
  priorities,
  statuses,
  riskStatus,
  reqStatus,
  decisionStatus,
  methods,
  isComplete,
  money,
  fmtDay,
  fmtHours,
} from './core.js'
import { budgetScenario, summary, capacity, riskRating, movedTask, scopeProjects, scoped } from './metrics.js'
import { put, transact } from './schema.js'
// The assistant receives explicit projections. Never return a workspace or an arbitrary row.
const str = (description, maxLength = 70) => ({ type: 'string', minLength: 1, maxLength, description })
const int = (description, minimum, maximum) => ({ type: 'integer', description, minimum, maximum })
const pick = (description, choices) => ({ ...str(description), enum: Object.keys(choices) })
const date = (description) => ({ ...str(description + ' (JJJJ-MM-TT)', 10), format: 'date' })
const portfolio = str('Portfolio-ID aus pmo_portfolio')
const project = str('Projekt-ID aus pmo_projects')
const person = str('Personen-ID aus pmo_capacity')
const title = str('Kurzer eindeutiger Titel', 180)
const start = date('Beginn'),
  end = date('Fälligkeit')
const pages = { limit: int('Anzahl, sonst 25', 1, 100), offset: int('Ab welcher Position, ab 0', 0, 20000) }
const q = str('Suchbegriffe im Titel', 100)
const priority = pick('Priorität', priorities),
  budgetCents = int('Budget in Eurocent', 0, 100000000000)
const withPages = (spec) => ({ ...spec, ...pages })
const decl = (name, title, description, props, required = [], table = '') => ({
  name: 'pmo_' + name,
  title,
  description,
  inputSchema: { type: 'object', properties: props, additionalProperties: false, required },
  table,
})
export const tools = [
  decl(
    'portfolio',
    'Portfolioüberblick',
    'Liest Portfoliokennzahlen und die Liste der Portfolios. Standardmäßig alle laufenden, geplanten, pausierten und abgeschlossenen Projekte. Geldwerte in Eurocent.',
    { portfolio }
  ),
  decl(
    'projects',
    'Projekte suchen',
    'Listet Projekt-IDs, Titel, Nummern, Termine, Ampel und Fortschritt. Archiv nur bei explizitem Filter.',
    withPages({
      portfolio,
      q,
      phase: pick('Projektphase', phases),
      health: pick('Ampel', { good: 1, warn: 1, bad: 1 }),
    })
  ),
  decl(
    'tasks',
    'Aufgaben finden',
    'Sucht Aufgaben mit Fristen, Status, Voraussetzungen und Verantwortung. Optional auf ein Projekt oder überfällige Aufgaben eingrenzen.',
    withPages({
      project,
      q,
      person,
      status: pick('Bearbeitungsstand', statuses),
      late: { type: 'boolean', description: 'Nur überfällige offene Aufgaben' },
    })
  ),
  decl(
    'milestones',
    'Meilensteine',
    'Zeigt Meilensteine nach Fälligkeit. Auf Wunsch nach Projekt und Zeitraum filtern.',
    withPages({ project, start, end })
  ),
  decl(
    'finances',
    'Projektkosten',
    'Vergleicht Budget, Plan, Ist, Prognose, Einnahmen und Marge je Projekt. Alle Geldwerte in Eurocent.',
    withPages({ project })
  ),
  decl(
    'sales',
    'Vertriebschancen',
    'Liest Stufe, Auftragswert, gewichtete offene Chance in Eurocent und Termin je Vertriebsprojekt. Keine Kontaktdaten oder Gesprächsnotizen.',
    withPages({ portfolio, project, stage: pick('Vertriebsphase', dealStages) })
  ),
  decl(
    'capacity',
    'Kapazität',
    'Zeigt Personen-IDs, Namen und Kapazität in Minuten inklusive Überlastung. Standardmäßig die aktuelle Woche.',
    withPages({ person, start, days: int('Anzahl Kalendertage', 1, 31) })
  ),
  decl(
    'risks',
    'Risiken',
    'Listet Risiken absteigend nach Eintrittswahrscheinlichkeit mal Auswirkung. Keine Freitexte außer Titeln.',
    withPages({ project, status: pick('Risikostatus', riskStatus), minimum: int('Mindestwert', 1, 25) })
  ),
  decl(
    'decisions',
    'Entscheidungsbedarf',
    'Zeigt Termine, Titel und Status von Beschlüssen. Enthält keine Begründungen.',
    withPages({ project, status: pick('Beschlussstatus', decisionStatus) })
  ),
  decl(
    'requests',
    'Projektanträge',
    'Liest die Priorisierung nach Nutzwert und die Freigabestände der Anträge.',
    withPages({ portfolio, status: pick('Stand des Antrags', reqStatus) })
  ),
  decl(
    'scenario',
    'Budget simulieren',
    'Rechnet zusätzliche Antragsbudgets je Portfolio in Eurocent durch. Ohne Auswahl alle Anträge in Prüfung, mit leerer Liste nur bestehende Projekte außerhalb des Archivs. Kein Speichervorgang.',
    withPages({
      portfolio,
      requests: {
        type: 'array',
        items: str('Antrags-ID'),
        uniqueItems: true,
        maxItems: 100,
        description: 'Eindeutige IDs von Anträgen in Prüfung aus pmo_requests im gewählten Portfolio.',
      },
    })
  ),
  decl(
    'create_task',
    'Aufgabe vorschlagen',
    'Schlägt eine Aufgabe zur örtlichen Bestätigung vor. Meilenstein mit Start gleich Ende und null Minuten.',
    {
      project,
      title,
      start,
      end,
      person,
      priority,
      kind: pick('Art der Aufgabe', taskTypes),
      estimate: int('Aufwand in Minuten', 0, 6000000),
    },
    ['project', 'title', 'start', 'end'],
    'tasks'
  ),
  decl(
    'change_task',
    'Aufgabenstatus vorschlagen',
    'Schlägt einen Statuswechsel zur Bestätigung vor. Die Version stammt aus pmo_tasks.',
    {
      task: str('Aufgaben-ID'),
      version: int('Version der Aufgabe', 0, 100000000000),
      status: pick('Neuer Stand', statuses),
    },
    ['task', 'version', 'status'],
    'tasks'
  ),
  decl(
    'log_time',
    'Zeitbuchung vorschlagen',
    'Schlägt eine Zeitbuchung vor. Zeitbuchungen nur nach ausdrücklichem Auftrag und nie automatisch erneut vorschlagen.',
    {
      project,
      person,
      task: str('Aufgaben-ID im selben Projekt'),
      day: date('Buchungstag'),
      minutes: int('Dauer in Minuten', 1, 1440),
      billable: { type: 'boolean', description: 'Abrechenbar, sonst nein' },
    },
    ['project', 'person', 'day', 'minutes'],
    'logs'
  ),
  decl(
    'add_risk',
    'Risiko vorschlagen',
    'Schlägt ein neues Risiko mit Prüftermin vor.',
    {
      project,
      title,
      end,
      owner: person,
      probability: int('Wahrscheinlichkeit', 1, 5),
      impact: int('Auswirkung', 1, 5),
    },
    ['project', 'title', 'end', 'probability', 'impact'],
    'risks'
  ),
  decl(
    'add_request',
    'Antrag vorbereiten',
    'Schlägt einen Antrag als Entwurf vor. Kein Einreichen und keine Freigabe.',
    { title, portfolio, start, end, budgetCents, owner: person },
    ['title', 'start', 'end', 'budgetCents'],
    'requests'
  ),
  decl(
    'create_project',
    'Projekt vorschlagen',
    'Schlägt ein Projekt in der Planungsphase vor. Keine automatische Ressourcenbuchung.',
    { title, portfolio, start, end, budgetCents, manager: person, method: pick('Vorgehen', methods) },
    ['title', 'start', 'end', 'budgetCents'],
    'projects'
  ),
]
export const availableTools = (rights, proposals) =>
  allowed(rights, 'export') ? tools.filter((t) => !t.table || (proposals && allowed(rights, t.table))) : []
export function checkParams(tool, args) {
  assert(
    args !== null &&
      typeof args === 'object' &&
      !Array.isArray(args) &&
      [null, Object.prototype].includes(Object.getPrototypeOf(args)),
    'Eingabe muss ein einzelnes Objekt sein.'
  )
  const schema = tool.inputSchema
  for (const key of schema.required) assert(Object.hasOwn(args, key), 'Pflichtfeld fehlt · ' + key)
  for (const [key, value] of Object.entries(args)) {
    assert(Object.hasOwn(schema.properties, key), 'Unbekannte Eingabe.')
    const prop = schema.properties[key]
    let valid =
      prop.type === 'array'
        ? Array.isArray(value) &&
          value.length <= prop.maxItems &&
          value.every(
            (id) =>
              typeof id === 'string' && id.trim() && !id.includes('\0') && id.length <= prop.items.maxLength
          )
        : prop.type === 'integer'
          ? Number.isSafeInteger(value) && value >= prop.minimum && value <= prop.maximum
          : prop.type === 'boolean'
            ? typeof value === 'boolean'
            : typeof value === 'string' &&
              value.trim().length > 0 &&
              !value.includes('\0') &&
              value.length <= prop.maxLength
    if (prop.enum) valid = valid && prop.enum.includes(value)
    if (prop.format === 'date') valid = valid && validDay(value)
    assert(valid, 'Ungültige Eingabe · ' + key)
  }
  if (args.start && args.end) assert(args.start <= args.end, 'Das Ende liegt vor dem Beginn.')
}
function checkIds(s, a) {
  for (const [field, t] of Object.entries({
    project: 'projects',
    portfolio: 'portfolios',
    person: 'people',
    owner: 'people',
    manager: 'people',
    task: 'tasks',
  })) {
    if (field in a) assert(find(s, t, a[field]), 'Unbekannte Kennung · ' + field)
  }
}
export function readTool(s, tool, a = {}) {
  assert(tool && !tool.table, 'Unbekannte Abfrage.')
  checkParams(tool, a)
  checkIds(s, a)
  const d = today(),
    meta = { revision: s.rev, today: d }
  const projects = scopeProjects(s, a.portfolio, !!a.project || a.phase === 'archived').filter(
    (p) => !a.project || a.project === p.id
  )
  const matches = (x) => !a.status || a.status === x.status
  const rows = (t) => scoped(s, projects, t).filter(matches),
    byDay = (a, b) => compare(a.end, b.end) || compare(a.id, b.id)
  const send = (list) => {
    const offset = a.offset || 0,
      items = list.slice(offset, offset + (a.limit || 25))
    return {
      ...meta,
      total: list.length,
      items,
      next: offset + items.length < list.length ? offset + items.length : null,
    }
  }
  switch (tool.name) {
    case 'pmo_portfolio': {
      const x = summary(s, projects, d)
      return {
        ...meta,
        portfolios: s.portfolios.map(({ id, name }) => ({ id, name })),
        scope: a.portfolio || null,
        projects: x.list.length,
        good: x.health[0],
        watch: x.health[1],
        critical: x.health[2],
        openTasks: x.open.length,
        lateTasks: x.late.length,
        highRisks: x.high.length,
        budgetCents: x.budget,
        actualCents: x.actual,
        forecastCents: x.forecast,
        marginCents: x.margin,
      }
    }
    case 'pmo_projects':
      return send(
        summary(
          s,
          projects.filter(
            (p) => (!a.phase || a.phase === p.phase) && contains(p.number + ' ' + p.title, a.q)
          ),
          d
        )
          .list.filter((x) => !a.health || x.health === a.health)
          .map(({ project: p, health, progress, warnings }) => ({
            id: p.id,
            number: p.number,
            title: p.title,
            portfolio: p.portfolio,
            manager: p.manager,
            start: p.start,
            end: p.end,
            phase: p.phase,
            health,
            progress,
            warnings,
            requires: p.requires,
          }))
      )
    case 'pmo_milestones':
    case 'pmo_tasks':
      return send(
        rows('tasks')
          .filter(
            (t) =>
              (tool.name !== 'pmo_milestones' || t.kind === 'milestone') &&
              (!a.start || t.end >= a.start) &&
              (!a.end || t.end <= a.end) &&
              (!a.person || a.person === t.person) &&
              (!a.late || (!isComplete(t) && t.end < d)) &&
              contains(t.title, a.q)
          )
          .sort(byDay)
          .map(
            ({
              id,
              project,
              title,
              kind,
              start,
              end,
              person,
              status,
              priority,
              progress,
              estimate,
              depends,
              v,
            }) => ({
              id,
              project,
              title,
              kind,
              start,
              end,
              person,
              status,
              priority,
              progress,
              estimateMinutes: estimate,
              depends,
              version: v,
            })
          )
      )
    case 'pmo_sales':
      return send(
        projects
          .filter((p) => p.deal && (!a.stage || a.stage === p.deal.stage))
          .map(({ id, deal: x }) => ({
            project: id,
            stage: x.stage,
            amountCents: x.amount,
            chance: x.chance,
            weightedOpenCents: weightedValue(x),
            followUp: x.next || null,
          }))
      )
    case 'pmo_finances':
      return send(
        summary(s, projects, d).list.map((x) => ({
          project: x.project.id,
          title: x.project.title,
          budgetCents: x.project.budget,
          plannedCents: x.plan,
          actualCents: x.actual,
          remainingCents: x.remaining,
          forecastCents: x.forecast,
          revenueCents: x.revenue,
          marginCents: x.margin,
          billableCents: x.billable,
        }))
      )
    case 'pmo_capacity': {
      const begin = a.start || monday(d),
        length = a.days || 7
      assert(
        validDay(addDays(begin, length - 1)),
        'Zeitraum reicht über das letzte unterstützte Jahr hinaus.'
      )
      return send(
        capacity(s, begin, length, projects)
          .filter((x) => !a.person || x.person.id === a.person)
          .map((x) => ({
            person: x.person.id,
            name: x.person.name,
            start: begin,
            days: length,
            availableMinutes: x.cap,
            plannedMinutes: x.planned,
            freeMinutes: x.free,
            bookedMinutes: x.booked,
            overloadedDays: x.over.map((y) => y.day),
          }))
      )
    }
    case 'pmo_risks':
      return send(
        rows('risks')
          .filter((x) => riskRating(x) >= (a.minimum || 1))
          .sort((x, y) => riskRating(y) - riskRating(x) || byDay(x, y))
          .map((x) => ({
            id: x.id,
            project: x.project,
            title: x.title,
            owner: x.owner,
            status: x.status,
            end: x.end,
            probability: x.probability,
            impact: x.impact,
            score: riskRating(x),
          }))
      )
    case 'pmo_decisions':
      return send(
        rows('decisions')
          .sort(byDay)
          .map(({ id, project, title, end, owner, status }) => ({ id, project, title, end, owner, status }))
      )
    case 'pmo_scenario':
      return send(
        budgetScenario(s, a.portfolio, a.requests).map((x) => ({
          portfolio: x.id,
          capCents: x.cap || null,
          committedCents: x.committed,
          additionalCents: x.proposed,
          remainingCents: x.remaining,
          requests: x.count,
        }))
      )
    case 'pmo_requests':
      return send(
        s.requests
          .filter((x) => matches(x) && (!a.portfolio || a.portfolio === x.portfolio))
          .sort((x, y) => score(y) - score(x))
          .map((x) => ({
            id: x.id,
            portfolio: x.portfolio,
            title: x.title,
            score: score(x),
            status: x.status,
            budgetCents: x.budget,
            project: x.project,
          }))
      )
    default:
      throw new Error('Unbekannte Abfrage.')
  }
}

export function prepareTool(s, tool, a, rights) {
  assert(tool?.table && availableTools(rights, true).includes(tool), 'Kein Zugriff auf diese Aktion.')
  checkParams(tool, a)
  checkIds(s, a)
  const { table: t } = tool
  const project = find(s, 'projects', a.project)
  const newRecord = () => blank(s, t, a.project || '', { ...a })
  let row,
    details = []
  const personLabel = (id) => (id ? find(s, 'people', id).name + ' (' + id + ')' : 'Ohne Zuweisung')
  const projectLabel = (p) => p.number + ' · ' + p.title
  if (project) details.push(['Projekt', projectLabel(project)])
  if (a.title) details.push(['Titel', a.title])
  switch (tool.name) {
    case 'pmo_change_task': {
      const current = find(s, 'tasks', a.task)
      assert(current.v === a.version, 'Diese Aufgabe wurde geändert. Frage sie erneut ab.')
      assert(a.status !== current.status, 'Die Aufgabe hat diesen Status schon.')
      row = movedTask(current, a.status)
      details.push(
        ['Projekt', projectLabel(find(s, 'projects', current.project))],
        ['Aufgabe', current.title],
        ['Kennung', current.id],
        ['Status', statuses[current.status] + ' → ' + statuses[row.status]],
        ['Fortschritt', current.progress + ' % → ' + row.progress + ' %']
      )
      break
    }
    case 'pmo_create_task':
      row = newRecord()
      if (row.kind === 'milestone' && a.estimate === undefined) row.estimate = 0
      details.push(
        ['Zeitraum', fmtDay(row.start) + ' – ' + fmtDay(row.end)],
        ['Typ', taskTypes[row.kind]],
        ['Priorität', priorities[row.priority]],
        ['Aufwand', fmtHours(row.estimate)],
        ['Zuständig', personLabel(row.person)]
      )
      break
    case 'pmo_log_time': {
      const person = find(s, 'people', a.person)
      row = { ...newRecord(), rate: person.rate, billRate: person.billRate }
      details.push(
        ['Person', personLabel(row.person)],
        ['Aufgabe', row.task ? find(s, 'tasks', row.task).title + ' (' + row.task + ')' : 'Keine'],
        ['Tag', fmtDay(row.day)],
        ['Dauer', row.minutes + ' Minuten'],
        ['Abrechenbar', row.billable ? 'Ja' : 'Nein'],
        ['Interner Stundensatz', money(row.rate, true)],
        ['Externer Stundensatz', money(row.billRate, true)]
      )
      break
    }
    case 'pmo_add_risk':
      row = newRecord()
      details.push(
        ['Prüfen bis', fmtDay(row.end)],
        ['Wahrscheinlichkeit', row.probability + ' von 5'],
        ['Auswirkung', row.impact + ' von 5'],
        ['Zuständig', personLabel(row.owner)]
      )
      break
    case 'pmo_add_request':
    case 'pmo_create_project':
      row = { ...newRecord(), budget: a.budgetCents }
      delete row.budgetCents
      if (t === 'requests') row.status = 'draft'
      else row.phase = 'planned'
      details.push(
        ['Portfolio', find(s, 'portfolios', row.portfolio)?.name || 'Ohne Portfolio'],
        ['Zeitraum', fmtDay(row.start) + ' – ' + fmtDay(row.end)],
        ['Budget', money(row.budget, true)],
        ['Zuständig', personLabel(row.manager || row.owner)]
      )
      if (t === 'projects')
        details.push(['Projektnummer', row.number], ['Methode', methods[row.method]], ['Phase', 'Geplant'])
      else details.push(['Status', 'Entwurf'])
      break
    default:
      throw new Error('Unbekannte Aktion.')
  }
  const ops = [put(t, row)]
  transact(s, ops, { rights, who: 'WebMCP' })
  return { ops, details }
}
