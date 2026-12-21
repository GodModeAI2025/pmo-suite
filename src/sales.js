import { dealStages, dealOpen, weightedValue, today, money, fmtDay, allowed, sum, compare } from './core.js'
import {
  card,
  keyval,
  table,
  metrics,
  person,
  esc,
  projLink,
  chip,
  empty,
  iconBtn,
  personName,
  dateCell,
} from './ui.js'

const stageColor = { lead: 'slate', offer: 'blue', talks: 'violet', won: 'green', lost: 'red' }
const stage = (x) => chip(dealStages[x.stage], stageColor[x.stage])
export function orderBySponsor(rows) {
  return rows
    .filter((x) => x.project.deal)
    .sort(
      ({ project: a }, { project: b }) =>
        compare(a.sponsor, b.sponsor) ||
        compare(a.deal.next || '9999', b.deal.next || '9999') ||
        compare(a.number, b.number)
    )
}
export function totals(rows) {
  const open = rows.filter((x) => dealOpen(x.project.deal)),
    won = rows.filter((x) => x.project.deal.stage === 'won')
  const volume = (list) => sum(list, (x) => x.project.deal.amount)
  return {
    open: open.length,
    won: won.length,
    outstanding: volume(open),
    weighted: sum(open, (x) => weightedValue(x.project.deal)),
    signed: volume(won),
    actual: sum(rows, (x) => x.revenue),
  }
}
export function salesSummary(rows) {
  const q = totals(rows)
  return rows.length
    ? metrics([
        ['Offen', money(q.outstanding), q.open + (q.open === 1 ? ' Chance' : ' Chancen'), 'Target', 'violet'],
        ['Gewichtet', money(q.weighted), 'Offene Werte × Chance', 'ChartNoAxesCombined', 'blue'],
        [
          'Gewonnen',
          money(q.signed),
          q.won + (q.won === 1 ? ' Auftrag' : ' Aufträge'),
          'CircleCheckBig',
          'teal',
        ],
        ['Einnahmen', money(q.actual), 'Im Projekt gebucht', 'Wallet', 'orange'],
      ])
    : ''
}
export function dealInfo(project) {
  const x = project.deal
  return x
    ? [
        ['Vertriebsphase', stage(x)],
        ['Auftragswert', money(x.amount)],
        ...(dealOpen(x)
          ? [
              ['Abschlusschance', x.chance + ' %'],
              ['Gewichtet', money(weightedValue(x))],
            ]
          : []),
        ['Kontakt', esc(x.contact || '–')],
        ['Wiedervorlage', x.next ? dateCell(x.next, x.next < today()) : '–'],
        ['Nächster Schritt', esc(x.action || '–')],
      ]
    : []
}
export function salesTable(c, rows) {
  if (!rows.length)
    return card(
      '',
      empty(
        'Keine Vertriebsprojekte in dieser Auswahl',
        'Öffne ein Projekt und ergänze den Auftraggeber sowie unter „Vertrieb und Wiedervorlage“ die Vertriebsphase.'
      )
    )
  const canEdit = allowed(c.rights, 'projects')
  const late = rows.filter((x) => x.project.deal.next && x.project.deal.next < today()).length
  return (
    salesSummary(rows) +
    card(
      'Auftraggeber und Chancen',
      table(
        ['Auftraggeber', 'Projekt', 'Leitung', 'Phase', 'Wert', 'Chance', 'Gewichtet', 'Wiedervorlage', ''],
        orderBySponsor(rows).map(({ project: p }) => {
          const d = p.deal
          return [
            '<span class="line"><strong>' +
              esc(p.sponsor) +
              '</strong><small>' +
              esc(d.contact) +
              '</small></span>',
            projLink(p),
            person(c.s, p.manager),
            stage(d),
            money(d.amount),
            d.chance + ' %',
            dealOpen(d) ? money(weightedValue(d)) : '–',
            '<span class="line">' +
              (d.next ? dateCell(d.next, d.next < today()) : '–') +
              '<small>' +
              esc(d.action) +
              '</small></span>',
            iconBtn(
              'edit',
              'Vertrieb ' + (canEdit ? 'bearbeiten' : 'ansehen') + ', ' + p.title,
              canEdit ? 'Pencil' : 'Eye',
              'projects:' + p.id
            ),
          ]
        }),
        'Vertriebsprojekte'
      ) +
        '<p class="footnote">Die Gewichtung gilt für offene Chancen. Aufträge verändern keine Buchungen. Die Suche umfasst Auftraggeber, Kontakt und nächste Schritte.</p>',
      late ? chip(late + ' überfällig', 'red') : '',
      'flush'
    )
  )
}
export function salesReport(c, stats) {
  const rows = orderBySponsor(stats.list),
    q = totals(rows)
  return (
    keyval([
      ['Offene Chancen', money(q.outstanding)],
      ['Gewichtet', money(q.weighted)],
      ['Gewonnen', money(q.signed)],
      ['Gebucht', money(q.actual)],
    ]) +
    table(
      ['Auftraggeber', 'Projekt', 'Phase', 'Wert', 'Chance', 'Gewichtet', 'Wiedervorlage'],
      rows.map(({ project: p }) => {
        const d = p.deal
        return [
          esc(p.sponsor),
          esc(p.number + ' · ' + p.title) + '<br><small>' + esc(personName(c.s, p.manager)) + '</small>',
          stage(d),
          money(d.amount),
          d.chance + ' %',
          dealOpen(d) ? money(weightedValue(d)) : '–',
          (d.next ? fmtDay(d.next) : '–') + '<br>' + esc(d.action),
        ]
      }),
      'Vertrieb'
    ) +
    '<p>Gewichteter Wert je offener Chance = Auftragswert × Abschlusschance. Gebuchte Einnahmen stammen aus den Finanzdaten dieser Projekte.</p>'
  )
}
