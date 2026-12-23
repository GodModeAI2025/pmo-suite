import { assert, today, allowed } from './core.js'
import { $, btn, esc, note, keyval } from './ui.js'
import { input, pick } from './forms.js'
import { download } from './files.js'
import { importButton } from './importer.js'
import { working } from './protect.js'
import { passwordProblem } from './schutz.js'
import { decrypt, encrypt, keyPair, lockKind, readPublic } from './umschlag.js'

const secret = (key, title, kind) =>
  input(key, title, '', { type: 'password', required: true, wide: true, attr: `autocomplete="${kind}"` })
// Über http ohne localhost bieten Browser kein Web Crypto an. Kennwortdateien kommen ohne aus.
const needWebCrypto = () =>
  assert(
    globalThis.crypto?.subtle,
    'Schlüsselpaare brauchen eine sichere Adresse. Öffne die PMO Suite über https, localhost oder als Datei.'
  )
const newSecret =
  secret('first', 'Kennwort, mindestens 12 Zeichen', 'new-password') +
  secret('second', 'Kennwort wiederholen', 'new-password')
const fileInput = (key, title, accept, attr = '') =>
  input(key, title, '', { type: 'file', required: true, wide: true, attr: `accept="${accept}" ${attr}` })
function readSecret(form) {
  const problem = passwordProblem(form.elements.first.value, form.elements.second.value)
  assert(!problem, problem)
  return form.elements.first.value
}
function backupLocked(c) {
  let people = []
  c.modal(
    'Verschlüsselt sichern',
    `<form id="sealed"><fieldset class="fields">${pick('mode', 'Wer soll die Sicherung öffnen können?', { password: 'Wer das Kennwort kennt', people: 'Nur bestimmte Personen mit eigenem Schlüssel' }, 'password', true)}<div id="sealedFields" class="fields wide">${newSecret}</div></fieldset></form>
 <p>Die Datei nutzt das offene Format age und lässt sich auch ohne die PMO Suite entschlüsseln. Ohne Kennwort oder passenden Schlüssel bleibt sie dauerhaft zu.</p>`,
    importButton('sealed', 'Sicherung erstellen', 'Download')
  )
  const form = $('#sealed'),
    fields = $('#sealedFields')
  form.elements.mode.onchange = () => {
    people = []
    if (form.elements.mode.value === 'password') return (fields.innerHTML = newSecret)
    fields.innerHTML =
      fileInput('keys', 'Öffentliche Schlüssel der Empfänger', '.txt,.pub,text/plain', 'multiple') +
      '<div id="prints" class="wide" role="status"></div>'
    form.elements.keys.onchange = () =>
      c.guard(async () => {
        people = []
        $('#prints').innerHTML = ''
        $('#modalError').hidden = true
        needWebCrypto()
        const found = []
        for (const file of form.elements.keys.files) {
          assert(file.size < 1e5, 'Die Datei ' + file.name + ' ist kein öffentlicher Schlüssel.')
          found.push({ name: file.name, ...(await readPublic(await file.text())) })
        }
        people = found
        $('#prints').innerHTML =
          keyval(found.map((x) => [esc(x.name), '<code>' + esc(x.print) + '</code>'])) +
          note(
            'Vergleiche den Fingerabdruck einmal am Telefon mit der Person, bevor du ihr etwas schickst. Du selbst öffnest diese Datei nur, wenn auch dein eigener öffentlicher Schlüssel dabei ist.'
          )
      })
  }
  c.submit = async () => {
    await c.latest()
    assert(allowed(c.rights, 'export'), 'Keine Berechtigung für den Export.')
    if (!form.isConnected) return
    const mode = form.elements.mode.value
    if (mode === 'people') assert(people.length, 'Wähle mindestens einen gültigen öffentlichen Schlüssel.')
    const target =
      mode === 'people' ? { recipients: people.map((x) => x.recipient) } : { password: readSecret(form) }
    // Ohne Bereichsnamen, denn der Dateiname bleibt lesbar.
    const name = 'PMO-Sicherung-' + today() + '-v' + c.s.rev + '.json.age',
      data = JSON.stringify(c.s)
    const bytes = await working(c, 'Sicherung wird verschlüsselt …', async (begin) => {
      const sealed = await encrypt(data, target)
      await begin()
      return sealed
    })
    download(name, bytes)
    c.close()
    c.toast('Verschlüsselte Sicherung erstellt')
  }
}
function ownKey(c) {
  c.modal(
    'Eigener Schlüssel',
    `<p>Mit einem eigenen Schlüsselpaar können andere Sicherungen so verschlüsseln, dass nur du sie öffnest. Den öffentlichen Teil gibst du weiter, den geheimen behältst du. Das Verfahren kombiniert ML-KEM-768 mit X25519 und gilt auch gegenüber Quantencomputern als sicher.</p>
 <form id="ownKey"><fieldset class="fields">${newSecret}</fieldset></form>${note('Verlierst du die geheime Schlüsseldatei oder ihr Kennwort, bleiben alle dafür verschlüsselten Dateien zu.', 'warn', 'TriangleAlert')}`,
    importButton('ownKey', 'Schlüsselpaar erstellen', 'KeyRound')
  )
  c.submit = async () => {
    const password = readSecret($('#ownKey'))
    needWebCrypto()
    const made = await working(c, 'Schlüsselpaar wird erstellt …', async (begin) => {
      const pair = await keyPair(password)
      await begin()
      return pair
    })
    const missing = new Set(['public', 'secret'])
    c.modal(
      'Schlüsselpaar speichern',
      note(
        'Speichere beide Dateien. Sie werden nicht im Browser aufbewahrt. Wer dir etwas verschlüsselt, vergleicht vorher mit dir den Fingerabdruck. Er steht auch in der Datei mit dem öffentlichen Schlüssel.'
      ) + keyval([['Fingerabdruck', '<code id="ownPrint">' + esc(made.print) + '</code>']]),
      btn('saveKey', 'Öffentlicher Schlüssel', 'Download', 'public') +
        btn('saveKey', 'Geheime Schlüsseldatei', 'Download', 'secret', 'primary')
    )
    c.keepKey = (part) => {
      if (part === 'public')
        download(
          'PMO-oeffentlicher-Schluessel.txt',
          `# Fingerabdruck: ${made.print}\n${made.recipient}\n`,
          'text/plain'
        )
      else download('PMO-geheimer-Schluessel.age', made.file)
      missing.delete(part)
    }
    c.beforeLeave = () =>
      !missing.size ||
      c.confirm(
        'Ohne beide Dateien schließen?',
        '<p>Das Schlüsselpaar ist nur mit beiden Dateien brauchbar. Du kannst jederzeit ein neues erstellen.</p>',
        'Trotzdem schließen',
        true
      )
  }
}
// Hands the decrypted text to use, or shows why it stays closed.
export function openSealed(c, bytes, use) {
  const needsKey = lockKind(bytes) === 'key'
  c.modal(
    'Verschlüsselte Sicherung öffnen',
    `<form id="openSealed"><fieldset class="fields">${needsKey ? fileInput('key', 'Deine geheime Schlüsseldatei', '.age') : ''}${secret('secret', needsKey ? 'Kennwort der Schlüsseldatei' : 'Kennwort der Sicherung', 'current-password')}</fieldset></form>`,
    importButton('openSealed', 'Entschlüsseln', 'LockKeyholeOpen')
  )
  c.submit = async () => {
    const { key, secret: field } = $('#openSealed').elements
    const file = key?.files[0]
    assert(!file || file.size < 1e5, 'Das ist keine geheime Schlüsseldatei.')
    const keyFile = file && new Uint8Array(await file.arrayBuffer())
    const password = field.value
    const plain = await working(c, 'Sicherung wird entschlüsselt …', async (begin) => {
      const data = await decrypt(bytes, { password, keyFile })
      await begin()
      return data
    })
    c.close()
    await use(new TextDecoder().decode(plain))
  }
}
export const sealedActions = { backupLocked, ownKey, saveKey: (c, part) => c.keepKey(part) }
