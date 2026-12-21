import { mailPreview } from './importer.js'
import { eventPreview } from './importer.js'
import { agendaLines } from './calendar-io.js'
import { assert, allowed, localDate } from './core.js'
import { btn, note, link } from './ui.js'

export const outlookInfo = (c) =>
  c.modal(
    'Outlook-Seitenleiste',
    `<p>Für Outlook gibt es ein separates Zusatzpaket für eine eigene HTTPS-Adresse. Es öffnet die PMO Suite im Lesebereich. Du entscheidest, ob du den Betreff, den Nachrichtentext oder einen Termin übernehmen möchtest.</p>
 <ol><li>Erzeuge im Quellpaket eine passende Manifestdatei und die dazugehörigen Dateien.</li><li>Stelle den Ordner <code>outlook-dist</code> unter der gewählten HTTPS-Adresse bereit. Verwende für vertrauliche Daten einen getrennten Ursprung.</li><li>Lass das Manifest über die Administration bereitstellen oder lade es, sofern erlaubt, in Outlook als benutzerdefiniertes Add-In.</li></ol>
 <pre>npm run outlook -- https://pmo.example/outlook/</pre>
 ${note('Nur das Zusatzpaket lädt Office.js von Microsoft. Outlook und der normale Browser können unterschiedliche Speicherbereiche haben. Verwende für gemeinsame Daten den Teamdienst oder übertrage eine Sicherung.')}
 ${link('https://learn.microsoft.com/office/dev/add-ins/outlook/sideload-outlook-add-ins-for-testing', 'Anleitung von Microsoft')}`
  )
export function outlookPanel(c) {
  if (!document.body.hasAttribute('data-outlook')) return ''
  return note(
    c.office === 'pending'
      ? 'Outlook wird verbunden …'
      : c.office !== 'ready'
        ? 'Um Nachrichten oder Termine zu übernehmen, öffne das Add-In im Lesebereich von Outlook.'
        : `<b>Aus dem geöffneten Outlook-Element</b><div class="actions">${allowed(c.rights, 'tasks') ? btn('outlookTask', 'Nur Betreff', 'Mail', '', 'small') + btn('outlookBody', 'Mit Nachrichtentext', 'MailOpen', '', 'small') : ''}${allowed(c.rights, 'absences') ? btn('outlookDate', 'Termin', 'CalendarDays', '', 'small') : ''}</div>`,
    '',
    'Inbox'
  )
}
export function attachOutlook(c) {
  if (!document.body.hasAttribute('data-outlook')) return
  c.office = 'pending'
  const set = (state) => {
    c.office = state
    if (c.s) c.render()
  }
  const timeout = setTimeout(() => set('missing'), 8000)
  if (!globalThis.Office?.onReady) {
    clearTimeout(timeout)
    set('missing')
    return
  }
  Office.onReady()
    .then(({ host }) => {
      clearTimeout(timeout)
      set(host === Office.HostType.Outlook ? 'ready' : 'missing')
    })
    .catch(() => {
      clearTimeout(timeout)
      set('missing')
    })
}
function current() {
  const x = globalThis.Office?.context?.mailbox?.item
  assert(
    x && typeof x.subject === 'string',
    'Bitte zuerst eine Nachricht oder einen Termin im Lesebereich öffnen.'
  )
  return x
}
export function outlookDate(c) {
  const o = current()
  assert(o.start && o.end && o.itemId, 'Bitte einen bestehenden Termin auswählen.')
  const a = new Date(o.start),
    b = new Date(o.end),
    all = o.isAllDayEvent === true
  eventPreview(
    c,
    {
      rows: agendaLines(o.subject, 'office/' + o.itemId, all ? localDate(a) : a, all ? localDate(b) : b, all),
    },
    'Outlook-Termin'
  )
}
export async function outlookTask(c, includeBody) {
  const o = current(),
    id = c.s.id
  const subject = o.subject,
    message = o.internetMessageId || o.itemId
  const plain = includeBody
    ? await new Promise((ok, fail) => {
        o.body.getAsync(Office.CoercionType.Text, (r) =>
          r.status === Office.AsyncResultStatus.Succeeded
            ? ok(r.value)
            : fail(new Error('Outlook konnte den Nachrichtentext nicht bereitstellen.'))
        )
      })
    : ''
  assert(
    c.s.id === id && current().itemId === o.itemId,
    'Die Auswahl hat sich geändert. Bitte nochmals öffnen.'
  )
  mailPreview(c, { subject, plain, message })
}
