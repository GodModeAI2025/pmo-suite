import ICAL from 'ical.js'
import PostalMime from 'postal-mime'
import { today, addDays, assert } from './core.js'
import { agendaLines } from './calendar-io.js'
function dateFor(time, zone) {
  if (time.isDate) return time.toString().slice(0, 10)
  if (!zone || time.zone !== ICAL.Timezone.localTimezone) return time.toJSDate()
  // Floating times in an IANA zone without a VTIMEZONE definition.
  const fmt = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
  const wanted = Date.UTC(time.year, time.month - 1, time.day, time.hour, time.minute, time.second)
  let guess = wanted
  for (let i = 0; i < 3; i++) {
    const p = Object.fromEntries(fmt.formatToParts(guess).map((x) => [x.type, x.value]))
    const delta = wanted - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
    if (delta === 0) return new Date(guess)
    guess += delta
  }
  throw new Error('Die Ortszeit ist ungültig. Bitte die Zeitzone des Termins prüfen.')
}
function agenda(raw) {
  const cal = new ICAL.Component(ICAL.parse(raw))
  assert(cal.name === 'vcalendar', 'Bitte eine iCalendar-Datei wählen.')
  const parts = cal.getAllSubcomponents('vevent')
  assert(parts.length && parts.length <= 2500, 'Bitte einen Kalender mit 1 bis 2.500 Einträgen wählen.')
  const result = [],
    firstDay = addDays(today(), -31),
    lastDay = addDays(today(), 365)
  const issues = []
  let series = 0,
    skipped = 0
  for (const part of parts) {
    try {
      if (part.hasProperty('recurrence-id')) continue
      const e = new ICAL.Event(part)
      if (part.getFirstPropertyValue('status') === 'CANCELLED') {
        skipped++
        continue
      }
      const external = 'ics/' + String(e.uid || '')
      assert(e.uid && part.hasProperty('dtstart'), 'Termin ohne UID oder Start.')
      function exportItem(current, a, b, suffix) {
        const tag = (key) => current.component.getFirstProperty(key)?.getParameter('tzid')
        if (current.component.getFirstPropertyValue('status') === 'CANCELLED') {
          skipped++
          return
        }
        const start = dateFor(a, tag('dtstart')),
          end = dateFor(b, tag('dtend') || tag('dtstart'))
        result.push(...agendaLines(current.summary, external + suffix, start, end, a.isDate))
      }
      if (e.isRecurring()) {
        series++
        const iter = e.iterator()
        for (let i = 0; i < 15000; i++) {
          const at = iter.next()
          if (!at || at.toString().slice(0, 10) > lastDay) break
          if (i === 14999) throw new Error('Zu viele Wiederholungen in einer Serie.')
          if (at.toString().slice(0, 10) < firstDay) continue
          const o = e.getOccurrenceDetails(at)
          exportItem(o.item, o.startDate, o.endDate, '/' + at.toString())
          if (result.length > 2500) break
        }
      } else exportItem(e, e.startDate, e.endDate, '')
    } catch (error) {
      issues.push(String(error.message).slice(0, 150))
    }
    assert(result.length <= 2500, 'Zu viele Termine. Bitte einen kleineren Kalender wählen.')
  }
  return { rows: result, series, skipped, issues, firstDay, lastDay }
}
function csv(text) {
  const raw = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trimEnd()
  const head = raw.split('\n')[0]
  const sep = [';', '\t', ','].sort((a, b) => head.split(b).length - head.split(a).length)[0]
  const rows = []
  let row = [],
    value = '',
    inside = false
  for (let i = 0; i <= raw.length; i++) {
    const ch = raw[i] ?? '\n'
    if (ch === '"' && (inside || !value)) {
      if (inside && raw[i + 1] === '"') {
        value += '"'
        i++
      } else inside = !inside
    } else if (!inside && (ch === sep || ch === '\n')) {
      row.push(value.trim())
      value = ''
      assert(row.length <= 80, 'Die Datei enthält zu viele Spalten.')
      if (ch === '\n') {
        if (row.some(Boolean)) rows.push(row)
        assert(rows.length <= 1001, 'Bitte höchstens 1.000 Einträge importieren.')
        row = []
      }
    } else value += ch
  }
  assert(
    !inside && rows.length > 1 && rows[0].length >= 2 && rows.every((r) => r.length === rows[0].length),
    'Bitte Spalten, Anführungszeichen und Trennzeichen prüfen.'
  )
  return rows
}
export async function decodeFile(kind, bytes) {
  let result
  if (kind === 'eml') {
    const mail = await PostalMime.parse(bytes)
    result = {
      subject: mail.subject || '',
      plain: mail.text || '',
      html: mail.text ? '' : mail.html || '',
      message: mail.messageId || '',
    }
  } else {
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    result = kind === 'ics' ? agenda(raw) : csv(raw)
  }
  return result
}
