import { assert, explain, Cancelled, today, fmtTime } from './core.js'
import { $, btn, esc, note, circle } from './ui.js'
import { setPref } from './store.js'
import { create, enter, passwordProblem } from './schutz.js'
import { input } from './forms.js'
import { download } from './files.js'
import { importButton } from './importer.js'

const password = (key, title, kind = 'new-password') =>
  input(key, title, '', { type: 'password', required: true, wide: true, attr: `autocomplete="${kind}"` })
const newPassword = () =>
  password('first', 'Neues Kennwort, mindestens 12 Zeichen') + password('second', 'Kennwort wiederholen')
const oldPassword = () => password('current', 'Bisheriges Kennwort oder Ersatzschlüssel', 'current-password')
function readPassword(form) {
  const value = form.elements.first.value,
    problem = passwordProblem(value, form.elements.second.value)
  assert(!problem, problem)
  return value
}
// Der zweite Tipp eines Doppeltipps soll nichts bestätigen, was noch niemand gelesen hat.
function sure(c, title, body, label) {
  const answer = c.confirm(title, body, label, true),
    button = $('#choice [data-ok]')
  if (button) {
    button.disabled = true
    setTimeout(() => (button.disabled = false), 500)
  }
  return answer
}
// Blocks refreshes and further clicks. The pause lets the browser paint the message before
// the calculation occupies the page.
// Schließen bricht ab, bis run mit begin den Teil erreicht, der sich nicht mehr zurücknehmen lässt.
export async function working(c, text, run) {
  const state = $('#modalState'),
    dialog = $('#dialog'),
    fields = $('fieldset', dialog),
    pause = () => new Promise((done) => setTimeout(done, 40))
  if (!state) throw new Cancelled()
  let stopped = false
  const begin = async () => {
    // Ein Tastendruck während der Rechnung kommt erst nach einer Pause an.
    await pause()
    // Auch nach dem Sperren aus einem anderen Fenster beginnt nichts mehr.
    if (stopped || c.repo.leaving) throw new Cancelled()
    c.stop = null
  }
  c.busy = true
  c.stop = () => {
    stopped = true
    c.busy = false
    c.stop = null
    c.close()
  }
  // Sonst ginge eine Datei an jemanden, der gerade noch entfernt wurde.
  if (fields) fields.disabled = true
  // Ein gesperrtes Feld verliert den Fokus. Er stünde sonst auf der Seite hinter dem Dialog.
  dialog.tabIndex = -1
  dialog.focus({ preventScroll: true })
  state.textContent = text
  await pause()
  try {
    return await run(begin)
  } catch (error) {
    throw stopped ? new Cancelled() : error
  } finally {
    if (!stopped) {
      c.busy = false
      c.stop = null
      if (fields) fields.disabled = false
      state.textContent = ''
    }
  }
}
// Prüft das bisherige Kennwort und rechnet das neue. Gespeichert wird hier noch nichts.
const prepare = (c, text, value) =>
  working(c, text, async (begin) => {
    const { current } = $('#protect').elements
    assert(!current || (await enter(c.repo.header, current.value)), 'Das bisherige Kennwort stimmt nicht.')
    const made = value && (await create(value))
    await begin()
    return made
  })
// Damaged entries are only removed after a clear question.
async function convert(c, text, header, key) {
  const attempt = (dropDamaged) =>
    working(c, text, async (begin) => {
      await begin()
      return c.repo.rewrite(header, key, dropDamaged)
    })
  try {
    return await attempt(false)
  } catch (error) {
    const { damaged, restored, lost } = error
    const remove =
      damaged &&
      (await sure(
        c,
        'Beschädigte Einträge entfernen?',
        `<p>${damaged === 1 ? 'Ein Eintrag lässt' : damaged + ' Einträge lassen'} sich nicht mehr entschlüsseln. Alle übrigen bleiben erhalten. Entfernte Einträge kommen nur aus einer Sicherung zurück.</p>` +
          (restored
            ? `<p>${restored === 1 ? 'Ein beschädigter Bereich wird' : restored + ' beschädigte Bereiche werden'} durch den neuesten lesbaren früheren Stand ersetzt.</p>`
            : '') +
          (lost
            ? `<p><strong>${lost === 1 ? 'Ein Bereich hat keinen lesbaren früheren Stand und wird' : lost + ' Bereiche haben keinen lesbaren früheren Stand und werden'} samt Entwürfen und Ansichten endgültig entfernt.</strong></p>`
            : ''),
        'Entfernen und fortfahren'
      ))
    if (!remove) throw error
    return attempt(true)
  }
}
function finish(c, text) {
  c.onLeave = null
  c.close()
  c.render()
  // Der Knopf, der hierher führte, kann jetzt verschwunden sein.
  if (!$('#frame').contains(document.activeElement)) $('#main').focus({ preventScroll: true })
  c.toast(text, 7000)
}
export function unlock(c, read) {
  $('#main').innerHTML =
    `<section class="card info-card">${circle('LockKeyhole', 'violet', 20)}<h1>Arbeitsbereiche entsperren</h1>
 <p>Die Daten in diesem Browser sind mit einem Kennwort verschlüsselt. Kennwort vergessen? Dann gib hier den Ersatzschlüssel ein. Wurde während eines Kennwortwechsels gesperrt, gilt das neue Kennwort oder noch das bisherige, jeweils mit seinem Ersatzschlüssel.</p>
 <form id="unlock" class="fields">${password('secret', 'Kennwort oder Ersatzschlüssel', 'current-password')}</form>
 <p id="unlockState" role="alert"></p><div class="actions"><button class="btn primary" type="submit" form="unlock">Entsperren</button>${btn('startOver', 'Beides verloren?', '', '', 'plain')}</div></section>`
  const field = $('#unlock').elements.secret,
    state = $('#unlockState')
  field.focus()
  return new Promise((resolve) => {
    c.submit = async () => {
      state.textContent = 'Kennwort wird geprüft …'
      // Another window may have changed or removed the protection since this page was opened.
      const header = await read().catch(() => null)
      if (!header) return location.reload()
      const key = await enter(header, field.value).catch((error) => {
        // Bei beschädigten Angaben meldet sich die Rechenbibliothek auf Englisch.
        state.textContent =
          header.v === 1
            ? 'Das Kennwort ließ sich nicht prüfen. Dem Browser fehlt Arbeitsspeicher, oder die Angaben zum Kennwort sind beschädigt. Deine Daten sind unverändert.'
            : explain(error)
        throw new Cancelled()
      })
      if (key) {
        c.submit = null
        // Die alte Einfügemarke hielte in Firefox die Tabulatortaste unterhalb der Kopfzeile fest.
        getSelection().removeAllRanges()
        return resolve({ key, header })
      }
      state.textContent = 'Das Kennwort stimmt nicht. Deine Daten sind unverändert.'
      field.select()
    }
  })
}
export const protectItem = (c) =>
  c.repo.header
    ? [
        '<p>Arbeitsbereiche, frühere Stände, Entwürfe und eigene Ansichten sind verschlüsselt gespeichert. Das Kennwort wird bei jedem Öffnen der Seite abgefragt.</p>',
        btn('lock', 'Jetzt sperren', 'LockKeyhole') +
          btn('protectChange', 'Kennwort ändern', 'Pencil') +
          btn('protectOff', 'Schutz aufheben', 'X'),
      ]
    : [
        '<p>Deine Daten liegen lesbar im Browserprofil. Auf Wunsch werden sie mit einem Kennwort verschlüsselt und erst nach der Eingabe geöffnet.</p>',
        btn('protect', 'Kennwort einrichten', 'LockKeyhole'),
      ]
export const protectQuestion = () =>
  note(
    'Möchtest du deine Daten in diesem Browser mit einem Kennwort verschlüsseln? Ohne Kennwort kann sie lesen, wer Zugriff auf dein Browserprofil hat. ' +
      btn('protect', 'Ja, einrichten', '', '', 'small') +
      btn('protectNo', 'Nein', '', '', 'small'),
    'cloud',
    'LockKeyhole'
  )
// Hat inzwischen ein anderes Fenster umgestellt, gilt auch das bisherige Kennwort nicht mehr.
function unused(c) {
  let prior = c.repo.header
  try {
    c.repo.current()
  } catch (error) {
    if (error.changed) prior = null
  }
  return (
    'Der eben gezeigte Ersatzschlüssel gilt nicht.' +
    (prior ? ' Es bleibt beim bisherigen Kennwort und dem Ersatzschlüssel dazu.' : '')
  )
}
// Erst wer hier bestätigt, stellt um. So gilt nie ein Kennwort, dessen Ersatzschlüssel niemand kennt.
function showSpare(c, { spare, header, key }, label, text, done) {
  let kept = false
  c.modal(
    'Ersatzschlüssel sichern',
    note(
      `<strong>Noch ist nichts geändert.</strong> Das neue Kennwort und dieser Ersatzschlüssel gelten erst, wenn du unten „${label}“ wählst. Bis dahin kannst du ohne Folgen abbrechen.`
    ) +
      `<form id="protect"></form><p>Mit diesem Schlüssel kommst du auch ohne Kennwort an deine Daten. Er wird nur jetzt angezeigt. Bewahre ihn getrennt von diesem Gerät auf.</p><p><code id="spare">${esc(spare)}</code></p>`,
    btn('spareFile', 'Als Datei speichern', 'Download') + importButton('protect', label, 'LockKeyhole')
  )
  c.keepSpare = () => {
    const time = fmtTime(Date.now())
    download(
      'PMO-Ersatzschluessel-' + today() + '-' + time.replace(/\D/g, '').slice(-4) + '.txt',
      `PMO Suite, Ersatzschlüssel vom ${time}\n\n${spare}\n\nDieser Schlüssel öffnet die verschlüsselten Arbeitsbereiche ohne Kennwort.\nEr gilt erst, wenn du in der App „${label}“ gewählt hast und sie den Erfolg meldet.\nBewahre ihn getrennt von dem Gerät auf, auf dem deine Daten liegen.\nNach dem nächsten Kennwortwechsel gilt er nicht mehr.\n`,
      'text/plain;charset=utf-8'
    )
    kept = true
  }
  c.onLeave = () => c.toast('Nichts geändert. ' + unused(c), 7000)
  c.submit = async () => {
    if (
      !kept &&
      !(await sure(
        c,
        'Ohne Ersatzschlüssel fortfahren?',
        '<p>Er lässt sich später nicht mehr anzeigen. Vergisst du dann dein Kennwort, sind die Daten verloren.</p>',
        'Trotzdem fortfahren'
      ))
    )
      return
    try {
      await convert(c, text, header, key)
    } catch (error) {
      if (error instanceof Cancelled) throw error
      throw new Error(explain(error) + ' ' + unused(c))
    }
    finish(c, done)
  }
}
export const protectActions = {
  protect: (c) => {
    c.modal(
      'Kennwort einrichten',
      note(
        '<strong>Ohne Kennwort und ohne Ersatzschlüssel sind deine Daten verloren.</strong> Es gibt keine Stelle, die sie zurückholen kann.',
        'warn',
        'TriangleAlert'
      ) +
        `<form id="protect"><fieldset class="fields">${newPassword()}<label class="check wide"><input type="checkbox" name="sure" required><span>Ich habe verstanden, dass vergessene Kennwörter nicht zurückgesetzt werden können.</span></label></fieldset></form>
 <p>Verschlüsselt werden alle lokalen Arbeitsbereiche mit früheren Ständen, Entwürfen und eigenen Ansichten. Der Schutz wirkt, solange die Seite gesperrt oder geschlossen ist. Gegen Schadprogramme auf einem Gerät mit geöffneter Seite hilft er nicht.</p>
 <p><strong>Schließe vorher alle anderen Fenster der PMO Suite.</strong> Sie können danach nichts mehr speichern. Ein Fenster mit einer älteren Fassung zeigt deine Daten außerdem weiter an, auch wenn du hier sperrst.</p>
 <p>Reste bisheriger Daten, etwa Seitentitel im Verlauf, kann der Browser noch behalten. Ältere Fassungen dieser App können die verschlüsselten Bereiche nicht öffnen.</p>`,
      importButton('protect', 'Weiter', 'ChevronRight')
    )
    c.submit = async () =>
      showSpare(
        c,
        await prepare(c, 'Ersatzschlüssel wird erstellt …', readPassword($('#protect'))),
        'Jetzt verschlüsseln',
        'Daten werden verschlüsselt …',
        'Deine Daten sind jetzt verschlüsselt. Es gelten dein Kennwort und der eben gezeigte Ersatzschlüssel. Lade andere offene Fenster der PMO Suite neu.'
      )
  },
  protectNo: (c) => {
    setPref('protect', 'no')
    c.render()
    c.toast('In Ordnung. Du kannst das jederzeit in den Einstellungen einschalten.')
  },
  protectChange: (c) => {
    c.modal(
      'Kennwort ändern',
      `<form id="protect"><fieldset class="fields">${oldPassword()}${newPassword()}</fieldset></form><p>Im nächsten Schritt bekommst du einen neuen Ersatzschlüssel. Bestätigst du ihn, werden alle Daten neu verschlüsselt. Das bisherige Kennwort und der bisherige Ersatzschlüssel gelten danach nicht mehr.</p>`,
      importButton('protect', 'Weiter', 'ChevronRight')
    )
    c.submit = async () =>
      showSpare(
        c,
        await prepare(c, 'Ersatzschlüssel wird erstellt …', readPassword($('#protect'))),
        'Jetzt ändern',
        'Daten werden neu verschlüsselt …',
        'Ab jetzt gelten dein neues Kennwort und der eben gezeigte Ersatzschlüssel.'
      )
  },
  protectOff: (c) => {
    c.modal(
      'Kennwortschutz aufheben',
      `<form id="protect"><fieldset class="fields">${oldPassword()}</fieldset></form><p>Alle lokalen Arbeitsbereiche werden wieder lesbar im Browser gespeichert. Ältere Fassungen dieser App können sie trotzdem nicht öffnen.</p>`,
      importButton('protect', 'Schutz aufheben', 'LockKeyholeOpen')
    )
    c.submit = async () => {
      await prepare(c, 'Kennwort wird geprüft …')
      await convert(c, 'Daten werden umgeschrieben …', null, null)
      setPref('protect', 'no')
      finish(c, 'Kennwortschutz aufgehoben')
    }
  },
  spareFile: (c) => c.keepSpare(),
  lock: (c) => c.repo.lock(),
  startOver: async (c) => {
    if (
      !(await sure(
        c,
        'Alle Daten in diesem Browser löschen?',
        '<p>Fehlen Kennwort und Ersatzschlüssel, lassen sich die Arbeitsbereiche nicht mehr öffnen. Hier kannst du sie endgültig löschen und danach eine Sicherung einlesen.</p><p>Ist die App in einem anderen Fenster noch entsperrt, lade dort zuerst je Bereich eine Sicherung herunter. Nach dem Löschen geht das nicht mehr.</p><p><strong>Gelöscht werden alle lokalen Arbeitsbereiche mit früheren Ständen, Entwürfen und Ansichten.</strong></p>',
        'Endgültig löschen'
      ))
    )
      return
    c.busy = true
    try {
      await c.repo.reset(() =>
        c.toast(
          'Schließe alle anderen Fenster der PMO Suite. Sobald sie zu sind, werden die Daten gelöscht.',
          1e9
        )
      )
    } finally {
      c.busy = false
    }
    location.reload()
  },
}
