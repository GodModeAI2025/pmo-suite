import assert from 'node:assert/strict'
import {
  suite,
  start,
  reload,
  go,
  click,
  ok,
  act,
  type,
  select,
  backup,
  row,
  dialog,
  close,
  closed,
  expectText,
  getMain,
  readDownload,
  upload,
} from './checks.mjs'

const password = 'Hafenkran im Nebel 7',
  secret = 'Geheimprojekt Zeppelin'
// Every byte this page can store, read from outside the app code.
const stored = (p) =>
  p.evaluate(async () => {
    const out = [JSON.stringify(localStorage), JSON.stringify(sessionStorage)]
    const db = await new Promise((done, fail) => {
      const r = indexedDB.open('pmo-suite-v1')
      r.onsuccess = () => done(r.result)
      r.onerror = () => fail(r.error)
    })
    for (const name of db.objectStoreNames) {
      const rows = await new Promise((done, fail) => {
        const r = db.transaction(name).objectStore(name).getAll()
        r.onsuccess = () => done(r.result)
        r.onerror = () => fail(r.error)
      })
      out.push(
        name +
          JSON.stringify(rows, (k, v) => (v instanceof Uint8Array ? new TextDecoder('latin1').decode(v) : v))
      )
    }
    db.close()
    return out.join('\n')
  })
// Changes stored entries behind the back of the app. Without a change, the entry is removed.
const tamper = (p, store, id, flip = true) =>
  p.evaluate(
    async ([store, id, flip]) => {
      const db = await new Promise((done) => {
        indexedDB.open('pmo-suite-v1').onsuccess = (e) => done(e.target.result)
      })
      const tx = db.transaction(store, 'readwrite'),
        rows = tx.objectStore(store)
      if (flip)
        rows.get(id).onsuccess = ({ target: { result } }) => {
          result.box[result.box.length >> 1] ^= 1
          rows.put(result)
        }
      else rows.delete(id)
      await new Promise((done) => (tx.oncomplete = done))
      db.close()
    },
    [store, id, flip]
  )
const locked = (p) => p.locator('#unlock').waitFor()
const enter = async (p, text) => {
  await p.locator('#unlock [name=secret]').fill(text)
  await p.locator('button[form=unlock]').click()
}
const fill = async (p, text) => {
  await type(p, 'first', text)
  await type(p, 'second', text)
}
const setUp = async (p, first, second = first) => {
  await type(p, 'first', first)
  await type(p, 'second', second)
  await dialog(p).locator('[name=sure]').check()
  await select(p, 'protect', false)
}
const area = async (p, name) => {
  await click(p, 'areas')
  await type(p, 'area', name)
  await select(p, 'areaForm')
  return p.evaluate(() => JSON.parse(localStorage.getItem('pmo-suite:area')))
}
const project = async (p, title) => {
  await go(p, 'projects')
  await click(getMain(p), 'new', 'projects:')
  await type(p, 'title', title)
  await select(p)
}
const view = async (p, name) => {
  await go(p, 'home')
  await click(getMain(p), 'custom')
  await type(p, 'saveAs', name)
  await select(p, 'display')
}
// Lässt den Dialog mit den eigenen Ansichten offen.
const views = async (p) => {
  await go(p, 'home')
  await click(getMain(p), 'custom')
  await p.locator('#display').waitFor()
  return p.locator('#myDashboards')
}
const viewNames = async (p) => {
  const names = await (await views(p)).locator('.list-item strong').allInnerTexts()
  await close(p)
  return names.sort()
}
const looseViews = (p) =>
  p.evaluate(() => Object.keys(localStorage).filter((name) => name.includes('views:')))
const spareOf = (p) => dialog(p).locator('#spare').innerText()
// Speichert den Ersatzschlüssel und bestätigt. Erst danach wird umgeschrieben.
const keepSpare = async (p, wait = true) => {
  const spare = await spareOf(p)
  await readDownload(p, () => click(dialog(p), 'spareFile'))
  await select(p, 'protect', wait)
  return spare
}
const protect = async (p) => {
  await go(p, 'settings')
  await click(getMain(p), 'protect')
  await setUp(p, password)
  return keepSpare(p)
}
const change = async (p, from, to) => {
  await go(p, 'settings')
  await click(getMain(p), 'protectChange')
  await type(p, 'current', from)
  await fill(p, to)
  await select(p, 'protect', false)
}
const unlocked = async (p, text) => {
  await enter(p, text)
  await p.locator('#main .heading h1').waitFor()
}
const list = async (p) => {
  await click(p, 'areas')
  await dialog(p).locator('.list-item').first().waitFor()
  return dialog(p).locator('.list-item')
}
// Hält die nächste Umstellung der Datenbank an, bis release aufgerufen wird. So liegt der Moment
// zwischen Vorbereitung und Umstellung fest und hängt nicht von der Geschwindigkeit ab.
const hold = (p) =>
  p.evaluate(() => {
    const open = IDBFactory.prototype.open
    window.reached = new Promise((reached) => {
      IDBFactory.prototype.open = function (name, version) {
        if (!version) return open.call(this, name)
        IDBFactory.prototype.open = open
        const stand = {}
        window.release = () => {
          const real = open.call(this, name, version)
          for (const event of ['onupgradeneeded', 'onblocked', 'onerror', 'onsuccess'])
            real[event] = (e) => stand[event]?.(e)
          for (const part of ['transaction', 'result', 'error'])
            Object.defineProperty(stand, part, { get: () => real[part] })
        }
        reached()
        return stand
      }
    })
  })
// Belegt die Datenbank, bis window.free aufgerufen wird, und schickt dann das Formular ab. Sein
// Speichern beginnt so noch und wird erst danach fertig.
const busy = (p, form) =>
  p.evaluate(async (form) => {
    const db = await new Promise((done) => {
      indexedDB.open('pmo-suite-v1').onsuccess = (e) => done(e.target.result)
    })
    const rows = db.transaction([...db.objectStoreNames], 'readwrite').objectStore('info')
    let free = false
    window.free = () => (free = true)
    const turn = () => (rows.count().onsuccess = () => (free ? db.close() : turn()))
    turn()
    document.querySelector(`button[form=${form}]`).click()
  }, form)
const reached = (p) => p.evaluate(() => window.reached)
const release = (p) => p.evaluate(() => window.release())
const fresh = 'Leuchtturm bei Ebbe 9'
const invalid = 'Der eben gezeigte Ersatzschlüssel gilt nicht'
// Sperrt das Fenster p aus dem Fenster other. Der Server antwortet p erst, wenn das Skript dort nichts
// mehr tut. Ein schneller lokaler Server verdeckt, dass es nach location.reload() weiterläuft.
// Solange die Antwort aussteht, erreicht Playwright die Seite in Chrome nicht. Was der Anwender dann
// noch anklickt, steht deshalb vorher in window.next.
async function lockSlowly(p, other, url) {
  const quiet = p.waitForEvent('console', { predicate: (m) => m.text().startsWith('Ruhe'), timeout: 30000 })
  await p.route(url, async (route) => {
    await quiet.catch(() => {})
    await route.continue()
  })
  await p.evaluate(() => {
    new BroadcastChannel('pmo-suite-v1:changes').onmessage = ({ data }) => {
      if (!data.lock) return
      setTimeout(() => {
        window.next?.()
        const timer = setInterval(() => {
          if (document.querySelector('#modalState')?.textContent) return
          clearInterval(timer)
          // Dauert die Rechnung länger, steht dort schon der Hinweis „Gesperrt“. Es zählen die Inhalte.
          const visible = document.querySelector('#frame')?.checkVisibility() ? ' und noch lesbar' : ''
          console.log((document.querySelector('#spare') ? 'Ruhe mit Ersatzschlüssel' : 'Ruhe') + visible)
        }, 50)
      }, 50)
    }
  })
  const lock = act(getMain(other), 'lock')
  const [message] = await Promise.all([quiet, lock.evaluate((button) => button.click())])
  await locked(p)
  await p.unroute(url)
  await locked(other)
  assert.doesNotMatch(message.text(), /lesbar/)
  return message.text()
}
// Schickt das Formular ab und sieht nach, solange die Rechnung läuft.
const lockedFields = async (p, form) =>
  assert.deepEqual(
    await p.evaluate(async (form) => {
      document.querySelector(`button[form=${form}]`).click()
      const state = document.querySelector('#modalState')
      for (let i = 0; i < 400 && !state.textContent; i++) await new Promise((done) => setTimeout(done, 1))
      const fields = [...document.querySelectorAll(`#${form} input, #${form} select`)]
      return [
        fields.length > 0,
        fields.filter((x) => !x.matches(':disabled')).length,
        document.activeElement.id,
      ]
    }, form),
    [true, 0, 'dialog']
  )
const focus = (p) =>
  p.evaluate(() => document.activeElement.name || document.activeElement.getAttribute('aria-label'))
// Eine Störung in diesem Browserfenster. Die App weicht dann auf den Notspeicher aus.
const withoutDatabase = (p) =>
  p.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('gesperrt', 'InvalidStateError')
    }
  })

export async function protection(kind, url) {
  await suite(kind, 'kennwortschutz', async ({ context, note, screenshot }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    assert.equal(await act(p, 'protectNo').count(), 0)
    await click(p, 'areas')
    await click(dialog(p), 'team')
    assert.equal(await focus(p), 'Fenster schließen')
    await close(p)
    await click(p, 'areas')
    await type(p, 'area', secret + ' Bereich')
    await select(p, 'areaForm')
    await expectText(p.locator('#notice'), 'mit einem Kennwort verschlüsseln')
    note('Demo ohne Rückfrage, eigener Bereich mit Frage')
    for (const title of [secret + ' A', secret + ' B']) {
      await go(p, 'projects')
      await click(getMain(p), 'new', 'projects:')
      await type(p, 'title', title)
      await select(p)
    }
    await go(p, 'home')
    await click(getMain(p), 'custom')
    await type(p, 'saveAs', secret + ' Ansicht')
    await select(p, 'display')
    await go(p, 'tasks')
    const open = await stored(p)
    for (const word of [' Bereich', ' A', ' B', ' Ansicht']) assert.ok(open.includes(secret + word), word)
    const before = await backup(p)
    const other = await ctx.newPage()
    await start(other, url)
    await p.bringToFront()

    await click(p, 'protect')
    assert.equal(await focus(p), 'first')
    await expectText(dialog(p), 'Schließe vorher alle anderen Fenster')
    await setUp(p, 'zu kurz')
    await expectText(p.locator('#modalError'), '12 Zeichen')
    await setUp(p, password, password + 'x')
    await expectText(p.locator('#modalError'), 'stimmen nicht überein')
    assert.ok((await stored(p)).includes(secret))
    const readable = await stored(p)
    await setUp(p, password)
    const dropped = await spareOf(p)
    await expectText(dialog(p), 'Noch ist nichts geändert')
    assert.equal(await stored(p), readable)
    await p.keyboard.press('Escape')
    await closed(p)
    await expectText(p.locator('#toast'), invalid)
    assert.equal(await stored(p), readable)
    note('Vor der Bestätigung ist nichts geändert, Abbrechen meldet den ungültigen Ersatzschlüssel')
    await click(p, 'protect')
    await setUp(p, password)
    const spare = await spareOf(p)
    assert.match(spare, /^([0-9a-f]{8}-){7}[0-9a-f]{8}$/)
    assert.notEqual(spare, dropped)
    await screenshot(p, 'ersatzschluessel')
    // Der zweite Tipp eines Doppeltipps darf hier noch nichts bestätigen.
    const resting = await p.evaluate(() => {
      document.querySelector('button[form=protect]').click()
      return document.querySelector('#choice [data-ok]').disabled
    })
    assert.equal(resting, true)
    await expectText(p.locator('#choice'), 'Ohne Ersatzschlüssel fortfahren')
    await ok(p, false)
    assert.equal(await stored(p), readable)
    const file = await readDownload(p, () => click(dialog(p), 'spareFile'))
    assert.ok(file.bytes.toString().includes(spare))
    await select(p, 'protect')
    await expectText(p.locator('#toast'), 'Deine Daten sind jetzt verschlüsselt')
    const focused = () => p.evaluate(() => [document.activeElement.id, getSelection().rangeCount])
    assert.equal((await focused())[0], 'main')
    const closedStore = await stored(p)
    assert.ok(!closedStore.includes('Zeppelin') && !closedStore.includes(spare))
    assert.deepEqual(await backup(p), before)
    note('Alle Speicher ohne Klartext, Inhalt unverändert')

    await other.bringToFront()
    await expectText(other.locator('#notice'), 'lade diese Seite neu')
    await go(other, 'projects')
    await click(getMain(other), 'new', 'projects:')
    await type(other, 'title', 'Aus altem Fenster')
    await select(other, 'record', false)
    await expectText(other.locator('#modalError'), 'lade diese Seite neu')
    await click(other, 'close')
    await ok(other)
    await go(other, 'home')
    await click(getMain(other), 'custom')
    await expectText(other.locator('#toast'), 'lade diese Seite neu')
    await go(other, 'settings')
    await click(getMain(other), 'protect')
    await setUp(other, 'Kennwort des alten Fensters')
    await keepSpare(other, false)
    await expectText(other.locator('#modalError'), 'lade diese Seite neu')
    await expectText(other.locator('#modalError'), invalid)
    await other.close()
    assert.equal(await stored(p), closedStore)
    note('Zweites offenes Fenster schreibt nichts mehr und meldet keinen falschen Erfolg')

    await go(p, 'projects')
    assert.equal(await p.title(), 'PMO Suite')
    await click(getMain(p), 'new', 'projects:')
    assert.equal(await dialog(p).locator('#record').getAttribute('autocomplete'), 'off')
    // Felder außerhalb von Formularen merkt sich der Browser sonst im Klartext in seiner Sitzungsdatei.
    // Bei textarea und select übergeht Firefox 162 die Angabe am Formular.
    const remembered = () =>
      p.evaluate(() =>
        [...document.querySelectorAll('input,textarea,select')]
          .filter(
            (x) =>
              !(x.form && x.matches('input')) &&
              !['file', 'checkbox', 'radio'].includes(x.type) &&
              x.autocomplete !== 'off'
          )
          .map((x) => x.outerHTML)
      )
    assert.ok(await dialog(p).locator('textarea').count())
    assert.deepEqual(await remembered(), [])
    await close(p)
    await click(p, 'search')
    assert.equal(await p.locator('#searchBox').count(), 1)
    assert.deepEqual(await remembered(), [])
    await close(p)
    await click(getMain(p), 'new', 'projects:')
    await type(p, 'title', secret + ' C')
    await expectText(dialog(p).locator('.form-state'), 'Entwurf im Browser gesichert')
    assert.ok(!(await stored(p)).includes('Zeppelin'))
    await p.reload()
    await expectText(getMain(p), 'Arbeitsbereiche entsperren')
    assert.ok(!(await p.locator('body').innerText()).includes('Zeppelin'))
    await expectText(getMain(p), 'gilt das neue Kennwort oder noch das bisherige')
    await screenshot(p, 'gesperrt')
    await enter(p, 'falsches Kennwort')
    await expectText(p.locator('#unlockState'), 'stimmt nicht')
    await enter(p, password)
    await expectText(dialog(p), 'Ungespeicherte Entwürfe')
    await click(dialog(p), 'resume', '0')
    await select(p)
    note('Entwurf nach dem Entsperren wiederhergestellt')
    await go(p, 'settings')
    await click(getMain(p), 'copies')
    await expectText(dialog(p), 'v' + before.rev)
    await close(p)
    await go(p, 'home')
    await click(getMain(p), 'custom')
    await expectText(dialog(p), secret + ' Ansicht')
    await close(p)
    assert.ok(!(await stored(p)).includes('Zeppelin'))

    await go(p, 'settings')
    await click(getMain(p), 'protectChange')
    assert.equal(await focus(p), 'current')
    const late = await ctx.newPage()
    await late.goto(url)
    await locked(late)
    await p.bringToFront()
    await type(p, 'current', 'falsches Kennwort')
    await fill(p, fresh)
    await lockedFields(p, 'protect')
    await expectText(p.locator('#modalError'), 'bisherige Kennwort stimmt nicht')
    await type(p, 'current', password)
    await select(p, 'protect', false)
    const renewed = await keepSpare(p)
    assert.notEqual(renewed, spare)
    await late.bringToFront()
    await Promise.all([late.waitForEvent('load'), enter(late, password)])
    await locked(late)
    for (const old of [password, spare]) {
      await enter(late, old)
      await expectText(late.locator('#unlockState'), 'stimmt nicht')
    }
    await enter(late, renewed)
    await late.locator('#main .heading h1').waitFor()
    note('Kennwortwechsel macht altes Kennwort und alten Ersatzschlüssel ungültig')
    await go(late, 'settings')
    await click(getMain(late), 'lock')
    await locked(late)
    // WebKit offers no channel between windows of a local file.
    if (kind === 'webkit' && url.startsWith('file:')) await click(p, 'lock')
    await locked(p)
    await late.close()
    await enter(p, fresh)
    await p.locator('#main .heading h1').waitFor()
    // Eine übrig gebliebene Einfügemarke hielte in Firefox die Tabulatortaste unter der Kopfzeile fest.
    assert.deepEqual(await focused(), ['main', 0])
    note('Sperren gilt für alle offenen Fenster')

    // A failing record has to leave everything encrypted and readable.
    const full = () =>
      p.evaluate(() => {
        const put = IDBObjectStore.prototype.put
        let n = 0
        IDBObjectStore.prototype.put = function (...values) {
          if (this.transaction.mode === 'versionchange' && ++n === 3)
            throw new DOMException('voll', 'QuotaExceededError')
          return put.apply(this, values)
        }
        window.restorePut = () => (IDBObjectStore.prototype.put = put)
      })
    const settled = await stored(p)
    await full()
    await change(p, fresh, password)
    await keepSpare(p, false)
    await expectText(p.locator('#modalError'), 'voll')
    await expectText(p.locator('#modalError'), invalid + '. Es bleibt beim bisherigen Kennwort')
    await p.evaluate(() => window.restorePut())
    await close(p)
    await expectText(p.locator('#toast'), invalid + '. Es bleibt beim bisherigen Kennwort')
    assert.equal(await stored(p), settled)
    note('Scheitert der Kennwortwechsel, gilt laut Meldung der bisherige Ersatzschlüssel')
    await full()
    await click(getMain(p), 'protectOff')
    await expectText(dialog(p), 'Ältere Fassungen dieser App können sie trotzdem nicht öffnen')
    await type(p, 'current', fresh)
    await select(p, 'protect', false)
    await expectText(p.locator('#modalError'), 'voll')
    await p.evaluate(() => window.restorePut())
    await close(p)
    assert.ok(!(await stored(p)).includes('Zeppelin'))
    const last = await backup(p)
    assert.equal(last.projects.filter((x) => x.title.startsWith(secret)).length, 3)
    assert.ok(row(last, 'projects', before.projects[0].id))
    note('Abbruch beim Umschreiben lässt den Stand unverändert')

    await go(p, 'settings')
    await click(getMain(p), 'protectOff')
    await type(p, 'current', renewed)
    await hold(p)
    await lockedFields(p, 'protect')
    await reached(p)
    await p.keyboard.press(kind === 'webkit' ? 'Alt+Tab' : 'Tab')
    assert.equal(await focus(p), 'Fenster schließen')
    await release(p)
    await closed(p)
    note('Felder während der Rechnung gesperrt, Schließen bleibt mit der Tabulatortaste erreichbar')
    await expectText(p.locator('#toast'), 'aufgehoben')
    await reload(p)
    assert.ok((await stored(p)).includes(secret + ' C'))
    assert.deepEqual(await backup(p), last)
    await expectText(await views(p), secret + ' Ansicht')
    assert.deepEqual(await looseViews(p), [])
    await close(p)
    assert.equal(await act(p, 'protectNo').count(), 0)
    note('Schutz aufgehoben, Bestand vollständig, keine erneute Frage')
  })
}

export async function incidents(kind, url) {
  await suite(kind, 'kennwortschutz-stoerfaelle', async ({ context, note }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    const demo = await p.evaluate(() => JSON.parse(localStorage.getItem('pmo-suite:area')))
    await click(p, 'areas')
    await type(p, 'area', secret)
    await select(p, 'areaForm')
    await go(p, 'projects')
    await click(getMain(p), 'new', 'projects:')
    await type(p, 'title', secret + ' A')
    await select(p)
    const before = await backup(p)
    await protect(p)

    // What a session without IndexedDB, or an older version of the app, leaves behind.
    await p.evaluate((area) => localStorage.setItem('pmo-suite:store', JSON.stringify([area])), {
      ...before,
      name: secret + ' Notspeicher',
    })
    await tamper(p, 'info', before.id)
    await tamper(p, 'info', demo)
    await tamper(p, 'areas', demo)
    await p.evaluate((id) => localStorage.setItem('pmo-suite:area', JSON.stringify(id)), demo)
    await p.reload()
    await enter(p, password)
    await p.locator('#main .heading h1').waitFor()
    await expectText(p.locator('#toast'), 'Notspeicher übernommen')
    assert.ok(!(await stored(p)).includes('Zeppelin'))
    await click(p, 'areas')
    await dialog(p).locator('.list-item').first().waitFor()
    const names = await dialog(p).locator('.list-item strong').allInnerTexts()
    assert.deepEqual(
      names.sort(),
      ['Beschädigter Bereich', secret, secret + ' Notspeicher · übernommen'].sort()
    )
    await close(p)
    note('Notspeicher verschlüsselt übernommen, beschädigter Bereich sperrt die übrigen nicht aus')

    await go(p, 'settings')
    await click(getMain(p), 'protectOff')
    await type(p, 'current', password)
    await select(p, 'protect', false)
    await expectText(p.locator('#choice'), 'Ein Eintrag lässt sich nicht mehr entschlüsseln')
    await ok(p, false)
    await expectText(p.locator('#modalError'), 'Es wurde nichts geändert')
    assert.ok(!(await stored(p)).includes('Zeppelin'))
    await select(p, 'protect', false)
    await ok(p)
    await expectText(p.locator('#toast'), 'aufgehoben')
    await click(p, 'areas')
    await dialog(p).locator('.list-item').first().waitFor()
    assert.equal(await dialog(p).locator('.list-item').count(), 2)
    await dialog(p)
      .locator('.list-item')
      .filter({ hasNotText: 'übernommen' })
      .locator('button')
      .first()
      .click()
    await closed(p)
    assert.deepEqual(await backup(p), before)
    note('Beschädigter Eintrag nur nach Rückfrage entfernt, Rest vollständig')

    await protect(p)
    const sealed = await stored(p)
    const blind = await ctx.newPage()
    await withoutDatabase(blind)
    await blind.goto(url)
    await expectText(getMain(blind), 'lassen sich gerade nicht öffnen')
    await blind.close()
    assert.equal(await stored(p), sealed)
    note('Ohne IndexedDB entsteht kein lesbarer Ersatzbestand')

    await tamper(p, 'schutz', 'kopf', false)
    const lost = await stored(p)
    await p.reload()
    await expectText(getMain(p), 'Der Schlüssel zu den verschlüsselten Daten fehlt')
    assert.equal(await stored(p), lost)
    await click(p, 'startOver')
    await ok(p, false)
    assert.equal(await stored(p), lost)
    await click(p, 'startOver')
    await ok(p)
    await p.locator('#main .heading h1').waitFor()
    assert.match(await p.title(), /Übersicht/)
    note('Fehlender Schlüssel überschreibt nichts, Neubeginn nur nach Rückfrage')
  })
}

// Eigene Ansichten überstehen eine Umstellung, während ein zweites Fenster startet oder entsperrt.
export async function viewsMove(kind, url) {
  await suite(kind, 'kennwortschutz-ansichten', async ({ context, note }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    const id = await area(p, secret)
    await view(p, 'Montagsrunde')
    await view(p, 'Vorstand')
    const shape = () =>
      p.evaluate(
        () =>
          new Promise((done) => {
            indexedDB.open('pmo-suite-v1').onsuccess = ({ target: { result: db } }) => {
              done([db.version, ...db.objectStoreNames])
              db.close()
            }
          })
      )
    assert.deepEqual(await shape(), [1, 'areas', 'copies', 'drafts', 'info'])
    assert.deepEqual(await looseViews(p), ['pmo-suite:views:' + id])
    assert.equal(await p.evaluate(() => localStorage.getItem('pmo-suite:protected')), null)
    note('Ohne Kennwort bleibt die Ablage wie bisher')

    const other = await ctx.newPage()
    await p.bringToFront()
    await go(p, 'settings')
    await click(getMain(p), 'protect')
    await setUp(p, password)
    await hold(p)
    await keepSpare(p, false)
    await reached(p)
    await start(other, url)
    await release(p)
    await closed(p)
    assert.deepEqual(await viewNames(p), ['Montagsrunde', 'Vorstand'])
    assert.deepEqual(await looseViews(p), [])
    assert.ok(!(await stored(p)).includes('Montagsrunde'))
    note('Zweites Fenster startet beim Einrichten, Ansichten vollständig und verschlüsselt')

    await other.reload()
    await locked(other)
    await p.bringToFront()
    await change(p, password, fresh)
    await hold(p)
    await keepSpare(p, false)
    await reached(p)
    // Ein zweites Escape schließt einen Dialog im Browser, auch wenn die Seite das erste abgelehnt hat.
    for (let i = 0; i < 4; i++) {
      await p.keyboard.press('Escape')
      await p.waitForTimeout(120)
    }
    assert.ok(await dialog(p).isVisible())
    await expectText(p.locator('#modalState'), 'Daten werden neu verschlüsselt')
    note('Mehrmals Escape lässt den Dialog offen, solange umgeschrieben wird')
    await unlocked(other, password)
    await release(p)
    await closed(p)
    await expectText(p.locator('#toast'), 'Ab jetzt gelten dein neues Kennwort')
    await p.reload()
    await unlocked(p, fresh)
    assert.deepEqual(await viewNames(p), ['Montagsrunde', 'Vorstand'])
    note('Zweites Fenster entsperrt beim Kennwortwechsel, Ansichten vollständig')

    // Ein Fenster der früheren Fassung schreibt weiter in localStorage. Ein Absturz kann zudem
    // bereits übernommene Einträge dort stehen lassen.
    const known = await p.evaluate(() => {
      window.entry = (name) => ({ id: 'view_' + name.padEnd(32, '0'), name, portfolio: '', display: {} })
      return [window.entry('spaet'), window.entry('spaeter')]
    })
    const leave = (items, area = id) =>
      p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), ['pmo-suite:views:' + area, items])
    for (const items of [known.slice(0, 1), known]) {
      await leave(items)
      await p.reload()
      await unlocked(p, fresh)
      assert.deepEqual(await looseViews(p), [])
    }
    assert.deepEqual(await viewNames(p), ['Montagsrunde', 'Vorstand', 'spaet', 'spaeter'])
    assert.ok(!(await stored(p)).includes('spaeter'))
    note('Reste eines alten Fensters einmal übernommen und dort gelöscht')

    // Zwei Fenster speichern je eine Ansicht. Keine überschreibt die andere.
    await other.goto(url)
    await locked(other)
    await unlocked(other, fresh)
    await Promise.all([view(p, 'Links'), view(other, 'Rechts')])
    assert.equal((await viewNames(p)).length, 6)
    await change(other, fresh, password)
    await hold(other)
    await keepSpare(other, false)
    await reached(other)
    await go(p, 'settings')
    await click(getMain(p), 'protectOff')
    await type(p, 'current', fresh)
    await select(p, 'protect')
    await release(other)
    await expectText(other.locator('#modalError'), invalid)
    // Erst die nächste Abfrage des Stands zeigt den Hinweis auch auf der Seite dahinter.
    await other.locator('#notice').getByText('lade diese Seite neu').waitFor({ state: 'attached' })
    await expectText(other.locator('#modalError'), invalid)
    await other.close()
    note('War ein anderes Fenster schneller, bleibt der Satz zum ungültigen Ersatzschlüssel stehen')
    await reload(p)
    assert.equal((await viewNames(p)).length, 6)
    assert.deepEqual(await looseViews(p), [])
    const second = await area(p, 'Zweiter Bereich')
    await list(p)
    await click(dialog(p), 'erase', id)
    await ok(p)
    await expectText(p.locator('#toast'), 'Bereich gelöscht')
    assert.ok(!(await stored(p)).includes('Montagsrunde'))
    await close(p)
    note('Nach dem Aufheben bleiben die Ansichten in der Datenbank und gehen mit ihrem Bereich')

    await view(p, 'Quartal')
    await protect(p)
    await tamper(p, 'views', second)
    const damaged = await stored(p)
    await expectText(await views(p), 'sind beschädigt')
    await type(p, 'saveAs', 'Vorstand')
    await select(p, 'display', false)
    await expectText(p.locator('#modalError'), 'beschädigt')
    await close(p)
    assert.equal(await stored(p), damaged)
    await leave(known.slice(0, 1), second)
    await p.reload()
    await unlocked(p, password)
    await expectText(p.locator('#notice'), 'noch lesbare Daten')
    await change(p, password, fresh)
    const spare = await keepSpare(p, false)
    await expectText(p.locator('#choice'), 'Ein Eintrag lässt sich nicht mehr entschlüsseln')
    await ok(p)
    await closed(p)
    assert.deepEqual(await viewNames(p), ['spaet'])
    assert.deepEqual(await looseViews(p), [])
    note('Beschädigte Ansichten gemeldet, nicht überschrieben und nur nach Rückfrage entfernt')

    await tamper(p, 'views', second)
    await leave(known.slice(1), second)
    await p.reload()
    await unlocked(p, spare)
    note('Der vor der Rückfrage gezeigte Ersatzschlüssel gilt')
    const hint = p.locator('#notice').getByText('noch lesbare Daten')
    await hint.waitFor()
    await area(p, 'Dritter Bereich')
    assert.equal(await hint.count(), 1)
    await list(p)
    await click(dialog(p), 'erase', second)
    await ok(p)
    await expectText(p.locator('#toast'), 'Bereich gelöscht')
    assert.deepEqual(await looseViews(p), [])
    assert.equal(await hint.count(), 0)
    note('Der Hinweis auf Reste verschwindet mit dem Bereich, zu dem sie gehören')
  })
}
// Eine andere Seite desselben Ursprungs hat localStorage bis auf das letzte Zeichen gefüllt.
export async function fullStorage(kind, url) {
  await suite(kind, 'kennwortschutz-voller-speicher', async ({ context, note }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    const stuff = () =>
      p.evaluate(() => {
        let n = 0
        for (let size = 1e6; size >= 1; size = Math.floor(size / 2))
          for (;;)
            try {
              localStorage.setItem('andere-app' + n++, 'x'.repeat(size))
            } catch {
              break
            }
      })
    await start(p, url)
    await area(p, secret)
    for (const name of ['Montagsrunde', 'Vorstand']) await view(p, name)
    await stuff()
    await protect(p)
    assert.deepEqual(await looseViews(p), [])
    assert.deepEqual(await viewNames(p), ['Montagsrunde', 'Vorstand'])
    assert.equal(await p.evaluate(() => localStorage.getItem('pmo-suite:protected')), 'true')
    note('Einrichten gelingt bei vollem localStorage')
    await stuff()
    for (let i = 0; i < 3; i++) {
      await p.reload()
      await locked(p)
      await unlocked(p, password)
      await stuff()
    }
    await view(p, 'Quartal')
    assert.deepEqual(await viewNames(p), ['Montagsrunde', 'Quartal', 'Vorstand'])
    note('Dreimal entsperrt und eine Ansicht gespeichert')
  })
}
// Sperren und Eingaben in einem Fenster, das eine Umstellung verpasst hat.
export async function oldWindow(kind, url) {
  // WebKit offers no channel between windows of a local file.
  const channel = !(kind === 'webkit' && url.startsWith('file:'))
  await suite(kind, 'kennwortschutz-altes-fenster', async ({ context, note }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    await area(p, secret)
    const other = await ctx.newPage()
    await start(other, url)
    // Im Hintergrund fragt ein Fenster den Stand nicht ab. Es muss trotzdem selbst merken, was gilt.
    const [blind, idle] = [await ctx.newPage(), await ctx.newPage()]
    for (const page of [blind, idle]) {
      await withoutDatabase(page)
      await page.addInitScript(() => (window.setInterval = () => 0))
      await start(page, url)
    }
    // Hier lässt sich localStorage lesen, aber nicht beschreiben. Alles bleibt im Arbeitsspeicher.
    const memory = await ctx.newPage()
    await withoutDatabase(memory)
    await memory.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('voll', 'QuotaExceededError')
      }
    })
    await start(memory, url)
    await expectText(memory.locator('#notice'), 'bleiben nur in diesem Tab')
    await click(memory, 'areas')
    await type(memory, 'area', 'Demokunde 01')
    await select(memory, 'areaForm')
    await click(getMain(blind), 'custom')
    await type(blind, 'saveAs', secret + ' Ansicht')
    await p.bringToFront()
    await protect(p)
    await select(blind, 'display', false)
    await expectText(blind.locator('#modalError'), 'lade diese Seite neu')
    await close(blind)
    await go(blind, 'projects')
    await click(getMain(blind), 'new', 'projects:')
    await type(blind, 'title', secret + ' Notspeicher')
    await select(blind, 'record', false)
    await expectText(blind.locator('#modalError'), 'lade diese Seite neu')
    assert.ok(!(await stored(p)).includes('Zeppelin'))
    note('Ein Fenster im Notspeicher schreibt nach dem Einrichten nichts mehr')
    if (channel) {
      await expectText(other.locator('body'), 'Zeppelin')
      await click(getMain(memory), 'custom')
      await expectText(memory.locator('#toast'), 'lade diese Seite neu')
      await go(p, 'settings')
      await click(getMain(p), 'lock')
      await locked(p)
      await locked(other)
      for (const page of [blind, idle]) await expectText(getMain(page), 'lassen sich gerade nicht öffnen')
      assert.ok(!(await other.locator('body').innerText()).includes('Zeppelin'))
      note('Sperren erreicht auch ein Fenster von vor dem Einrichten')
      await project(memory, 'Demoprojekt danach')
      const kept = await backup(memory)
      assert.equal(kept.name, 'Demokunde 01')
      assert.equal(kept.projects.length, 1)
      note('Ein Fenster im Arbeitsspeicher behält beim Sperren seine Eingaben')
      await unlocked(p, password)
    } else {
      await other.reload()
      note('Ohne Kanal zwischen den Fenstern sperrt erst das Neuladen')
    }
    await locked(other)
    await unlocked(other, password)
  })
}
// Nach dem Sperren aus einem anderen Fenster läuft das Skript weiter, bis der Server antwortet.
export async function slowLock(kind, url) {
  // WebKit offers no channel between windows of a local file.
  if (kind === 'webkit' && url.startsWith('file:')) return
  await suite(kind, 'kennwortschutz-sperren-bei-traegem-server', async ({ context, note }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    await area(p, secret)
    const spare = await protect(p)
    const other = await ctx.newPage()
    await other.goto(url)
    await locked(other)
    await unlocked(other, password)
    const before = await stored(other)
    const lock = async (held) => {
      const text = await lockSlowly(p, other, url)
      assert.equal(await stored(p), before)
      await unlocked(p, spare)
      if (held) await other.reload()
      await unlocked(other, password)
      await go(other, 'settings')
      return text
    }
    await go(other, 'settings')
    await change(p, password, fresh)
    assert.equal(await lock(), 'Ruhe')
    note('Sperren während der Rechnung, bisheriges Kennwort und bisheriger Ersatzschlüssel gelten')
    await change(p, password, fresh)
    await spareOf(p)
    await readDownload(p, () => click(dialog(p), 'spareFile'))
    await p.evaluate(() => (window.next = () => document.querySelector('button[form=protect]').click()))
    await lock()
    note('Bestätigen nach dem Sperren schreibt nichts um')
    await change(p, password, fresh)
    await spareOf(p)
    await hold(p)
    await keepSpare(p, false)
    await reached(p)
    await p.evaluate(() => (window.next = window.release))
    // Hier verlangt p die Umstellung erst nach dem Sperren. Das trennt auch den neuen Sperrbildschirm.
    await lock(true)
    note('Sperren unmittelbar vor dem Umschreiben kommt noch rechtzeitig')
    await go(p, 'settings')
    await click(getMain(p), 'protectOff')
    await type(p, 'current', password)
    await select(p, 'protect', false)
    await lock()
    note('Sperren während der Prüfung hebt den Schutz nicht auf')
    await change(p, password, fresh)
    await spareOf(p)
    const questions = []
    p.on('dialog', (d) => {
      questions.push(d.type())
      d.accept()
    })
    await dialog(p).locator('#spare').click()
    await p.reload()
    await unlocked(p, spare)
    assert.equal(await stored(p), before)
    assert.deepEqual(questions, [])
    note('Neuladen vor der Bestätigung fragt nicht nach und ändert nichts')
  })
}
export async function lateInput(kind, url) {
  const channel = !(kind === 'webkit' && url.startsWith('file:'))
  await suite(kind, 'kennwortschutz-offene-eingabe', async ({ context, note }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    await area(p, secret)
    await protect(p)
    const other = await ctx.newPage()
    await other.goto(url)
    await locked(other)
    await unlocked(other, password)
    const asks = () =>
      other.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
    await go(other, 'projects')
    await click(getMain(other), 'new', 'projects:')
    await type(other, 'title', secret + ' offen')
    const state = dialog(other).locator('.form-state')
    await expectText(state, 'Entwurf im Browser gesichert')
    assert.equal(await asks(), false)
    // WebKit verwirft beim Neuladen, was in den letzten 0,2 Sekunden getippt wurde.
    if (kind !== 'webkit') {
      await go(p, 'settings')
      await type(other, 'title', secret + ' eben getippt')
      await act(getMain(p), 'lock').evaluate((button) => button.click())
      for (const page of [p, other]) {
        await locked(page)
        await unlocked(page, password)
      }
      await expectText(dialog(p), secret + ' eben getippt')
      await close(p)
      await expectText(dialog(other), secret + ' eben getippt')
      await click(dialog(other), 'resume', '0')
      note('Sperren aus einem anderen Fenster behält die letzte Eingabe')
    }
    await p.bringToFront()
    await change(p, password, fresh)
    await keepSpare(p)
    await other.bringToFront()
    const advice = 'Kopiere ungespeicherten Text und lade diese Seite neu.'
    await expectText(other.locator('#modalError'), advice)
    await type(other, 'title', secret + ' offen und danach getippt')
    await expectText(state, advice)
    assert.equal(await asks(), true)
    note('Hinweis im offenen Formular und Warnung vor dem Verlassen')
    if (channel) {
      const questions = []
      other.on('dialog', (d) => {
        questions.push(d.type())
        d.accept()
      })
      await go(p, 'settings')
      await click(getMain(p), 'lock')
      await locked(other)
      assert.deepEqual(questions, [])
      note('Sperren wartet nicht auf eine Rückfrage')
    }
  })
}
export async function damagedArea(kind, url) {
  await suite(kind, 'kennwortschutz-beschaedigter-bereich', async ({ context, note, screenshot }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    const demo = await p.evaluate(() => JSON.parse(localStorage.getItem('pmo-suite:area')))
    await view(p, secret + ' Demo')
    const first = await area(p, secret)
    for (const letter of ['A', 'B', 'C']) await project(p, secret + ' ' + letter)
    const whole = await backup(p)
    await protect(p)
    await go(p, 'projects')
    await click(getMain(p), 'new', 'projects:')
    await type(p, 'title', secret + ' Entwurf')
    await expectText(dialog(p).locator('.form-state'), 'Entwurf im Browser gesichert')

    // Beide Bereiche sind beschädigt. Nur der eigene hat frühere Stände.
    await tamper(p, 'areas', first)
    await tamper(p, 'areas', demo)
    await p.reload()
    await unlocked(p, password)
    await expectText(p.locator('#notice'), '2 Arbeitsbereiche sind beschädigt')
    assert.equal((await backup(p)).projects.length, whole.projects.length - 1)
    assert.equal(await (await list(p)).filter({ hasText: 'Beschädigt, nicht lesbar' }).count(), 2)
    await screenshot(p, 'liste')
    assert.equal(await act(dialog(p), 'switchArea', first).count(), 0)
    await close(p)
    note('Beschädigte Bereiche beim Start gemeldet und in der Liste gekennzeichnet')

    await change(p, password, fresh)
    await keepSpare(p, false)
    const ask = p.locator('#choice')
    await expectText(ask, 'Ein beschädigter Bereich wird durch den neuesten lesbaren früheren Stand ersetzt')
    await expectText(ask, 'Ein Bereich hat keinen lesbaren früheren Stand')
    await screenshot(p, 'frage')
    await ok(p)
    await closed(p)
    assert.equal(await p.locator('#notice').getByText('beschädigt').count(), 0)
    assert.equal(await (await list(p)).count(), 2)
    await click(dialog(p), 'switchArea', first)
    await closed(p)
    const back = await backup(p)
    assert.equal(back.id, first)
    assert.deepEqual(
      back.projects.map((x) => x.title),
      whole.projects.map((x) => x.title).filter((x) => !x.endsWith(' C'))
    )
    await click(getMain(p), 'copies')
    await expectText(dialog(p), 'v' + (whole.rev - 2))
    assert.equal(await act(dialog(p), 'recover').count(), whole.rev - 1)
    await close(p)
    await click(getMain(p), 'drafts')
    await expectText(dialog(p), secret + ' Entwurf')
    await close(p)
    const rows = await p.evaluate(
      (id) =>
        new Promise((done) => {
          indexedDB.open('pmo-suite-v1').onsuccess = ({ target: { result: db } }) => {
            const names = ['areas', 'info', 'copies', 'drafts', 'views'],
              tx = db.transaction(names),
              found = []
            for (const name of names)
              tx.objectStore(name).getAllKeys().onsuccess = (e) =>
                found.push(...e.target.result.filter((k) => k.startsWith(id)).map((k) => name + ' ' + k))
            tx.oncomplete = () => {
              db.close()
              done(found)
            }
          }
        }),
      demo
    )
    assert.deepEqual(rows, [])
    note('Früherer Stand eingesetzt, Entwurf erhalten, vom verlorenen Bereich bleibt nichts liegen')
  })
}
// Eingaben aus dem Notspeicher und das endgültige Löschen, beides mit mehreren Fenstern.
export async function severalWindows(kind, url) {
  await suite(kind, 'kennwortschutz-mehrere-fenster', async ({ context, note, screenshot }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    await area(p, secret)
    const own = await backup(p)
    const leave = (id) =>
      p.evaluate(
        ([area, view]) => {
          localStorage.setItem('pmo-suite:store', JSON.stringify([area]))
          localStorage.setItem('pmo-suite:views:' + area.id, JSON.stringify([view]))
        },
        [
          { ...own, id, name: 'Notbereich' },
          { id: 'view_' + '7'.repeat(32), name: 'Notansicht', portfolio: '', display: {} },
        ]
      )
    await leave(own.id.replace(/.{4}$/, 'aaaa'))
    const before = await p.evaluate(() => JSON.stringify(localStorage))
    await reload(p)
    assert.equal(await p.evaluate(() => JSON.stringify(localStorage)), before)
    note('Ohne Kennwort bleibt der Notspeicher unberührt')
    await protect(p)
    assert.ok(!/Notbereich|Notansicht|Zeppelin/.test(await stored(p)))
    await leave(own.id.replace(/.{4}$/, 'bbbb'))
    const tight = await ctx.newPage()
    await tight.addInitScript(() => {
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('voll', 'QuotaExceededError')
      }
    })
    await tight.goto(url)
    await locked(tight)
    await unlocked(tight, password)
    await expectText(tight.locator('#notice'), 'noch lesbare Daten')
    await tight.close()
    assert.match(
      await p.evaluate(() => JSON.stringify(localStorage)),
      /Notbereich.*Notansicht|Notansicht.*Notbereich/
    )
    note('Fehlt der Platz, bleibt der Notspeicher stehen und wird gemeldet')
    const pages = [p, await ctx.newPage()]
    for (const page of pages) {
      await page.goto(url)
      await locked(page)
    }
    await Promise.all(pages.map((page) => unlocked(page, password)))
    const items = await list(p)
    assert.equal(await items.filter({ hasText: 'Notbereich · übernommen' }).count(), 2)
    await items.filter({ hasText: 'Notbereich · übernommen' }).locator('[data-act=switchArea]').last().click()
    await closed(p)
    assert.deepEqual(await viewNames(p), ['Notansicht'])
    assert.ok(!/Notbereich|Notansicht/.test(await stored(p)))
    await pages[1].close()
    note('Notspeicher samt Ansichten je einmal übernommen, auch bei zwei Fenstern zugleich')

    // Ein anderes Fenster speichert, kurz nachdem dieses mit dem Einarbeiten begonnen hat, und noch
    // einmal, während es schon in die Datenbank schreibt.
    const emergency = (name) => JSON.stringify([{ ...own, id: own.id.replace(/.{4}$/, 'dddd'), name }])
    const late = await ctx.newPage()
    await late.addInitScript(([first, second, third]) => {
      if (sessionStorage.once) return
      sessionStorage.once = 1
      const save = (text) => localStorage.setItem('pmo-suite:store', text),
        put = IDBObjectStore.prototype.put
      save(first)
      LockManager.prototype.request = (name, run) => {
        setTimeout(save, 40, second)
        return run()
      }
      IDBObjectStore.prototype.put = function (...values) {
        if (this.name === 'areas') save(third)
        return put.apply(this, values)
      }
    }, ['Zu früh', 'Rechtzeitig', 'Zuletzt'].map(emergency))
    await late.goto(url)
    await locked(late)
    await unlocked(late, password)
    await expectText(late.locator('#notice'), 'noch lesbare Daten')
    assert.equal(await late.evaluate(() => localStorage.getItem('pmo-suite:store')), emergency('Zuletzt'))
    await late.reload()
    await unlocked(late, password)
    const found = await (await list(late)).locator('strong').allInnerTexts()
    assert.ok(!found.includes('Zu früh · übernommen'))
    for (const name of ['Rechtzeitig', 'Zuletzt'])
      assert.equal(found.filter((x) => x === name + ' · übernommen').length, 1)
    assert.ok(!(await stored(late)).includes('Zuletzt'))
    await late.close()
    note('Was ein Fenster beim Einarbeiten noch in den Notspeicher schreibt, geht nicht verloren')

    await tamper(p, 'areas', own.id)
    await leave(own.id.replace(/.{4}$/, 'cccc'))
    const partial = await ctx.newPage()
    await partial.addInitScript(() => {
      const put = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function (...values) {
        if (this.name === 'views') throw new DOMException('voll', 'QuotaExceededError')
        return put.apply(this, values)
      }
    })
    await partial.goto(url)
    await locked(partial)
    await unlocked(partial, password)
    assert.equal(await partial.evaluate(() => localStorage.getItem('pmo-suite:store')), null)
    assert.equal((await looseViews(partial)).length, 1)
    note('Passen nur die Ansichten nicht, ist der Bereich trotzdem nur einmal übernommen')
    const hints = partial.locator('#notice')
    await expectText(hints, 'noch lesbare Daten')
    await expectText(hints, 'Ein Arbeitsbereich ist beschädigt')
    await screenshot(partial, 'hinweise')
    await list(partial)
    await click(dialog(partial), 'erase', own.id)
    await ok(partial)
    await expectText(partial.locator('#toast'), 'Bereich gelöscht')
    assert.equal(await hints.getByText('Arbeitsbereich ist beschädigt').count(), 0)
    await expectText(hints, 'noch lesbare Daten')
    await partial.close()
    note('Beide Hinweise zugleich, der zum beschädigten Bereich verschwindet mit ihm')

    const foreign = await ctx.newPage()
    await foreign.goto(url)
    await locked(foreign)
    await foreign.evaluate(async () => {
      await new Promise((done) => {
        indexedDB.open('pmo-suite-v1').onsuccess = (e) => done((window.keep = e.target.result))
      })
    })
    const still = await ctx.newPage()
    await still.goto(url)
    await locked(still)
    await unlocked(still, password)
    await p.bringToFront()
    await p.reload()
    await locked(p)
    await click(p, 'startOver')
    await expectText(p.locator('#choice'), 'in einem anderen Fenster noch entsperrt')
    // Dieses Fenster hält das Löschen nicht auf. Die Sicherung dort muss vorher gelingen.
    await backup(still)
    await p.bringToFront()
    await ok(p)
    await expectText(p.locator('#toast'), 'Schließe alle anderen Fenster')
    await locked(p)
    await foreign.close()
    await p.locator('#main .heading h1').waitFor()
    assert.match(await p.title(), /Übersicht/)
    assert.ok(!(await p.evaluate(() => JSON.stringify(localStorage))).includes('protected'))
    note('Rückfrage nennt entsperrte Fenster, Löschen wartet nur auf eine hängende Verbindung')
  })
}
// Firefox verschweigt „blocked“ je nach Reihenfolge. Hier bleibt die Meldung in jedem Browser aus.
export async function silentBlock(kind, url) {
  await suite(kind, 'kennwortschutz-stumm-blockiert', async ({ context, note }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await p.addInitScript(() => Object.defineProperty(IDBOpenDBRequest.prototype, 'onblocked', { set() {} }))
    await start(p, url)
    await area(p, secret)
    const hold = async () => {
      const other = await ctx.newPage()
      await other.goto(url)
      await other.evaluate(async () => {
        await new Promise((done) => {
          indexedDB.open('pmo-suite-v1').onsuccess = (e) => done((window.keep = e.target.result))
        })
      })
      await p.bringToFront()
      return other
    }
    let other = await hold()
    await go(p, 'settings')
    await click(getMain(p), 'protect')
    await setUp(p, password)
    await keepSpare(p, false)
    await expectText(p.locator('#modalError'), 'Schließe alle anderen Fenster')
    await other.close()
    await p.goto(url)
    await p.locator('#main .heading h1').waitFor()
    assert.ok((await stored(p)).includes(secret))
    note('Einrichten meldet eine hängende Verbindung und ändert nichts, auch später nicht')

    await protect(p)
    await p.reload()
    await locked(p)
    other = await hold()
    await click(p, 'startOver')
    await ok(p)
    await expectText(p.locator('#toast'), 'Schließe alle anderen Fenster')
    await other.close()
    await p.locator('#main .heading h1').waitFor()
    note('Löschen meldet eine hängende Verbindung und läuft weiter, sobald sie weg ist')
  })
}

// Beim Sperren kommt keine Antwort. Playwright erreicht die Seite in Chrome dann nicht, deshalb meldet
// sie ihren Zustand selbst. Danach wird das Laden abgebrochen wie mit dem Stopp-Knopf.
export async function noAnswer(kind, url) {
  await suite(kind, 'kennwortschutz-ohne-antwort', async ({ context, note }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    await area(p, secret)
    await protect(p)
    await go(p, 'projects')
    await click(getMain(p), 'new', 'projects:')
    await type(p, 'title', secret + ' ungesichert')
    // Bei offener Eingabe kommt das Sperren aus einem anderen Fenster. late läuft, wenn der Schlüssel
    // schon vergessen ist.
    const lockSilently = async (late = '') => {
      const pending = []
      await p.route(url, (route) => pending.push(route))
      const report = p.waitForEvent('console', {
        predicate: (m) => m.text().startsWith('Stand '),
        timeout: 20000,
      })
      await p.evaluate((late) => {
        const channel = new BroadcastChannel('pmo-suite-v1:changes')
        setTimeout(() => channel.postMessage({ lock: true }), 0)
        let now
        setTimeout(() => (now = document.body.checkVisibility() || document.title !== 'PMO Suite'), 300)
        setTimeout(() => late && window[late](), 3700)
        setTimeout(() => {
          const { innerHTML, innerText } = document.body
          console.log('Stand ' + JSON.stringify({ now, innerHTML, innerText }))
        }, 4600)
      }, late)
      const state = JSON.parse((await report).text().slice(6))
      assert.equal(state.now, false)
      assert.match(state.innerText, /^Gesperrt/)
      assert.ok(!state.innerHTML.includes('Zeppelin'))
      await p.unroute(url)
      for (const route of pending) await route.abort('aborted').catch(() => {})
      await p.goto(url)
      await locked(p)
      assert.ok(!(await stored(p)).includes('Zeppelin'))
    }
    await lockSilently()
    await unlocked(p, password)
    await expectText(dialog(p), secret + ' ungesichert')
    await click(dialog(p), 'clearDraft', '0')
    await ok(p)
    await expectText(dialog(p), 'Keine offenen Entwürfe')
    await close(p)
    note('Ohne Antwort ist die Seite sofort leer und danach gesperrt, die offene Eingabe bleibt als Entwurf')

    const before = await stored(p)
    await change(p, password, fresh)
    await spareOf(p)
    await hold(p)
    await keepSpare(p, false)
    await reached(p)
    await lockSilently('release')
    assert.equal(await stored(p), before)
    await unlocked(p, password)
    note('Kommt das Umschreiben erst nach dem Vergessen des Schlüssels dran, bleibt alles beim Alten')

    await click(p, 'areas')
    await type(p, 'area', secret + ' spät')
    await busy(p, 'areaForm')
    await lockSilently('free')
    await unlocked(p, password)
    await expectText((await list(p)).filter({ hasText: secret + ' spät' }), secret + ' spät')
    await close(p)
    await go(p, 'home')
    await click(getMain(p), 'custom')
    await type(p, 'saveAs', secret + ' Ansicht')
    await busy(p, 'display')
    await lockSilently('free')
    await unlocked(p, password)
    assert.deepEqual(await viewNames(p), [secret + ' Ansicht'])
    note('Speichern, das erst nach dem Vergessen des Schlüssels fertig wird, bleibt verschlüsselt')

    for (const rest of ['[{"name":"Abgeschnitten', '{}']) {
      await p.evaluate((rest) => localStorage.setItem('pmo-suite:store', rest), rest)
      await p.reload()
      await unlocked(p, password)
      await expectText(p.locator('#notice'), 'noch lesbare Daten')
      assert.equal(await p.evaluate(() => localStorage.getItem('pmo-suite:store')), rest)
    }
    await p.evaluate(() => localStorage.removeItem('pmo-suite:store'))
    note('Unlesbare Reste im Notspeicher werden gemeldet und bleiben liegen')

    const broken = await ctx.newPage()
    await withoutDatabase(broken)
    await broken.goto(url)
    await expectText(broken.locator('#main'), 'Löschen ist der letzte Ausweg')
    note('Ist die Datenbank gestört, rät die App zuerst zum Neustart des Browsers')
  })
}

export async function sealedBackup(kind, url) {
  await suite(kind, 'verschluesselte-sicherung', async ({ context, note, screenshot }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    const plain = await backup(p),
      count = async () => {
        await click(p, 'areas')
        await dialog(p).locator('.list-item').first().waitFor()
        const n = await dialog(p).locator('.list-item').count()
        await close(p)
        return n
      },
      file = (name, bytes) => ({ name, mimeType: 'application/octet-stream', buffer: bytes })
    const open = async (sealed) => {
      await go(p, 'settings')
      await upload(p, () => click(getMain(p), 'restore'), file('a.age', sealed))
    }
    const decode = async (text) => {
      await type(p, 'secret', text)
      await select(p, 'openSealed', false)
    }
    const downloads = []
    p.on('download', (d) => downloads.push(d.suggestedFilename()))
    await click(getMain(p), 'backupLocked')
    await fill(p, password)
    await lockedFields(p, 'sealed')
    await p.keyboard.press('Escape')
    await closed(p)
    await click(getMain(p), 'ownKey')
    await fill(p, password)
    await lockedFields(p, 'ownKey')
    await click(p, 'close')
    await closed(p)
    await p.waitForTimeout(2500)
    await closed(p)
    assert.deepEqual(downloads, [])
    note('Escape und Schließen brechen die Kennwortrechnung ab, ohne Datei')
    await click(getMain(p), 'backupLocked')
    await fill(p, password)
    const { name, bytes } = await readDownload(p, () => select(p, 'sealed'))
    assert.match(name, /^PMO-Sicherung-[\d-]+-v\d+\.json\.age$/)
    assert.ok(bytes.toString('latin1').startsWith('age-encryption.org/v1\n-> scrypt '))
    assert.ok(!bytes.includes(plain.name))
    const areas = await count()
    await open(bytes)
    await decode('falsches Kennwort')
    await expectText(p.locator('#modalError'), 'Das Kennwort stimmt nicht')
    await decode(password)
    await expectText(p.locator('#choice'), plain.name)
    await ok(p)
    await expectText(p.locator('#toast'), 'eigener Bereich geöffnet')
    assert.deepEqual((await backup(p)).projects, plain.projects)
    assert.equal(await count(), areas + 1)
    note('Kennwortdatei erstellt, falsches Kennwort abgewiesen, Inhalt gleich')

    await click(getMain(p), 'ownKey')
    await fill(p, password)
    await select(p, 'ownKey', false)
    const print = await dialog(p).locator('#ownPrint').innerText()
    const pub = await readDownload(p, () => click(dialog(p), 'saveKey', 'public'))
    await click(dialog(p), 'close')
    await ok(p, false)
    const key = await readDownload(p, () => click(dialog(p), 'saveKey', 'secret'))
    assert.match(pub.bytes.toString(), /^# Fingerabdruck: .+\nage1pq1[a-z0-9]{1900,}\n$/)
    assert.ok(pub.bytes.toString().startsWith(`# Fingerabdruck: ${print}\n`))
    assert.ok(!key.bytes.includes('AGE-SECRET-KEY'))
    await close(p)
    await click(getMain(p), 'backupLocked')
    await dialog(p).locator('[name=mode]').selectOption('people')
    const keys = dialog(p).locator('[name=keys]')
    await keys.setInputFiles(
      file('falsch.txt', Buffer.from('age1ql3z7hjy54pw3hyww5ayyfg7zqgvc7w3j2elw8zmrj2kg5sfn9aqmcac8p'))
    )
    await expectText(p.locator('#modalError'), 'kein öffentlicher Schlüssel')
    await keys.setInputFiles(file('zwei.txt', Buffer.concat([pub.bytes, pub.bytes])))
    await expectText(p.locator('#modalError'), 'mehrere öffentliche Schlüssel')
    await keys.setInputFiles(file(pub.name, pub.bytes))
    await expectText(dialog(p).locator('#prints'), print)
    await p.evaluate(() => {
      document.querySelector('button[form=sealed]').click()
      const { mode } = document.querySelector('#sealed').elements
      mode.value = 'password'
      mode.dispatchEvent(new Event('change'))
    })
    await expectText(p.locator('#modalError'), '12 Zeichen')
    note('Wer direkt nach dem Absenden noch entfernt wird, bekommt keine Datei')
    await dialog(p).locator('[name=mode]').selectOption('people')
    await keys.setInputFiles(file(pub.name, pub.bytes))
    await expectText(dialog(p).locator('#prints'), print)
    assert.ok(await p.locator('#modalError').isHidden())
    // Das schickt der Browser, wenn man die Dateiauswahl abbricht.
    await keys.dispatchEvent('cancel')
    await expectText(dialog(p).locator('#prints'), print)
    note('Abgebrochene Dateiauswahl lässt den Dialog samt Eingaben offen')
    await screenshot(p, 'empfaenger')
    const sent = await readDownload(p, () => select(p, 'sealed'))
    assert.ok(sent.bytes.toString('latin1').startsWith('age-encryption.org/v1\n-> mlkem768x25519 '))
    await open(sent.bytes)
    await dialog(p).locator('[name=key]').setInputFiles(file(key.name, key.bytes))
    await decode(password)
    await expectText(p.locator('#choice'), plain.name)
    await ok(p, false)
    note('Sicherung für eine Person hybrid verschlüsselt und mit Schlüsseldatei geöffnet')
    const broken = Buffer.from(sent.bytes)
    broken[broken.length - 20] ^= 1
    await open(broken)
    await dialog(p).locator('[name=key]').setInputFiles(file(key.name, key.bytes))
    await type(p, 'secret', password)
    await lockedFields(p, 'openSealed')
    await expectText(p.locator('#modalError'), 'beschädigt')
    assert.equal((await close(p), await count()), areas + 1)
    note('Beschädigte Datei ändert nichts')
    // Über http ohne localhost fehlt Web Crypto.
    await p.evaluate(() => Object.defineProperty(Crypto.prototype, 'subtle', { get: () => undefined }))
    await click(getMain(p), 'ownKey')
    await fill(p, password)
    await select(p, 'ownKey', false)
    await expectText(p.locator('#modalError'), 'brauchen eine sichere Adresse')
    await close(p)
    note('Fehlendes Web Crypto verständlich gemeldet')
  })
}
