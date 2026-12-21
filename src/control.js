import {
  today,
  fmtDay,
  fmtHours,
  fmtTime,
  perc,
  money,
  sum,
  compare,
  contains,
  find,
  allowed,
  kinds,
  accountTypes,
  decisionStatus,
  addDays,
  unique,
  riskStatus,
  lineCost,
} from './core.js'
import { capacity, summary, alerts, riskRating } from './metrics.js'
import {
  I,
  esc,
  act,
  btn,
  iconBtn,
  select,
  personOpts,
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
  progress,
  projLink,
  person,
  taskLink,
  health,
  link,
  historyList,
  note,
  dateCell,
  toggle,
  startBtn,
  personName,
  taskChip,
  projectName,
  formatSize,
  riskChip,
} from './ui.js'
import { salesReport } from './sales.js'
import { subhead, projectPick, showRows } from './work.js'

const euro = (n) => `<span class="amount ${n < 0 ? 'danger-text' : ''}">${money(n, true)}</span>`
export function fundingTable(list) {
  return list.length
    ? table(
        ['Projekt', 'Budget', 'Plan-Kosten', 'Ist-Kosten', 'Verfügbar', 'Prognose', 'Ist-Einnahmen', 'Marge'],
        list.map((q) => [
          projLink(q.project),
          ...[q.project.budget, q.plan, q.actual, q.remaining, q.forecast, q.revenue, q.margin].map(euro),
        ]),
        'Projektfinanzen'
      )
    : empty('Keine Projekte in dieser Auswahl')
}
function sums(x) {
  const pairs = [
    ['Fremd- und Sachkosten', x.plan - x.list.reduce((a, q) => a + q.plannedLabor, 0), x.expense],
    ['Personalkosten', sum(x.list, (q) => q.plannedLabor), x.labor],
    ['Alle Kosten', x.plan, x.actual],
    ['Einnahmen', x.planRevenue, x.revenue],
    ['Marge', x.planRevenue - x.plan, x.margin],
  ]
  return table(
    ['Position', 'Plan', 'Ist', 'Ist − Plan'],
    pairs.map(([label, p, a], n) => [
      label,
      euro(p),
      euro(a),
      '<span class="amount ' +
        ((n < 3 ? a > p : a < p) ? 'danger-text' : '') +
        '">' +
        money(a - p, true) +
        '</span>',
    ]),
    'Plan- und Ist-Vergleich'
  )
}
export function moneyRows(c) {
  const { s, f } = c
  return showRows(c, 'amounts')
    .filter(
      (r) =>
        (!f.stage || f.stage === r.stage) &&
        (!f.kind || f.kind === r.kind) &&
        contains([projectName(s, r.project), r.category, r.note].join(' '), f.q)
    )
    .sort((a, b) => compare(b.day, a.day))
}
export function finance(c) {
  const { s, f } = c,
    x = summary(s, c.visible),
    rows = moneyRows(c)
  const options = btn('formula', 'Berechnung', 'Info') + startBtn(c, 'amounts', c.focus)
  const summaryKpis = metrics([
    ['Gesamtbudget', money(x.budget), money(x.remaining) + ' verfügbar', 'Wallet', 'violet'],
    ['Ist-Kosten', money(x.actual), money(x.labor) + ' für Arbeit', 'ChartColumn', 'blue'],
    ['Prognose', money(x.forecast), money(x.budget - x.forecast) + ' Reserve', 'ChartSpline', 'orange'],
    ['Marge', money(x.margin), money(x.revenue) + ' Einnahmen', 'Coins', 'teal'],
  ])
  const breakdown = [
    ...unique(x.ledger.filter((r) => r.kind === 'expense' && r.stage === 'actual').map((r) => r.category)),
  ].map((n) => [
    n,
    sum(
      x.ledger.filter((r) => r.kind === 'expense' && r.stage === 'actual' && r.category === n),
      (r) => r.amount
    ),
  ])
  if (x.labor) breakdown.push(['Personalkosten aus Zeitbuchungen', x.labor])
  const graph = breakdown
    .sort((a, b) => b[1] - a[1])
    .map(
      ([label, n]) =>
        `<div><div class="between"><b>${esc(label)}</b>${euro(n)}</div>${progress(perc(n, x.actual), 'violet')}</div>`
    )
    .join('')
  return (
    subhead(c, 'Finanzen', options) +
    toolbar(
      projectPick(c),
      toggle(
        'ledger',
        [
          ['overview', 'Übersicht', 'ChartColumn'],
          ['lines', 'Buchungen', 'ReceiptText'],
        ],
        f.ledger,
        'Finanzansicht'
      )
    ) +
    summaryKpis +
    (f.ledger === 'lines'
      ? toolbar(
          queryInput(f.q, 'Buchungen durchsuchen'),
          select('kind', 'Art', { '': 'Einnahmen und Ausgaben', ...kinds }, f.kind),
          select('stage', 'Buchungstyp', { '': 'Plan und Ist', ...accountTypes }, f.stage)
        ) +
        card(
          'Finanzposten',
          rows.length
            ? table(
                ['Datum', 'Kategorie', 'Projekt', 'Typ', 'Art', 'Betrag', ''],
                rows.map((r) => [
                  dateCell(r.day, false),
                  '<span class="line"><strong>' +
                    esc(r.category) +
                    '</strong><small>' +
                    esc(r.note) +
                    '</small></span>',
                  esc(projectName(s, r.project)),
                  chip(accountTypes[r.stage], r.stage === 'plan' ? 'slate' : 'blue'),
                  chip(kinds[r.kind], r.kind === 'expense' ? 'orange' : 'green'),
                  euro(r.amount),
                  actions(c, 'amounts', r),
                ]),
                'Posten'
              )
            : empty('Keine passenden Posten'),
          allowed(c.rights, 'export') ? btn('export', 'CSV', 'Download', 'amounts', 'small') : '',
          'flush'
        )
      : '<div class="two-col money-panels">' +
        card('Plan und Ist', sums(x), '', 'flush') +
        card(
          'Wofür die Mittel eingesetzt wurden',
          graph ? '<div class="breakdown">' + graph + '</div>' : empty('Noch keine Ist-Kosten')
        ) +
        '</div>' +
        card(
          'Budgets nach Projekt',
          fundingTable(x.list),
          btn('switch', 'Buchungen ansehen', 'ArrowRight', 'ledger:lines', 'text reverse'),
          'flush'
        ) +
        note(
          'Die Prognose berücksichtigt Ist-Kosten und offene Plananteile. ' +
            money(x.riskValue) +
            ' gewichtete Risikokosten sind gesondert ausgewiesen.'
        ))
  )
}
export const formula = () =>
  keyval(
    [
      [
        'Ist-Kosten',
        'Gebuchte Ausgaben plus Minuten je Zeitbuchung mal internem Stundensatz. Die Sätze sind in jeder Buchung gespeichert.',
      ],
      [
        'Plan-Kosten',
        'Geplante Ausgaben plus Aufgabenaufwand zum aktuellen Satz der zugewiesenen Person. Ohne Zuweisung bleiben Lohnkosten offen.',
      ],
      [
        'Prognose',
        'Bisherige Personalkosten plus anteilige Kosten der Restarbeit plus der höhere Betrag aus geplanten oder tatsächlichen Sachausgaben je Projekt.',
      ],
      [
        'Marge',
        'Erfasste Einnahmen abzüglich aller Kosten. Abrechenbare Stunden fließen erst nach separater Buchung als Einnahme ein.',
      ],
      ['Verfügbar', 'Genehmigtes Budget abzüglich Ist-Kosten.'],
      [
        'Risikokosten',
        'Möglicher Schaden mal Eintrittsstufe geteilt durch fünf. Das ist eine Planungshilfe, keine gebuchte Ausgabe.',
      ],
    ],
    'vertical'
  )
export function riskRows(c) {
  const { s, f } = c
  return showRows(c, 'risks')
    .filter(
      (r) =>
        (!f.owner || f.owner === r.owner) &&
        (!f.state || f.state === r.status || (f.state === 'unclosed' && r.status !== 'closed')) &&
        (!f.cell || f.cell === r.probability + '-' + r.impact) &&
        contains([r.title, r.response, projectName(s, r.project)].join(' '), f.q)
    )
    .sort((a, b) => riskRating(b) - riskRating(a))
}
function riskMatrix(rows, cell) {
  return `<div class="matrix-grid"><span class="y-axis">Eintrittsstufe</span><div class="matrix">${[
    5, 4, 3, 2, 1,
  ]
    .map(
      (y) =>
        '<span>' +
        y +
        '</span>' +
        [1, 2, 3, 4, 5]
          .map((x) => {
            const count = rows.filter((r) => r.impact === x && r.probability === y).length
            return act(
              'cell',
              y + '-' + x,
              count || '·',
              'heat ' + (x * y >= 15 ? 'red' : x * y >= 8 ? 'orange' : 'green'),
              'Stufe ' + y + ', Auswirkung ' + x + ', Anzahl ' + count,
              'aria-pressed="' + (cell === y + '-' + x) + '"'
            )
          })
          .join('')
    )
    .join(
      ''
    )}<span></span>${[1, 2, 3, 4, 5].map((n) => '<span>' + n + '</span>').join('')}</div><span class="x-axis">Auswirkung</span></div>`
}
export function risks(c) {
  const { s, f } = c,
    rows = riskRows(c),
    base = riskRows({ ...c, f: { ...f, cell: '' } }),
    active = base.filter((r) => r.status !== 'closed')
  const counts = [
    base.filter((r) => riskRating(r) >= 15).length,
    base.filter((r) => riskRating(r) >= 8 && riskRating(r) < 15).length,
    base.filter((r) => riskRating(r) < 8).length,
  ]
  return (
    subhead(c, 'Risikomanagement', startBtn(c, 'risks', c.focus)) +
    toolbar(
      projectPick(c),
      select(
        'state',
        'Risikostatus',
        { '': 'Alle Status', unclosed: 'Nicht geschlossen', ...riskStatus },
        f.state
      ),
      select('owner', 'Verantwortlich', personOpts(s), f.owner),
      queryInput(f.q, 'Risiken suchen')
    ) +
    '<div class="two-col risk-panels">' +
    card(
      'Risikomatrix',
      riskMatrix(base, f.cell),
      f.cell ? btn('cell', 'Filter entfernen', 'X', '', 'small') : ''
    ) +
    card(
      'Bewertung',
      `<div class="rating">${['Hoch · 15 bis 25', 'Mittel · 8 bis 14', 'Niedrig · 1 bis 7'].map((l, i) => '<div class="between">' + chip(l, ['red', 'orange', 'green'][i], true) + '<b>' + counts[i] + '</b></div>').join('')}<div class="between"><span>Gewichtete Risikokosten</span><b>${money(sum(active, (r) => Math.round((r.cost * r.probability) / 5)))}</b></div><p class="muted">Die Eintrittsstufe mal Auswirkung bestimmt die Bewertung. Wähle eine Zelle, um die Risiken darunter einzugrenzen.</p></div>`
    ) +
    '</div>' +
    card(
      'Risikoregister · ' + rows.length,
      rows.length
        ? table(
            ['Risiko und Gegenmaßnahme', 'Projekt', 'Zuständig', 'Bewertung', 'Prüfung', 'Status', ''],
            rows.map((r) => [
              act(
                'edit',
                'risks:' + r.id,
                '<span class="line"><strong>' +
                  esc(r.title) +
                  '</strong><small>' +
                  esc(r.response || 'Keine Maßnahme') +
                  '</small></span>',
                'entity'
              ),
              esc(projectName(s, r.project)),
              person(s, r.owner),
              riskChip(riskRating(r)),
              dateCell(r.end, r.end < today() && r.status !== 'closed'),
              chip(riskStatus[r.status], r.status === 'closed' ? 'green' : 'slate'),
              actions(c, 'risks', r),
            ]),
            'Risikoregister'
          )
        : empty(
            'Keine passenden Risiken',
            'Wähle eine andere Zelle oder ändere die Filter.',
            f.cell ? btn('cell', 'Filter entfernen', 'X') : ''
          ),
      allowed(c.rights, 'export') ? btn('export', 'CSV', 'Download', 'risks', 'small') : '',
      'flush'
    )
  )
}
export function decisions(c) {
  const { s, f } = c,
    rows = showRows(c, 'decisions')
      .filter(
        (r) => (!f.state || f.state === r.status) && contains([r.title, r.body, r.resolution].join(' '), f.q)
      )
      .sort((a, b) => compare(a.end, b.end))
  return (
    subhead(
      c,
      'Entscheidungen',
      startBtn(c, 'decisions', c.focus),
      'Vorlagen, Fälligkeiten und begründete Beschlüsse.'
    ) +
    toolbar(
      projectPick(c),
      queryInput(f.q, 'Entscheidung suchen'),
      select('state', 'Stand', { '': 'Alle Status', ...decisionStatus }, f.state)
    ) +
    card(
      'Beschlussliste',
      rows.length
        ? table(
            ['Vorlage', 'Projekt', 'Zuständig', 'Bis', 'Beschluss', ''],
            rows.map((r) => [
              act(
                'edit',
                'decisions:' + r.id,
                '<span class="line"><strong>' +
                  esc(r.title) +
                  '</strong><small>' +
                  esc(r.resolution || r.body) +
                  '</small></span>',
                'entity'
              ),
              esc(projectName(s, r.project)),
              person(s, r.owner),
              dateCell(r.end, r.status === 'open' && r.end < today()),
              chip(decisionStatus[r.status], { open: 'orange', yes: 'green', no: 'red' }[r.status]),
              actions(c, 'decisions', r),
            ]),
            'Entscheidungen'
          )
        : empty(
            'Keine offenen Vorlagen',
            'Neue Entscheidungen lassen sich mit einem Projekt verknüpfen.',
            startBtn(c, 'decisions', c.focus)
          ),
      '',
      'flush'
    )
  )
}
export function documents(c) {
  const { s, f } = c
  const files = showRows(c, 'files').filter((r) =>
    contains(r.title + ' ' + r.description + ' ' + r.versions.map((v) => v.name).join(' '), f.q)
  )
  const notes = showRows(c, 'notes').filter((r) => contains(r.title + ' ' + r.body, f.q))
  return (
    subhead(c, 'Dokumente', startBtn(c, 'notes', c.focus) + startBtn(c, 'files', c.focus)) +
    toolbar(
      projectPick(c),
      queryInput(f.q, 'Dokumente und Notizen suchen'),
      btn('page', 'Microsoft 365', 'Plug', 'more', 'plain')
    ) +
    card('Dateien und Links', fileList(c, files), chip(files.length + ' Einträge'), 'flush drop-zone') +
    card(
      'Projektnotizen',
      notes.length
        ? '<div class="list">' +
            notes
              .map(
                (r) =>
                  `<div class="list-item">${circle('StickyNote', 'orange')}${act('edit', 'notes:' + r.id, '<span class="line"><strong>' + esc(r.title) + '</strong><small>' + esc(projectName(s, r.project)) + ' · ' + esc(r.body.slice(0, 200)) + '</small></span>', 'entity')}${actions(c, 'notes', r)}</div>`
              )
              .join('') +
            '</div>'
        : empty('Keine Notizen', 'Halte Ergebnisse für dein Projekt fest.')
    )
  )
}
export function fileList(c, files) {
  return files.length
    ? table(
        ['Dokument', 'Projekt', 'Version', 'Zuletzt', ''],
        files.map((r) => {
          const v = r.versions.at(-1)
          return [
            act(
              'edit',
              'files:' + r.id,
              circle(v ? 'FileText' : 'Link', 'blue') +
                '<span class="line"><strong>' +
                esc(r.title) +
                '</strong><small>' +
                esc((v?.name || r.url).slice(0, 80)) +
                '</small></span>',
              'entity'
            ),
            esc(projectName(c.s, r.project)),
            v ? 'v' + r.versions.length + ' · ' + formatSize(v.size) : 'Link',
            v ? fmtTime(v.at) : '–',
            actions(
              c,
              'files',
              r,
              (r.url ? link(r.url, I('ExternalLink'), 'icon-btn', 'Link öffnen, ' + r.title) : '') +
                (v
                  ? iconBtn(
                      'download',
                      'Herunterladen, ' + r.title,
                      'Download',
                      r.id + ':' + (r.versions.length - 1)
                    )
                  : '')
            ),
          ]
        }),
        'Projektdokumente'
      )
    : empty(
        'Keine Dokumente in dieser Auswahl',
        'Datei hierher ziehen oder einen Link zu einem Dokument hinterlegen.',
        '',
        'FolderOpen'
      )
}
export function commentList(c, list) {
  const rows = [...list].sort((a, b) => b.at - a.at)
  return rows.length
    ? '<div class="comments">' +
        rows
          .map((r) => {
            const task = find(c.s, 'tasks', r.task)
            return `<article class="comment">${person(c.s, r.author, false)}<div><div class="between"><strong>${esc(personName(c.s, r.author))}</strong><small>${fmtTime(r.at)}</small></div><p class="pre">${esc(r.body)}</p>${r.mentions.length ? '<div class="chips">' + r.mentions.map((m) => chip('@' + personName(c.s, m), 'violet')).join('') + '</div>' : ''}<div class="between">${task ? taskLink(task, projectName(c.s, r.project)) : projLink(find(c.s, 'projects', r.project))}${actions(c, 'comments', r)}</div></div></article>`
          })
          .join('') +
        '</div>'
    : empty(
        'Noch keine Kommentare',
        'Starte die Diskussion in einem Projekt oder einer Aufgabe.',
        '',
        'MessageCircle'
      )
}
export function messages(c) {
  const { s, f } = c
  const list = showRows(c, 'comments').filter(
    (r) => (!f.mentioned || r.mentions.includes(f.mentioned)) && contains(r.body, f.q)
  )
  const ids = new Set(c.visible.map((x) => x.id))
  const logs = s.history.filter(
    (r) => ((!c.focus && !c.portfolio) || ids.has(r.project)) && contains([r.label, r.who].join(' '), f.q)
  )
  return (
    subhead(
      c,
      'Aktivität',
      allowed(c.rights, 'comments')
        ? btn('new', 'Neuer Kommentar', 'Plus', 'comments:' + c.focus, 'primary')
        : ''
    ) +
    toolbar(
      projectPick(c),
      queryInput(f.q, 'Beiträge durchsuchen'),
      toggle(
        'feed',
        [
          ['discussion', 'Kommentare', 'MessageCircle'],
          ['changes', 'Änderungen', 'History'],
        ],
        f.feed,
        'Aktivitätsansicht'
      ),
      f.feed === 'discussion'
        ? select('mentioned', 'Erwähnungen', personOpts(s, 'Alle Erwähnungen'), f.mentioned)
        : ''
    ) +
    card(
      f.feed === 'discussion' ? 'Diskussion' : 'Änderungsverlauf',
      f.feed === 'discussion' ? commentList(c, list) : historyList(logs, 500)
    )
  )
}
export function mindMap(c) {
  const { s, f } = c,
    p = find(s, 'projects', c.focus),
    rows = showRows(c, 'nodes')
  const byParent = new Map()
  for (const n of rows) {
    if (!byParent.has(n.parent)) byParent.set(n.parent, [])
    byParent.get(n.parent).push(n)
  }
  const branch = (id, depth = 0) => {
    const nodes = byParent.get(id) || []
    if (!nodes.length) return ''
    if (depth > 32) return '<ul><li>Weitere Ebenen in der Liste bearbeiten.</li></ul>'
    return (
      '<ul>' +
      nodes
        .map(
          (n) =>
            `<li><div class="mind-node ${n.color}">${act('edit', 'nodes:' + n.id, esc(n.title), 'node-title', 'Idee öffnen, ' + n.title)}<div>${n.task ? iconBtn('task', 'Verknüpfte Aufgabe, ' + n.title, 'SquareCheckBig', n.task) : allowed(c.rights, 'plan') && allowed(c.rights, 'ideas') ? iconBtn('convert', 'Aufgabe aus Idee, ' + n.title, 'ListPlus', n.id) : ''}${allowed(c.rights, 'nodes') ? iconBtn('child', 'Unteridee, ' + n.title, 'Plus', n.id) : ''}</div></div>${branch(n.id, depth + 1)}</li>`
        )
        .join('') +
      '</ul>'
    )
  }
  const heading = subhead(
    c,
    'Mindmap',
    p ? startBtn(c, 'nodes', p.id) : '',
    'Ideen ordnen und ausgewählte Zweige in die Planung übernehmen.'
  )
  const tree = p
    ? `<div class="scroll mind-scroll" tabindex="0" role="region" aria-label="Mindmap zum Projekt"><div class="tree" style="--scale:${Number(f.zoom) / 100}"><div class="root-node">${esc(p.title)}${allowed(c.rights, 'ideas') ? iconBtn('child', 'Idee erstellen', 'Plus') : ''}</div>${branch('')}</div></div>`
    : ''
  const list = table(
    ['Idee', 'Übergeordnet', 'Aufgabe', ''],
    rows.map((r) => [
      esc(r.title),
      esc(find(s, 'nodes', r.parent)?.title || p?.title),
      r.task
        ? taskLink(find(s, 'tasks', r.task))
        : allowed(c.rights, 'tasks') && allowed(c.rights, 'ideas')
          ? btn('convert', 'Umwandeln', 'ListPlus', r.id, 'small')
          : '–',
      actions(c, 'nodes', r),
    ]),
    'Ideen'
  )
  return (
    heading +
    toolbar(
      projectPick(c, true),
      toggle(
        'mind',
        [
          ['tree', 'Karte', 'Workflow'],
          ['list', 'Liste', 'List'],
        ],
        f.mind,
        'Ansicht'
      ),
      f.mind === 'tree'
        ? select(
            'zoom',
            'Vergrößerung',
            { 75: '75 %', 100: '100 %', 125: '125 %', 150: '150 %' },
            f.zoom,
            'ZoomIn'
          )
        : ''
    ) +
    card(
      '',
      p
        ? (f.mind === 'tree' ? tree : list) +
            (rows.length
              ? '<p class="footnote">Ein Plus ergänzt einen Zweig. Das Listensymbol erstellt eine verknüpfte Aufgabe. Die Idee bleibt erhalten.</p>'
              : '')
        : empty('Für eine Mindmap brauchst du ein Projekt', '', startBtn(c, 'projects')),
      '',
      'flush'
    )
  )
}
export const reportTypes = {
  status: 'Statusbericht',
  budget: 'Budgetbericht',
  schedule: 'Terminbericht',
  workload: 'Auslastung',
  time: 'Leistungsnachweis',
  risk: 'Risikobericht',
  decisions: 'Entscheidungsprotokoll',
  sales: 'Vertriebsbericht',
}
export function report(c, type = c.f.report) {
  const { s } = c,
    stats = summary(s, c.visible)
  const heading = `<div class="report-head"><div class="line"><small>${esc(s.name)} · ${fmtDay(today())}</small><h2>${reportTypes[type]}</h2></div><b>${esc(c.focus ? projectName(s, c.focus) : find(s, 'portfolios', c.portfolio)?.name || 'Alle Portfolios')}</b></div>`
  const alertList = alerts(s, c.visible)
  const body = {
    status: () =>
      keyval([
        ['Projekte', c.visible.length],
        ['Kosten', money(stats.actual)],
        ['Offene Aufgaben', stats.open.length],
        ['Hohe Risiken', stats.high.length],
      ]) +
      table(
        ['Projekt', 'Leitung', 'Fortschritt', 'Status', 'Begründung', 'Termin'],
        stats.list.map((q) => [
          esc(q.project.title),
          esc(personName(s, q.project.manager)),
          q.progress + ' %',
          health(q.health),
          esc(q.warnings.join(' · ') || 'Im Plan'),
          fmtDay(q.project.end),
        ]),
        'Projektstatus'
      ) +
      '<h3>Handlungsbedarf</h3>' +
      (alertList.length
        ? table(
            ['Eintrag', 'Hinweis'],
            alertList.map((x) => [esc(x.row.title), esc(x.detail)]),
            'Handlungsbedarf'
          )
        : 'Keine aktuellen Hinweise.'),
    sales: () => salesReport(c, stats),
    budget: () => sums(stats) + fundingTable(stats.list),
    schedule: () =>
      table(
        ['Projekt', 'Eintrag', 'Verantwortlich', 'Start', 'Ziel', 'Status'],
        stats.tasks
          .sort((a, b) => compare(a.end, b.end))
          .map((t) => [
            esc(projectName(s, t.project)),
            esc(t.title),
            esc(personName(s, t.person)),
            fmtDay(t.start),
            fmtDay(t.end),
            taskChip(t.status),
          ]),
        'Termine'
      ),
    risk: () =>
      table(
        ['Projekt', 'Risiko', 'Bewertung', 'Maßnahme', 'Zuständig', 'Prüfung', 'Status'],
        stats.risks.map((r) => [
          esc(projectName(s, r.project)),
          esc(r.title),
          riskRating(r) + '/25',
          esc(r.response),
          esc(personName(s, r.owner)),
          fmtDay(r.end),
          riskStatus[r.status],
        ]),
        'Offene Risiken'
      ),
    decisions: () =>
      table(
        ['Projekt', 'Vorlage', 'Stand', 'Beschluss', 'Zuständig', 'Termin'],
        showRows(c, 'decisions').map((r) => [
          esc(projectName(s, r.project)),
          esc(r.title),
          decisionStatus[r.status],
          esc(r.resolution),
          esc(personName(s, r.owner)),
          fmtDay(r.end),
        ]),
        'Beschlüsse'
      ),
    workload: () =>
      '<p>' +
      fmtDay(c.f.from) +
      ' – ' +
      fmtDay(addDays(c.f.from, 6)) +
      '</p>' +
      table(
        ['Person', 'Team', 'Kapazität', 'Geplant', 'Verbleibend', 'Tage überlastet'],
        capacity(s, c.f.from, 7, c.visible).map((r) => [
          esc(r.person.name),
          esc(r.person.team),
          fmtHours(r.cap),
          fmtHours(r.planned),
          fmtHours(r.free),
          r.over.length,
        ]),
        'Kapazität'
      ),
    time: () => {
      const rows = stats.logs
        .filter(
          (r) => (!c.f.owner || r.person === c.f.owner) && (!c.f.bill || String(r.billable) === c.f.bill)
        )
        .sort((a, b) => compare(a.day, b.day))
      return (
        keyval([
          ['Arbeitszeit', fmtHours(sum(rows, (r) => r.minutes))],
          [
            'Leistungswert',
            money(
              sum(rows, (r) => (r.billable ? lineCost(r.minutes, r.billRate) : 0)),
              true
            ),
          ],
        ]) +
        table(
          ['Datum', 'Projekt', 'Person', 'Tätigkeit', 'Arbeitszeit', 'Abrechenbar'],
          rows.map((r) => [
            fmtDay(r.day),
            esc(projectName(s, r.project)),
            esc(personName(s, r.person)),
            esc(r.note || find(s, 'tasks', r.task)?.title || '–'),
            fmtHours(r.minutes),
            r.billable ? money(lineCost(r.minutes, r.billRate), true) : '–',
          ]),
          'Leistungsnachweis'
        )
      )
    },
  }
  return heading + body[type]()
}
export function reports(c) {
  const f = c.f
  return (
    subhead(
      c,
      'Berichte',
      allowed(c.rights, 'export')
        ? btn('export', 'Excel', 'Sheet', 'xlsx') +
            btn('export', 'HTML', 'Download', 'html') +
            btn('print', 'Drucken / PDF', 'Printer', '', 'primary')
        : ''
    ) +
    toolbar(
      projectPick(c),
      select('report', 'Bericht', reportTypes, f.report, 'FileChartColumn'),
      f.report === 'time'
        ? select('owner', 'Personen', personOpts(c.s), f.owner) +
            select(
              'bill',
              'Abrechenbarkeit',
              { '': 'Alle Zeiten', true: 'Abrechenbar', false: 'Intern' },
              f.bill
            )
        : '',
      f.report === 'workload'
        ? btn('date', 'Vorwoche', 'ChevronLeft', 'from:-1') +
            btn('date', 'Folgewoche', 'ChevronRight', 'from:1')
        : ''
    ) +
    card('', report(c), '', 'report') +
    note(
      'Druck und HTML verwenden den angezeigten Bericht. Excel enthält die zugehörigen Tabellen mit Zahlenwerten für die Weiterverarbeitung.'
    )
  )
}
