import { money, score, sum, compare, allowed, find, fmtDay } from './core.js'
import { budgetScenario } from './metrics.js'
import { esc, act, btn, chip, empty, card, blockTitle, toolbar, note, keyval, progress } from './ui.js'

export const candidates = (c) =>
  c.s.requests
    .filter((r) => r.status === 'review' && (!c.portfolio || r.portfolio === c.portfolio))
    .sort((a, b) => score(b) - score(a) || compare(a.start, b.start))
export const selected = (c) => {
  const ids = c.f.scenario && new Set(c.f.scenario)
  return candidates(c).filter((r) => !ids || ids.has(r.id))
}
export function scenarioResults(c) {
  const items = selected(c)
  const groups = budgetScenario(
    c.s,
    c.portfolio,
    items.map((x) => x.id)
  )
  const over = groups.filter((x) => x.remaining !== null && x.remaining < 0).length
  const proposal = sum(items, (x) => x.budget)
  return (
    keyval([
      ['Auswahl', items.length + (items.length === 1 ? ' Antrag' : ' Anträge')],
      ['Zusätzlicher Bedarf', money(proposal)],
      ['Projekte und Auswahl', money(sum(groups, (x) => x.total))],
      [
        'Budgetrahmen',
        over
          ? chip(over + ' überschritten', 'red')
          : groups.some((x) => x.cap)
            ? chip('Eingehalten', 'green')
            : chip('Keiner gesetzt'),
      ],
    ]) +
    '<div class="list">' +
    groups
      .map((x) => {
        const name = x.name
        const balance =
          x.remaining === null
            ? chip('Ohne Budgetrahmen')
            : x.remaining < 0
              ? chip(money(-x.remaining) + ' zu viel', 'red')
              : chip(money(x.remaining) + ' frei', 'green')
        return `<div class="list-item scenario-line"><div class="line"><strong>${esc(name)}</strong><small>${money(x.committed)} verplant · ${money(x.proposed)} ausgewählt${x.cap ? ' · ' + money(x.cap) + ' Rahmen' : ''}</small></div>${x.cap ? progress(Math.round((x.total * 100) / x.cap), x.remaining < 0 ? 'red' : 'violet', 'Budgetauslastung') : ''}${balance}</div>`
      })
      .join('') +
    '</div>'
  )
}
export function scenarioView(c) {
  const list = candidates(c)
  const selectedIds = new Set(selected(c).map((x) => x.id))
  return (
    note(
      'Wähle Anträge in Prüfung. Die Rechnung verwendet die Budgets aller Projekte außerhalb des Archivs. Jedes Portfolio hat einen eigenen Rahmen. Die Auswahl ist unverbindlich.'
    ) +
    (list.length
      ? card(
          'Budget mit den ausgewählten Anträgen',
          '<div id="scenarioTotal" aria-live="polite">' + scenarioResults(c) + '</div>',
          allowed(c.rights, 'export') ? btn('export', 'CSV', 'Download', 'scenario', 'small') : ''
        ) +
        card(
          '',
          toolbar(
            blockTitle('Anträge in Prüfung'),
            btn('batch', 'Alle wählen', 'CheckCheck', 'all', 'small'),
            btn('batch', 'Auswahl leeren', 'ListX', 'none', 'small')
          ) +
            '<ul class="scenario-items" aria-label="Simulation der Projektanträge">' +
            list
              .map((r) => {
                const evaluate = allowed(c.rights, 'approve') && allowed(c.rights, 'requests')
                const action = evaluate
                  ? btn(
                      'evaluate',
                      'Prüfen',
                      'ClipboardCheck',
                      r.id,
                      'small',
                      'aria-label="Prüfen, ' + esc(r.title) + '"'
                    )
                  : act('edit', 'requests:' + r.id, 'Ansehen', 'text-link', 'Ansehen, ' + r.title)
                return `<li><label class="check selection"><input type="checkbox" data-choice="${esc(r.id)}" ${selectedIds.has(r.id) ? 'checked' : ''}><span>${esc(r.title)}<small>${esc(find(c.s, 'portfolios', r.portfolio)?.name || 'Ohne Portfolio')}</small></span></label>
  <div class="line"><small>Bewertung</small>${progress(score(r), 'violet', 'Bewertung')}</div>
  <div class="line"><small>Start</small>${fmtDay(r.start)}</div>
  <div class="line"><small>Bedarf</small><strong>${money(r.budget)}</strong></div>${action}</li>`
              })
              .join('') +
            '</ul>',
          '',
          'scenario-table'
        )
      : card(
          '',
          empty('Keine Anträge in Prüfung', 'Wähle ein anderes Portfolio oder reiche einen Entwurf ein.')
        ))
  )
}
export function scenarioCSV(c) {
  const ids = selected(c).map((x) => x.id)
  return [
    [
      'Portfolio',
      'Rahmen EUR',
      'Bereits verplant EUR',
      'Anträge',
      'Zusätzlicher Bedarf EUR',
      'Zusammen EUR',
      'Rest EUR',
      'Ausgewählte Anträge',
    ],
    ...budgetScenario(c.s, c.portfolio, ids).map((r) => [
      r.name,
      r.cap ? r.cap / 100 : '',
      r.committed / 100,
      r.count,
      r.proposed / 100,
      r.total / 100,
      r.remaining === null ? '' : r.remaining / 100,
      r.titles.join(' · '),
    ]),
  ]
}
