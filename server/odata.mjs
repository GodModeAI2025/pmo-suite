// Read-only tabular feeds. No documents, file bytes or authentication data.
import { summary, costLine, salesLine } from '../src/metrics.js'
import { phases, traffic, statuses, riskStatus, kinds, accountTypes, index } from '../src/core.js'
export const datasets = {
  Projects:
    'Id Number Title Portfolio Lead Phase Health Start:Date End:Date Progress:Int32 Budget:Double Planned:Double Actual:Double Forecast:Double Revenue:Double Margin:Double',
  Tasks: 'Id ProjectId Title Owner Status Start:Date End:Date Progress:Int32 Hours:Double',
  Costs: 'Id ProjectId EntryDate:Date Kind Stage Category Amount:Double',
  TimeEntries: 'Id ProjectId TaskId Person EntryDate:Date Hours:Double Cost:Double Billable:Double',
  Risks: 'Id ProjectId Title Owner Status Due:Date Probability:Int32 Impact:Int32 Exposure:Double',
}
const props = (t) => datasets[t].split(' ').map((prop) => prop.split(':'))
export const metadata = () =>
  `<?xml version="1.0" encoding="UTF-8"?><edmx:Edmx Version="4.0" xmlns:edmx="http://docs.oasis-open.org/odata/ns/edmx"><edmx:DataServices><Schema Namespace="PMO" xmlns="http://docs.oasis-open.org/odata/ns/edm">${Object.keys(
    datasets
  )
    .map(
      (t) =>
        `<EntityType Name="${t}Entry"><Key><PropertyRef Name="Id"/></Key>${props(t)
          .map(
            ([field, type]) =>
              `<Property Name="${field}" Type="Edm.${type || 'String'}" Nullable="${field === 'Id' ? 'false' : 'true'}"/>`
          )
          .join('')}</EntityType>`
    )
    .join('')}<EntityContainer Name="Suite">${Object.keys(datasets)
    .map((t) => `<EntitySet Name="${t}" EntityType="PMO.${t}Entry"/>`)
    .join('')}</EntityContainer></Schema></edmx:DataServices></edmx:Edmx>`
export function records(s, t) {
  const people = index(s.people),
    port = index(s.portfolios),
    name = (id) => people.get(id)?.name || ''
  const rows = {
    Projects: () =>
      summary(s, s.projects).list.map((q) => {
        const p = q.project
        return [
          p.id,
          p.number,
          p.title,
          port.get(p.portfolio)?.name || '',
          name(p.manager),
          phases[p.phase],
          traffic[q.health],
          p.start,
          p.end,
          q.progress,
          p.budget / 100,
          q.plan / 100,
          q.actual / 100,
          q.forecast / 100,
          q.revenue / 100,
          q.margin / 100,
        ]
      }),
    Tasks: () =>
      s.tasks.map((r) => [
        r.id,
        r.project,
        r.title,
        name(r.person),
        statuses[r.status],
        r.start,
        r.end,
        r.progress,
        r.estimate / 60,
      ]),
    Costs: () =>
      s.amounts.map((r) => [
        r.id,
        r.project,
        r.day,
        kinds[r.kind],
        accountTypes[r.stage],
        r.category,
        r.amount / 100,
      ]),
    TimeEntries: () =>
      s.logs.map((r) => [
        r.id,
        r.project,
        r.task,
        name(r.person),
        r.day,
        r.minutes / 60,
        costLine(r) / 100,
        salesLine(r) / 100,
      ]),
    Risks: () =>
      s.risks.map((r) => [
        r.id,
        r.project,
        r.title,
        name(r.owner),
        riskStatus[r.status],
        r.end,
        r.probability,
        r.impact,
        r.cost / 100,
      ]),
  }
  const keys = props(t)
  return rows[t]().map((values) => Object.fromEntries(keys.map(([k], i) => [k, values[i]])))
}
export function feed(s, entity, u, send) {
  const top = u.searchParams.get('$top') ?? '20000',
    skip = u.searchParams.get('$skip') ?? '0',
    fields = u.searchParams.get('$select')?.split(',') || null
  const base = new URL('./', u.href).href,
    context = base + '$metadata'
  if (!entity)
    return send(200, {
      '@odata.context': context,
      value: Object.keys(datasets).map((name) => ({ name, kind: 'EntitySet', url: name })),
    })
  if (entity === '$metadata') return send(200, metadata(), 'application/xml;charset=utf-8')
  if (!Object.hasOwn(datasets, entity)) return send(404, { error: 'Unbekannte Tabelle.' })
  if (
    [...u.searchParams.keys()].some((k) => !['$top', '$skip', '$select', '$count', '$format'].includes(k)) ||
    !/^\d+$/.test(top) ||
    !/^\d+$/.test(skip) ||
    fields?.some((k) => !props(entity).some(([p]) => p === k))
  )
    return send(400, { error: 'Unterstützt werden $select, $count, $skip und $top.' })
  const all = records(s, entity)
  const rows = all
    .slice(+skip, +skip + Number(top))
    .map((x) => (fields ? Object.fromEntries(fields.map((k) => [k, x[k]])) : x))
  send(200, {
    '@odata.context': context + '#' + entity + (fields ? '(' + fields.join(',') + ')' : ''),
    ...(u.searchParams.get('$count') === 'true' ? { '@odata.count': all.length } : {}),
    value: rows,
  })
}
