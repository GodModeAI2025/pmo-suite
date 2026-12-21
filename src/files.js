import { zipSync, strToU8 } from 'fflate'
import { orderBySponsor } from './sales.js'
import {
  dealStages,
  dealOpen,
  weightedValue,
  assert,
  find,
  allowed,
  accountTypes,
  kinds,
  phases,
  methods,
  riskStatus,
  statuses,
  priorities,
  taskTypes,
  traffic,
  decisionStatus,
  contains,
  compare,
  fmtDay,
  today,
} from './core.js'
import { scenarioCSV } from './scenario.js'
import { summary, costLine, salesLine, riskRating, capacity } from './metrics.js'
import { taskRows, showRows } from './work.js'
import { moneyRows, riskRows, report, reportTypes } from './control.js'
import { personName, projectName, esc, $ } from './ui.js'

export const safeName = (name) =>
  name
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|\u202a-\u202e\u2066-\u2069]/g, '-')
    .replace(/^\.+/, '')
    .slice(0, 200) || 'Datei'
export function download(name, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type })
  const a = document.createElement('a'),
    url = URL.createObjectURL(blob)
  a.download = safeName(name)
  a.href = url
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 20000)
}
export function fileDialog(accept, handle) {
  const picker = $('#picker')
  picker.value = ''
  picker.accept = accept
  picker.onchange = () => {
    const file = picker.files[0]
    if (file) handle(file)
  }
  picker.click()
}
export function downloadAttachment(c, spec) {
  const [id, n] = spec.split(':')
  const current = find(c.s, 'files', id)
  if (c.edit?.table === 'files' && c.edit.row.id === id)
    assert(current?.v === c.edit.row.v, 'Die Versionen wurden geändert. Bitte öffne das Dokument erneut.')
  const v = current?.versions[Number(n)]
  assert(v, 'Version nicht gefunden.')
  const content = Uint8Array.from(atob(v.data), (c) => c.charCodeAt(0))
  assert(content.length === v.size, 'Dateigröße stimmt nicht.')
  download(v.name, content)
}
const normalizeMoney = (v) => v / 100
export const csvCell = (v) => {
  let value = String(v ?? '')
  if (typeof v === 'number') value = value.replace('.', ',')
  else if (/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(value) || /^[\r\n\t]/.test(value)) value = "'" + value
  return '"' + value.replace(/"/g, '""') + '"'
}
export const csv = (rows) => '\uFEFF' + rows.map((a) => a.map(csvCell).join(';')).join('\r\n') + '\r\n'
const xml = (s) =>
  esc(
    String(s ?? '')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
      .replace(/_x([\da-fA-F]{4})_/g, '_x005F_x$1_')
  )
    .replaceAll('&#39;', '&apos;')
    .replaceAll('\r', '&#13;')
function col(n) {
  let name = ''
  for (; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  return name
}
const prefix = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const root = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const xmlNS = 'http://schemas.openxmlformats.org/package/2006/relationships'
const relationships = (entries) =>
  '<Relationships xmlns="' +
  xmlNS +
  '">' +
  entries
    .map(
      ([kind, path], i) =>
        '<Relationship Id="rId' + (i + 1) + '" Type="' + rel + '/' + kind + '" Target="' + path + '"/>'
    )
    .join('') +
  '</Relationships>'
export function xlsx(sheets) {
  const book = {}
  const add = (name, body) => {
    book[name] = strToU8(prefix + body)
  }
  add('_rels/.rels', relationships([['officeDocument', 'xl/workbook.xml']]))
  const names = Object.keys(sheets)
  assert(names.length, 'Keine Tabellen verfügbar.')
  add(
    '[Content_Types].xml',
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')}</Types>`
  )
  add(
    'xl/workbook.xml',
    `<workbook xmlns="${root}" xmlns:r="${rel}"><sheets>${names.map((name, i) => '<sheet name="' + xml(name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('')}</sheets></workbook>`
  )
  add(
    'xl/_rels/workbook.xml.rels',
    relationships([
      ...names.map((_, i) => ['worksheet', 'worksheets/sheet' + (i + 1) + '.xml']),
      ['styles', 'styles.xml'],
    ])
  )
  add(
    'xl/styles.xml',
    `<styleSheet xmlns="${root}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF5343BE"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  )
  for (const [i, name] of names.entries()) {
    const rows = sheets[name],
      cols = rows[0].length
    const widths = rows[0].map((v, j) =>
      Math.min(60, 4 + Math.max(14, ...rows.slice(0, 200).map((r) => String(r[j] ?? '').length)))
    )
    const cells = rows
      .map(
        (row, y) =>
          '<row r="' +
          (y + 1) +
          '">' +
          row
            .map((v, x) => {
              const at = col(x + 1) + (y + 1)
              if (typeof v === 'number' && Number.isFinite(v)) return '<c r="' + at + '"><v>' + v + '</v></c>'
              assert(
                String(v ?? '').length <= 32767,
                'Eine Excel-Zelle ist zu lang. Bitte den Bericht als HTML speichern.'
              )
              return (
                '<c r="' +
                at +
                '" t="inlineStr" s="' +
                (y === 0 ? 1 : 0) +
                '"><is><t xml:space="preserve">' +
                xml(v) +
                '</t></is></c>'
              )
            })
            .join('') +
          '</row>'
      )
      .join('')
    const ref = 'A1:' + col(cols) + rows.length
    add(
      'xl/worksheets/sheet' + (i + 1) + '.xml',
      `<worksheet xmlns="${root}"><dimension ref="${ref}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, j) => '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + w + '" customWidth="1"/>').join('')}</cols><sheetData>${cells}</sheetData><autoFilter ref="${ref}"/></worksheet>`
    )
  }
  return zipSync(book, { level: 5 })
}
export function dataRows(c, type, all = false) {
  if (type === 'scenario') return scenarioCSV(c)
  const { s, f } = c,
    person = (id) => personName(s, id),
    project = (id) => projectName(s, id)
  const task = (id) => find(s, 'tasks', id)?.title || ''
  const projNo = (id) => find(s, 'projects', id)?.number || ''
  const fx =
    type === 'projects' || type === 'tasks'
      ? [
          ...new Set(
            (type === 'projects' ? c.visible : showRows(c, 'tasks')).flatMap((x) =>
              x.fields.map((z) => z.key)
            )
          ),
        ]
      : []
  const custom = (r) => fx.map((k) => r.fields.find((y) => y.key === k)?.value || '')
  switch (type) {
    case 'projects':
      return [
        [
          'Nummer',
          'Projekt',
          'Portfolio',
          'Leitung',
          'Start',
          'Ende',
          'Methode',
          'Phase',
          'Ampel',
          'Fortschritt in %',
          'Budget EUR',
          'Plankosten EUR',
          'Ist-Kosten EUR',
          'Budgetrest EUR',
          'Prognose EUR',
          'Einnahmen EUR',
          'Marge EUR',
          'Hinweise',
          ...fx,
        ],
        ...summary(s, c.visible).list.map((r) => {
          const p = r.project
          return [
            p.number,
            p.title,
            find(s, 'portfolios', p.portfolio)?.name || '',
            person(p.manager),
            p.start,
            p.end,
            methods[p.method],
            phases[p.phase],
            traffic[r.health],
            r.progress,
            ...[p.budget, r.plan, r.actual, r.remaining, r.forecast, r.revenue, r.margin].map(normalizeMoney),
            r.warnings.join(' · '),
            ...custom(p),
          ]
        }),
      ]
    case 'tasks':
      return [
        [
          'Nummer',
          'Projekt',
          'Aufgabe',
          'Person',
          'Start',
          'Ende',
          'Aufwand in Minuten',
          'Status',
          'Fortschritt in %',
          'Art',
          'Priorität',
          'Gruppe',
          'Vorgänger',
          ...fx,
        ],
        ...(all ? showRows(c, 'tasks') : taskRows(c)).map((r) => [
          projNo(r.project),
          project(r.project),
          r.title,
          person(r.person),
          r.start,
          r.end,
          r.estimate,
          statuses[r.status],
          r.progress,
          taskTypes[r.kind],
          priorities[r.priority],
          r.group,
          r.depends.map(task).join(' · '),
          ...custom(r),
        ]),
      ]
    case 'amounts':
      return [
        ['Datum', 'Nummer', 'Projekt', 'Kategorie', 'Typ', 'Art', 'Betrag EUR', 'Hinweis'],
        ...(all ? showRows(c, 'amounts') : moneyRows(c)).map((r) => [
          r.day,
          projNo(r.project),
          project(r.project),
          r.category,
          accountTypes[r.stage],
          kinds[r.kind],
          r.amount / 100,
          r.note,
        ]),
      ]
    case 'risks':
      return [
        [
          'Nummer',
          'Projekt',
          'Risiko',
          'Zuständig',
          'Wahrscheinlichkeit',
          'Auswirkung',
          'Bewertung',
          'Schaden EUR',
          'Prüfung',
          'Maßnahme',
          'Status',
        ],
        ...(all ? showRows(c, 'risks') : riskRows(c)).map((r) => [
          projNo(r.project),
          project(r.project),
          r.title,
          person(r.owner),
          r.probability,
          r.impact,
          riskRating(r),
          r.cost / 100,
          r.end,
          r.response,
          riskStatus[r.status],
        ]),
      ]
    case 'logs':
      return [
        [
          'Tag',
          'Nummer',
          'Projekt',
          'Aufgabe',
          'Person',
          'Minuten',
          'Kosten EUR',
          'Abrechenbar',
          'Leistungswert EUR',
          'Notiz',
        ],
        ...showRows(c, 'logs')
          .filter(
            (r) =>
              all ||
              ((!f.owner || f.owner === r.person) &&
                (!f.bill || String(r.billable) === f.bill) &&
                contains([r.note, person(r.person), project(r.project)].join(' '), f.q))
          )
          .sort((a, b) => compare(b.day, a.day))
          .map((r) => [
            r.day,
            projNo(r.project),
            project(r.project),
            task(r.task),
            person(r.person),
            r.minutes,
            costLine(r) / 100,
            r.billable ? 'Ja' : 'Nein',
            salesLine(r) / 100,
            r.note,
          ]),
      ]
    case 'decisions':
      return [
        ['Nummer', 'Projekt', 'Entscheidung', 'Zuständig', 'Termin', 'Status', 'Begründung'],
        ...showRows(c, 'decisions').map((r) => [
          projNo(r.project),
          project(r.project),
          r.title,
          person(r.owner),
          r.end,
          decisionStatus[r.status],
          r.resolution,
        ]),
      ]
    case 'sales':
      return [
        [
          'Nummer',
          'Projekt',
          'Auftraggeber',
          'Leitung',
          'Ansprechperson',
          'Vertriebsphase',
          'Auftragswert EUR',
          'Abschlusschance in %',
          'Offen gewichtet EUR',
          'Gewonnen EUR',
          'Gebucht EUR',
          'Wiedervorlage',
          'Nächster Schritt',
        ],
        ...orderBySponsor(summary(s, c.visible).list).map(({ project: p, revenue }) => {
          const x = p.deal
          return [
            p.number,
            p.title,
            p.sponsor,
            person(p.manager),
            x.contact,
            dealStages[x.stage],
            x.amount / 100,
            x.chance,
            dealOpen(x) ? weightedValue(x) / 100 : '',
            x.stage === 'won' ? x.amount / 100 : 0,
            revenue / 100,
            x.next,
            x.action,
          ]
        }),
      ]
    case 'workload':
      return [
        [
          'Person',
          'Team',
          'Ab',
          'Kapazität in Minuten',
          'Geplant in Minuten',
          'Frei in Minuten',
          'Gebucht in Minuten',
          'Überlastete Tage',
        ],
        ...capacity(s, f.from, 7, c.visible).map((r) => [
          r.person.name,
          r.person.team,
          f.from,
          r.cap,
          r.planned,
          r.free,
          r.booked,
          r.over.length,
        ]),
      ]
    default:
      throw new Error('Das Ausgabeformat ist unbekannt.')
  }
}
export function workbook(c) {
  const current = c.f.report
  const sheets = {}
  const add = (name, type, all = true) => {
    sheets[name] = dataRows(c, type, all)
  }
  if (current === 'time') add('Leistungsnachweis', 'logs', false)
  if (current === 'status' || current === 'budget' || !current || current === 'all')
    add('Projekte', 'projects')
  if (current === 'budget' || current === 'all') {
    add('Finanzposten', 'amounts')
    add('Aufwand', 'logs')
  }
  if (current === 'schedule' || current === 'status' || current === 'all') add('Aufgaben', 'tasks')
  if (current === 'risk' || current === 'all') {
    add('Risiken', 'risks')
    if (current === 'risk')
      sheets.Risiken = sheets.Risiken.filter((r, i) => !i || r[10] !== riskStatus.closed)
  }
  if (current === 'decisions' || current === 'all') add('Beschlüsse', 'decisions')
  if (current === 'workload' || current === 'all') add('Auslastung', 'workload')
  if (current === 'sales' || current === 'all') add('Vertrieb', 'sales')
  return xlsx(sheets)
}
export function backup(c) {
  assert(allowed(c.rights, 'export'), 'Keine Berechtigung für den Export.')
  download(
    'PMO-' + c.s.name + '-' + today() + '-v' + c.s.rev + '.json',
    JSON.stringify(c.s),
    'application/json'
  )
}

export function staticReport(c) {
  const doc = document.createElement('section')
  doc.innerHTML = report(c)
  for (const svg of doc.querySelectorAll('svg')) svg.remove()
  for (const b of doc.querySelectorAll('button')) {
    const span = document.createElement('span')
    span.className = 'fixed'
    span.append(...b.childNodes)
    b.replaceWith(span)
  }
  for (const x of doc.querySelectorAll('[tabindex]')) x.removeAttribute('tabindex')
  return doc.innerHTML
}
export function htmlReport(c) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'"><title>${esc(reportTypes[c.f.report])} · ${esc(c.s.name)}</title>
 <style>*{box-sizing:border-box}body{font:15px/1.5 system-ui,sans-serif;color:#1b2234;margin:4%;overflow-wrap:anywhere}h2{font-size:32px;margin:.2em 0}h3{margin-top:30px}.report-head,.props{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid #e8e8ed;padding:1em 0}dt,small{display:block;color:#575c71}dd{font-size:1.2em;margin:0;font-weight:650}table{width:100%;margin:1em 0;border-spacing:0;border-collapse:collapse;font-size:.92em}th,td{text-align:left;padding:.6em;border-bottom:1px solid #e8e8ed;vertical-align:top}th{font-size:.92em;background:#f4f4fa}tr{break-inside:avoid}.red,.danger-text{color:#ab1a32}.green{color:#00734e}.orange{color:#945000}.amount{white-space:nowrap}section>div{overflow:auto}footer{margin-top:32px;color:#575c71;font-size:12px}@media print{@page{size:landscape}body{font-size:10pt;margin:0}section>div{overflow:visible}}</style></head>
 <body><section>${staticReport(c)}</section><footer>PMO Suite · Stand ${fmtDay(today())} · Version ${c.s.rev}</footer></body></html>`
}
export const excelType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export function exportData(c, format) {
  assert(allowed(c.rights, 'export'), 'Keine Berechtigung für den Export.')
  const file = 'PMO-' + (reportTypes[c.f.report] || 'Portfolio') + '-' + today()
  if (format === 'print') {
    $('#paper').innerHTML = staticReport(c)
    window.print()
  } else if (format === 'html') download(file + '.html', htmlReport(c), 'text/html;charset=utf-8')
  else if (format === 'xlsx') download(file + '.xlsx', workbook(c), excelType)
  else if (format === 'all')
    download(
      'PMO-Portfolio-' + today() + '.xlsx',
      workbook({ ...c, f: { ...c.f, report: 'all' } }),
      excelType
    )
  else {
    const labels = {
      scenario: 'Budgetvergleich',
      projects: 'Projekte',
      tasks: 'Aufgaben',
      logs: 'Zeitbuchungen',
      amounts: 'Finanzposten',
      risks: 'Risiken',
      decisions: 'Entscheidungen',
    }
    download(
      'PMO-' + labels[format] + '-' + today() + '.csv',
      csv(dataRows(c, format)),
      'text/csv;charset=utf-8'
    )
  }
}
