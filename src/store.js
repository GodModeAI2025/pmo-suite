import { emptyState, uid, grants, assert, safeUrl, Cancelled } from './core.js'
import { validate, transact, Conflict, MAXJSON } from './schema.js'
import { demoState } from './demo.js'
import * as schutz from './schutz.js'
const key = 'pmo-suite:'
// Der Datenschlüssel dieses Fensters. Er liegt nur hier im Arbeitsspeicher.
let vault = null
// Grund, aus dem dieses Fenster nichts mehr speichern darf.
let outdated = ''
const changed =
  'Der Kennwortschutz wurde in einem anderen Fenster geändert. Kopiere ungespeicherten Text und lade diese Seite neu.'
const refusal = () => Object.assign(new Error(outdated), { changed: outdated === changed })
function shut(lock, kind, value) {
  if (lock) return { id: value.id, rev: value.rev, box: schutz.seal(lock, kind + ':' + value.id, value) }
  // Nach dem Sperren fehlt der Schlüssel, dann entstünde hier Lesbares.
  if (outdated) throw refusal()
  return value
}
function show(lock, kind, record) {
  if (!lock || !record) return record
  try {
    return schutz.open(lock, kind + ':' + record.id, record.box)
  } catch {
    throw Object.assign(new Error('Ein verschlüsselter Eintrag ist beschädigt und lässt sich nicht lesen.'), {
      broken: true,
    })
  }
}
const attempt = (lock, kind, record) => {
  try {
    return show(lock, kind, record)
  } catch {
    return null
  }
}
export const pref = (name, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key + name)) ?? fallback
  } catch {
    return fallback
  }
}
export const setPref = (name, value) => {
  try {
    localStorage.setItem(key + name, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
// Ohne Schutz bleibt keine Spur im Browserspeicher.
function rememberProtection(on) {
  if (on) return setPref('protected', true)
  try {
    localStorage.removeItem(key + 'protected')
  } catch {}
}
const request = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
function complete(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error || new Error('Speichern abgebrochen.'))
    tx.onerror = () => {}
  })
}
const desc = (s) => ({
  id: s.id,
  name: s.name,
  demo: s.demo,
  rev: s.rev,
  updated: s.updated,
  count: s.projects.length,
})
// Der Speicher views fehlt hier absichtlich. Er entsteht erst mit dem ersten Kennwort und bleibt dann.
// Bis dahin liegen eigene Ansichten wie in früheren Fassungen in localStorage.
const stores = ['areas', 'info', 'copies', 'drafts']
const holdsViews = (db) => Boolean(db?.objectStoreNames.contains('views'))
// Lesbare Ansichten in localStorage, je Eintrag Schlüssel und Rohtext.
function looseViews() {
  try {
    return Object.entries(localStorage).filter(([name]) => name.startsWith(key + 'views:'))
  } catch {
    return []
  }
}
// Rohtext der Bereiche im Notspeicher.
function looseStore() {
  try {
    return localStorage.getItem(key + 'store')
  } catch {
    return null
  }
}
const areaOf = (name) => name.slice(key.length + 'views:'.length)
// Führt nach Kennung zusammen, damit ein zweiter Lauf nach einem Abbruch nichts verdoppelt.
// Liefert die Schlüssel, deren Ziel beschädigt ist. Überschrieben wird es nicht.
async function mergeViews(tx, lock, loose) {
  const views = tx.objectStore('views'),
    left = []
  for (const [name, raw] of loose) {
    const id = areaOf(name)
    let late
    try {
      late = JSON.parse(raw)
    } catch {}
    if (!Array.isArray(late) || !late.length) continue
    if (!(await request(tx.objectStore('areas').count(id)))) continue
    const record = await request(views.get(id)),
      prior = attempt(lock, 'views', record)
    if (record && !prior) {
      left.push(name)
      continue
    }
    const known = prior?.list || []
    const list = known.concat(late.filter((x) => !known.some((v) => v?.id === x?.id)))
    await request(views.put(shut(lock, 'views', { id, list })))
  }
  return left
}
const alone = (run) =>
  globalThis.navigator?.locks?.request ? navigator.locks.request(key + 'save', run) : run()
function retire(db, text = changed) {
  outdated = text
  db.close()
  db.transaction = () => {
    throw refusal()
  }
}
// Firefox 162 meldet „blocked“ nicht, wenn ein Fenster freigibt und ein anderes die Datenbank festhält.
const silence = 3000
function openDB(version, upgrade) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('pmo-suite-v1', version)
    let blocked = false,
      failure
    const timer = version && setTimeout(() => stuck(), silence)
    req.onupgradeneeded = ({ oldVersion }) => {
      clearTimeout(timer)
      const tx = req.transaction
      tx.addEventListener('abort', () => (failure ||= tx.error))
      // A blocked request would otherwise still run once the other windows are closed.
      if (blocked) return tx.abort()
      if (!oldVersion) for (const t of stores) req.result.createObjectStore(t, { keyPath: 'id' })
      upgrade?.(req.result, tx).catch((error) => {
        // Nach einem Abbruch durch den Browser steht der eigentliche Grund an der Transaktion.
        if (error.name !== 'AbortError') failure = error
        try {
          tx.abort()
        } catch {}
      })
    }
    const stuck = (req.onblocked = () => {
      blocked = true
      reject(
        Object.assign(
          new Error(
            'Schließe alle anderen Fenster der PMO Suite und lade diese Seite neu. Es wurde nichts geändert.'
          ),
          { blocked }
        )
      )
    })
    req.onerror = () => reject(failure || req.error)
    req.onsuccess = () => {
      const db = req.result
      if (blocked) return db.close()
      db.onversionchange = () => retire(db)
      resolve(db)
    }
  })
}
export class Repository {
  constructor() {
    this.mem = new Map()
    this.old = new Map()
    this.tmpDrafts = new Map()
    this.kind = 'memory'
    this.notice = null
  }
  async init(unlock) {
    try {
      this.db = await openDB()
      this.kind = 'indexeddb'
    } catch {
      assert(
        !pref('protected', false),
        'Deine verschlüsselten Daten lassen sich gerade nicht öffnen. Schließe andere Fenster der PMO Suite und lade die Seite neu.'
      )
      try {
        localStorage.setItem(key + 'check', '1')
        localStorage.removeItem(key + 'check')
        this.kind = 'localstorage'
      } catch {}
    }
    try {
      this.channel = new BroadcastChannel('pmo-suite-v1:changes')
      this.channel.onmessage = ({ data }) => {
        // Auch ein Fenster von vor dem Einrichten zeigt noch lesbare Daten. Was nur im Arbeitsspeicher
        // liegt, wäre dagegen nach dem Neuladen verloren.
        if (data?.lock) return this.kind !== 'memory' && (vault || outdated || !this.db) && this.leave()
        if (data && this.notice) this.notice(data.id, data.rev)
      }
    } catch {}
    this.header = await this.protection()
    if (this.header) {
      const { key: secret, header } = await unlock(() => this.protection())
      // Hat ein anderes Fenster während der Kennwortrechnung umgestellt, ist die Verbindung
      // geschlossen. Das Lesen scheitert dann, und start() lädt die Seite neu.
      await this.protection()
      this.header = header
      vault = secret
    }
    rememberProtection(this.header)
    await this.collect()
    const id = pref('area', ''),
      list = await this.list()
    if (!list.length) return this.add(demoState(), true)
    const area = list.find((x) => x.id === id) || list[0]
    if (!vault) return this.read(area.id)
    // One damaged area must not lock the others.
    const sound = [area, ...list].find((x) => !x.broken)
    if (sound) return this.read(sound.id)
    // Ist keiner lesbar, führt ein früherer Stand oder die Demo in die App. Sonst bliebe nur Löschen.
    for (const { id } of list) {
      const [state] = await this.copies(id)
      if (state) return this.add({ ...state, name: state.name.slice(0, 66) + ' · Stand ' + state.rev })
    }
    return this.add(demoState())
  }
  // Übernimmt, was ein altes Fenster, eine ältere Fassung oder eine Sitzung ohne IndexedDB lesbar in
  // localStorage abgelegt hat. Dort wird erst gelöscht, wenn die Datenbank es sicher hat.
  async collect() {
    if (!holdsViews(this.db)) return
    await alone(async () => {
      // Die Sperre wartet nicht, bis Geschriebenes aus einem anderen Fenster hier ankommt.
      await new Promise((done) => setTimeout(done, 100))
      const raw = looseStore(),
        store = pref('store', []),
        loose = looseViews(),
        failed = []
      this.adopted = 0
      // Unlesbares bleibt liegen, aber nicht stillschweigend.
      this.stuck = Boolean(raw) && !Array.isArray(pref('store', null))
      for (const s of Array.isArray(store) ? store : [])
        try {
          if (!s.demo || s.rev > 0 || pref('views:' + s.id, []).length) {
            await this.adopt(s)
            this.adopted++
          }
        } catch {
          failed.push(s)
        }
      let taken = loose.filter(([name]) => !failed.some((s) => s?.id === areaOf(name)))
      try {
        if (outdated) throw refusal()
        // Vor den Ansichten. Scheitern sie, legte der nächste Start sonst jeden Bereich noch einmal an.
        // Neueres aus einem anderen Fenster bleibt für den nächsten Start stehen.
        if (looseStore() !== raw) this.stuck = true
        else if (failed.length) setPref('store', failed)
        else if (!this.stuck) localStorage.removeItem(key + 'store')
        if (taken.length) {
          const tx = this.db.transaction(['areas', 'views'], 'readwrite', { durability: 'strict' })
          const [left] = await Promise.all([mergeViews(tx, vault, taken), complete(tx)])
          taken = taken.filter(([name]) => !left.includes(name))
          this.stuck ||= left.length > 0
        }
        if (outdated) throw refusal()
        for (const [name, raw] of taken) if (localStorage.getItem(name) === raw) localStorage.removeItem(name)
      } catch (error) {
        if (outdated) throw error
        this.stuck = true
      }
      this.stuck ||= failed.length > 0
    })
  }
  // Der Bereich behält seine Kennung. Die Sperre allein genügt nicht, denn ein zweites Fenster kann
  // in localStorage noch eine Weile den alten Eintrag lesen.
  async adopt(s) {
    const next = validate({ ...s, name: s.name.slice(0, 70) + ' · übernommen' })
    const kept = await this.run(next.id, (prior) => prior || next).catch(() => null)
    if (JSON.stringify(kept) !== JSON.stringify(next)) await this.add(next)
  }
  async protection() {
    if (!this.db?.objectStoreNames.contains('schutz')) return null
    const header = await request(this.db.transaction('schutz').objectStore('schutz').get('kopf'))
    if (header) return header
    retire(this.db, 'Der Schlüssel zu den verschlüsselten Daten fehlt in diesem Browser.')
    rememberProtection(true)
    throw refusal()
  }
  // Sets, replaces or, without a header, removes the password. Everything is sealed with the fresh key,
  // so former passwords and recovery keys open nothing that is stored from now on.
  // Runs inside the version change of the database. No other window is connected then, and
  // any error rolls back every record together with the version.
  async rewrite(header, next, dropDamaged = false) {
    // Waits for everything that is still running, which would block the new version. Throws in a
    // window that has missed a change.
    await complete(this.db.transaction([...this.db.objectStoreNames], 'readwrite'))
    const prior = vault
    let ran = false
    this.db.close()
    try {
      this.db = await openDB(this.db.version + 1, async (db, tx) => {
        // Nach dem Sperren läuft dieses Skript weiter, bis der Server auf reload() geantwortet hat.
        if (this.leaving) throw new Cancelled()
        ran = true
        const lost = new Set(),
          copies = tx.objectStore('copies'),
          info = tx.objectStore('info')
        let damaged = 0,
          restored = 0
        const swap = (kind, record) => {
          const value = attempt(prior, kind, record)
          if (!value) {
            damaged++
            return null
          }
          const result = shut(next, kind, value)
          assert(
            JSON.stringify(show(next, kind, result)) === JSON.stringify(value),
            'Ein Eintrag ließ sich nicht umschreiben. Es wurde nichts geändert.'
          )
          return result
        }
        const each = async (kind, change) => {
          const rows = tx.objectStore(kind)
          for (const id of await request(rows.getAllKeys())) {
            const result = await change(await request(rows.get(id)))
            await request(result ? rows.put(result) : rows.delete(id))
          }
        }
        if (!holdsViews(db)) db.createObjectStore('views', { keyPath: 'id' })
        await mergeViews(tx, prior, looseViews())
        // The short descriptions are derived data and written anew with every area.
        await request(info.clear())
        // Die Reihenfolge zählt. Ein beschädigter Bereich holt sich seinen Stand aus den noch nicht
        // umgeschriebenen Kopien, und was zu einem verlorenen Bereich gehört, geht danach mit.
        await each('areas', async (record) => {
          let result = swap('areas', record)
          if (!result) {
            const older = await request(copies.get(record.id)),
              found = older?.list.find((x) => attempt(prior, 'areas', x.state))
            if (!found) {
              lost.add(record.id)
              return null
            }
            restored++
            result = swap('areas', found.state)
            await request(copies.put({ ...older, list: older.list.filter((x) => x !== found) }))
          }
          await request(info.put(shut(next, 'info', desc(show(next, 'areas', result)))))
          return result
        })
        await each('copies', (record) => {
          const list = record.list.map((x) => ({ ...x, state: swap('areas', x.state) }))
          return lost.has(record.id) ? null : { ...record, list: list.filter((x) => x.state) }
        })
        await each('drafts', (x) => (lost.has(x.id.split('|')[0]) ? null : swap('drafts', x)))
        await each('views', (x) => (lost.has(x.id) ? null : swap('views', x)))
        if (damaged && !dropDamaged)
          throw Object.assign(new Error('Beschädigte Einträge gefunden. Es wurde nichts geändert.'), {
            damaged,
            restored,
            lost: lost.size,
          })
        if (prior) db.deleteObjectStore('schutz')
        if (next) db.createObjectStore('schutz').put(header, 'kopf')
      })
      if (!ran) throw new Error(changed)
    } catch (error) {
      if (error.blocked) {
        retire(this.db, error.message)
        throw error
      }
      this.db.close()
      this.db = await openDB()
      // Nach dem Sperren ist der Schlüssel vergessen. Eine offene Datenbank nähme sonst Lesbares an.
      if (outdated || JSON.stringify(await this.protection()) !== JSON.stringify(this.header)) retire(this.db)
      if (outdated) throw refusal()
      if (error.name === 'QuotaExceededError')
        throw new Error('Der Browserspeicher ist zu voll zum Umstellen. Es wurde nichts geändert.')
      throw error
    }
    // Kam das Sperren dazwischen, gehört der neue Schlüssel nicht mehr in diese Seite.
    if (this.leaving) {
      retire(this.db)
      throw new Cancelled()
    }
    vault = next
    this.header = header
    this.damaged = 0
    // Schon vor dem Aufräumen, sonst schreibt ein Fenster im Notspeicher gleich danach wieder lesbar.
    rememberProtection(header)
    // Die Umstellung gilt bereits. Was hier scheitert, holt der nächste Start nach.
    await this.collect().catch(() => {})
    // Bei vollem localStorage ist erst jetzt Platz dafür.
    rememberProtection(header)
  }
  // Lädt ohne Rückfrage neu. Offene Eingaben dürfen das Sperren nicht aufhalten.
  leave() {
    this.leaving = true
    // Sichert offene Eingaben und beendet freigegebene Werkzeuge, bevor der Server antwortet.
    window.dispatchEvent(new Event('pagehide'))
    document.body.style.display = 'none'
    document.title = 'PMO Suite'
    location.reload()
    // Antwortet er nicht oder bricht jemand das Laden ab, bliebe diese Seite samt Schlüssel offen.
    setTimeout(() => {
      if (this.db) retire(this.db)
      vault = null
      document.body.innerHTML =
        '<section class="card info-card"><h1>Gesperrt</h1><p>Die Seite ließ sich noch nicht neu laden. Was gespeichert ist, bleibt erhalten.</p><div class="actions"><button class="btn primary" type="button">Neu laden</button></div></section>'
      document.body.style.display = ''
      document.querySelector('button').onclick = () => location.reload()
    }, silence)
  }
  // shortcut: WebKit has no channel between windows of a local file, there only this window is
  // locked. Needs a marker in the database once that matters.
  lock() {
    this.channel?.postMessage({ lock: true })
    this.leave()
  }
  // Last way out without password and recovery key. Afterwards a backup can be opened.
  async reset(waiting) {
    this.db?.close()
    const timer = setTimeout(waiting, silence)
    await new Promise((resolve, reject) => {
      const req = indexedDB.deleteDatabase('pmo-suite-v1')
      req.onsuccess = resolve
      req.onerror = () => reject(req.error)
      // Die Anfrage bleibt bestehen und läuft, sobald das letzte andere Fenster zu ist.
      req.onblocked = waiting
    }).finally(() => clearTimeout(timer))
    for (const name of Object.keys(localStorage)) if (name.startsWith(key)) localStorage.removeItem(name)
  }
  // Ein Fenster ohne Datenbank erfährt nur aus localStorage, dass ein anderes den Schutz eingerichtet hat.
  current() {
    if (!this.db && pref('protected', false)) outdated = changed
    if (outdated) throw refusal()
  }
  fallback() {
    if (this.kind === 'localstorage') {
      this.current()
      const objects = JSON.parse(localStorage.getItem(key + 'store') || '[]')
      return new Map(objects.map((o) => [o.id, o]))
    }
    return new Map(this.mem)
  }
  async list() {
    let list = []
    if (!this.db) list = [...this.fallback().values()].map(desc)
    else
      for (const x of await request(this.db.transaction('info').objectStore('info').getAll()))
        list.push(vault ? await this.entry(x) : x)
    this.damaged = list.filter((x) => x.broken).length
    return list.sort((a, b) => b.updated - a.updated)
  }
  // Erst das Öffnen des Bereichs zeigt, ob er noch lesbar ist. Die Kurzbeschreibung genügt nicht.
  // shortcut: Das kostet beim Start rund 0,35 s je 32 MB. Bei vielen großen Bereichen gehört die
  // Prüfung in den Hintergrund.
  async entry(record) {
    try {
      return desc(await this.read(record.id))
    } catch (error) {
      if (outdated) throw error
      return {
        name: 'Beschädigter Bereich',
        updated: 0,
        ...attempt(vault, 'info', record),
        id: record.id,
        rev: record.rev,
        count: 0,
        broken: true,
      }
    }
  }
  async read(id) {
    const s = this.db
      ? show(vault, 'areas', await request(this.db.transaction('areas').objectStore('areas').get(id)))
      : this.fallback().get(id)
    assert(s, 'Der Arbeitsbereich ist in diesem Browser nicht verfügbar.')
    return validate(s)
  }
  async revision(id) {
    if (!this.db) return this.fallback().get(id)?.rev
    return (await request(this.db.transaction('info').objectStore('info').get(id)))?.rev
  }
  async add(state, seed = false) {
    const s = validate({ ...state, id: uid('w'), created: Date.now(), updated: Date.now() })
    return this.run(s.id, () => s, seed)
  }
  async create(name) {
    const s = emptyState(name)
    s.portfolios.push({ id: uid(), v: 0, name: 'Hauptportfolio', goal: '', cap: 0, color: 'violet' })
    return this.add(s)
  }
  async run(id, change, seed = false) {
    let next
    if (this.db) {
      // Das Sperren vergisst den Schlüssel. Ein laufendes Speichern bringt seines noch zu Ende.
      const lock = vault
      const tx = this.db.transaction(['areas', 'info', 'copies'], 'readwrite', { durability: 'strict' }),
        finished = complete(tx)
      try {
        const areas = tx.objectStore('areas'),
          info = tx.objectStore('info'),
          copies = tx.objectStore('copies')
        const record = await request(areas.get(id)),
          prior = show(lock, 'areas', record)
        if (seed) {
          const ids = await request(info.getAllKeys(undefined, 1))
          if (ids.length) {
            const found = show(lock, 'areas', await request(areas.get(ids[0])))
            await finished
            return validate(found)
          }
        }
        next = change(prior)
        if (next === prior) {
          await finished
          return next
        }
        if (prior) {
          const list = (await request(copies.get(id)))?.list || []
          // Limit history occupied by attachments even for large workspaces.
          const bytes = JSON.stringify(prior).length
          let budget = 40 * 1024 * 1024 - bytes
          const keep = []
          for (const entry of list) {
            if (keep.length >= 9 || (budget -= entry.bytes) < 0) break
            keep.push(entry)
          }
          copies.put({ id, list: [{ state: record, bytes }, ...keep] })
        }
        areas.put(shut(lock, 'areas', next))
        info.put(shut(lock, 'info', desc(next)))
        await finished
      } catch (error) {
        try {
          tx.abort()
        } catch {}
        await finished.catch(() => {})
        if (error.name === 'QuotaExceededError')
          throw new Error('Der Browserspeicher ist voll. Erstelle eine Sicherung und gib Speicher frei.')
        throw error
      }
    } else {
      // Schon vor der Sperre, denn Firefox meldet Fehler aus ihrem Rückruf zusätzlich als unbehandelt.
      if (this.kind === 'localstorage') this.current()
      const update = () => {
        const state = this.fallback()
        if (seed && state.size) return [...state.values()][0]
        const prior = state.get(id),
          newState = change(prior)
        state.set(id, newState)
        if (this.kind === 'localstorage')
          localStorage.setItem(key + 'store', JSON.stringify([...state.values()]))
        else this.mem = state
        if (prior) this.old.set(id, [prior, ...(this.old.get(id) || []).slice(0, 2)])
        return newState
      }
      next = await alone(update)
    }
    try {
      this.channel?.postMessage({ id: next.id, rev: next.rev })
    } catch {}
    return next
  }
  async save(id, ops, ctx) {
    return this.run(id, (prev) => {
      assert(prev, 'Bereich fehlt. Sichere deinen Entwurf und lade die Seite erneut.')
      if (ctx?.revision != null && prev.rev !== ctx.revision) throw new Conflict()
      return transact(prev, ops, ctx)
    })
  }
  async copies(id) {
    if (!this.db) return this.old.get(id) || []
    const found = await request(this.db.transaction('copies').objectStore('copies').get(id))
    return (found?.list || []).map((x) => attempt(vault, 'areas', x.state)).filter(Boolean)
  }
  async erase(id, current, rev) {
    assert(id !== current, 'Wechsle vor dem Löschen in einen anderen Arbeitsbereich.')
    if (this.db) {
      const names = [...stores, ...(holdsViews(this.db) ? ['views'] : [])],
        tx = this.db.transaction(names, 'readwrite'),
        done = complete(tx)
      const info = await request(tx.objectStore('info').get(id))
      if (!info || (rev != null && info.rev !== rev)) {
        await done
        throw new Conflict('Der Bereich wurde verändert. Prüfe ihn vor dem Löschen erneut.')
      }
      for (const name of names) tx.objectStore(name).delete(id)
      const store = tx.objectStore('drafts')
      const keys = await request(store.getAllKeys(IDBKeyRange.bound(id + '|', id + '|\uffff')))
      for (const k of keys) store.delete(k)
      await done
    } else {
      const m = this.fallback()
      assert(rev == null || m.get(id)?.rev === rev, 'Der Bereich wurde inzwischen verändert.')
      m.delete(id)
      if (this.kind === 'localstorage') localStorage.setItem(key + 'store', JSON.stringify([...m.values()]))
      else this.mem = m
      this.old.delete(id)
    }
    try {
      for (const prefix of ['views:', 'display:', 'person:']) localStorage.removeItem(key + prefix + id)
    } catch {}
    // Vielleicht gehörten die gemeldeten Reste zu diesem Bereich.
    if (this.stuck) await this.collect().catch(() => {})
    this.channel?.postMessage({ id, rev: -1 })
  }
  async savedViews(area) {
    this.current()
    if (!holdsViews(this.db)) return pref('views:' + area, [])
    const record = await request(this.db.transaction('views').objectStore('views').get(area))
    return show(vault, 'views', record)?.list || []
  }
  // Liest und schreibt in einem Zug, damit zwei Fenster einander nichts überschreiben.
  async saveViews(area, change) {
    // Ein Fenster von vor dem Einrichten schriebe sonst wieder lesbar in localStorage.
    this.current()
    if (!holdsViews(this.db))
      return assert(
        setPref('views:' + area, change(pref('views:' + area, []))),
        'Der Browser hat das Speichern abgelehnt. Leere den Namen, um die Ansicht nur anzuwenden.'
      )
    const lock = vault,
      tx = this.db.transaction('views', 'readwrite', { durability: 'strict' }),
      views = tx.objectStore('views')
    const update = async () => {
      const list = change(show(lock, 'views', await request(views.get(area)))?.list || [])
      views.put(shut(lock, 'views', { id: area, list }))
    }
    await Promise.all([update(), complete(tx)])
  }
  async drafts(area) {
    if (!this.db) return [...this.tmpDrafts.values()].filter((x) => x.area === area)
    const tx = this.db.transaction('drafts')
    const range = IDBKeyRange.bound(area + '|', area + '|\uffff')
    return (await request(tx.objectStore('drafts').getAll(range)))
      .map((x) => attempt(vault, 'drafts', x))
      .filter((x) => x && !x.probe)
      .sort((a, b) => b.at - a.at)
  }
  async draft(id, value = null) {
    if (!this.db) return value ? this.tmpDrafts.set(id, value) : this.tmpDrafts.delete(id)
    const tx = this.db.transaction('drafts', 'readwrite', { durability: 'strict' }),
      done = complete(tx),
      store = tx.objectStore('drafts')
    if (value) store.put(shut(vault, 'drafts', value))
    else store.delete(id)
    // Beim Sperren aus einem anderen Fenster verschwindet die Seite sofort. Ohne commit ginge dabei
    // verloren, was gerade erst getippt wurde.
    tx.commit?.()
    await done
  }
}
export function localServer(url) {
  const a = new URL(safeUrl(url))
  assert(
    (a.protocol === 'https:' || ['127.0.0.1', 'localhost'].includes(a.hostname)) && !a.search && !a.hash,
    'Für den Teamdienst wird HTTPS oder localhost benötigt.'
  )
  return a.href.replace(/\/$/, '')
}
export class AccessEnded extends Error {}
export class TeamConnection {
  constructor(url, token) {
    this.base = localServer(url)
    assert(
      /^[a-zA-Z0-9._-]{20,220}$/.test(token),
      'Bitte den vollständigen Zugangscode des Teamdienstes eingeben.'
    )
    this.token = token
    this.stopped = false
  }
  close() {
    this.token = ''
    this.stopped = true
  }
  async fetch(route, body) {
    assert(!this.stopped, 'Die Teamverbindung ist beendet.')
    let r
    try {
      r = await fetch(this.base + '/api/' + route, {
        method: body ? 'POST' : 'GET',
        headers: {
          Authorization: 'Bearer ' + this.token,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(18000),
      })
    } catch {
      throw new Error('Teamdienst nicht erreichbar. Verbindung und Freigabe der Seitenadresse prüfen.')
    }
    assert(!this.stopped, 'Die Teamverbindung ist beendet.')
    if (r.status === 401) {
      this.close()
      throw new AccessEnded('Teamzugang ungültig oder widerrufen. Verbindung beendet.')
    }
    if (r.status === 204) return null
    const raw = await r.text()
    assert(raw.length < MAXJSON + 1e6, 'Die Antwort des Teamdienstes ist zu groß.')
    let data
    try {
      data = JSON.parse(raw)
    } catch {
      throw new Error('Keine gültige Antwort des Teamdienstes.')
    }
    if (r.status === 409) throw new Conflict()
    assert(r.ok, data.error || 'Der Teamdienst hat die Anfrage abgelehnt.')
    assert(
      Array.isArray(data.rights) &&
        data.rights.every((x) => grants.includes(x)) &&
        typeof data.who === 'string' &&
        typeof data.role === 'string',
      'Rollenangaben sind ungültig.'
    )
    this.rights = data.rights
    this.who = data.who
    this.role = data.role
    return validate(data.state)
  }
  read(rev = -1) {
    return this.fetch('state?since=' + rev)
  }
  save(id, ops, ctx) {
    return this.fetch('change', { id, ops, revision: ctx?.revision })
  }
}
