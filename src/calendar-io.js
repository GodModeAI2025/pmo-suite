import { assert, localDate, validDay, addDays, days } from './core.js'
const clean = (s) =>
  String(s)
    .replaceAll('\\', '\\\\')
    .replace(/\r\n|\n|\r/g, '\\n')
    .replace(/([;,])/g, '\\$1')
    .replace(/[\u0000-\u001f]/g, ' ')
const fold = (line) => {
  let bytes = 0,
    text = ''
  for (const ch of line) {
    const n = ch.codePointAt(0),
      len = n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4
    if (bytes + len > 75) {
      text += '\r\n '
      bytes = 1
    }
    text += ch
    bytes += len
  }
  return text
}
export function eventFile(workspace, tasks) {
  const stamp = new Date().toISOString().replaceAll(/[-:]/g, '').slice(0, 15) + 'Z'
  const day = (str) => str.replaceAll('-', '')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PMO Suite//Projekttermine 1.0//DE',
    'CALSCALE:GREGORIAN',
    ...tasks.flatMap((t) => [
      'BEGIN:VEVENT',
      'UID:' + t.id + '.' + workspace + '@pmo.invalid',
      'DTSTAMP:' + stamp,
      'SEQUENCE:' + t.v,
      'DTSTART;VALUE=DATE:' + day(t.start),
      'DTEND;VALUE=DATE:' + day(addDays(t.end, 1)),
      'SUMMARY:' + clean(t.title),
      'TRANSP:TRANSPARENT',
      'STATUS:CONFIRMED',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n')
}
export function agendaLines(title, external, first, last, allDay) {
  assert(external && external.length <= 719, 'Eine Terminkennung fehlt oder ist zu lang.')
  const label = (title || 'Termin').replace(/\s+/g, ' ').trim().slice(0, 180) || 'Termin'
  if (allDay) {
    const end = last && last !== first ? addDays(last, -1) : first
    assert(
      validDay(first) && validDay(end) && first <= end && days(first, end) <= 366,
      'Ganztagstermin hat einen ungültigen Zeitraum.'
    )
    return [{ title: label, external, start: first, end, minutes: 0 }]
  }
  assert(
    Number.isFinite(+first) && Number.isFinite(+last) && +first < +last && last - first <= 32 * 86400000,
    'Ein Termin hat keine gültige Dauer.'
  )
  const rows = []
  for (let a = first; a < last;) {
    const next = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1)
    const b = new Date(Math.min(+next, +last))
    const day = localDate(a)
    assert(validDay(day) && next > a, 'Die Terminzeit ist ungültig.')
    rows.push({
      title: label,
      external: external + '/' + day,
      start: day,
      end: day,
      minutes: Math.max(1, Math.min(1440, Math.round((b - a) / 60000))),
    })
    a = b
  }
  return rows
}
