import { emptyState, uid, grants, assert, safeUrl } from './core.js'
import { validate, transact, Conflict, MAXJSON } from './schema.js'
import { demoState } from './demo.js'
const key = 'pmo-suite:'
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
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('pmo-suite-v1', 1)
    req.onupgradeneeded = () => {
      for (const t of ['areas', 'info', 'copies', 'drafts'])
        req.result.createObjectStore(t, { keyPath: 'id' })
    }
    req.onblocked = () => reject(new Error('Bitte andere Fenster schließen.'))
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close()
      resolve(req.result)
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
  async init() {
    try {
      this.db = await openDB()
      this.kind = 'indexeddb'
    } catch {
      try {
        localStorage.setItem(key + 'check', '1')
        localStorage.removeItem(key + 'check')
        this.kind = 'localstorage'
      } catch {}
    }
    try {
      this.channel = new BroadcastChannel('pmo-suite-v1:changes')
      this.channel.onmessage = ({ data }) => {
        if (data && this.notice) this.notice(data.id, data.rev)
      }
    } catch {}
    const id = pref('area', ''),
      list = await this.list()
    if (!list.length) return this.add(demoState(), true)
    const area = list.find((x) => x.id === id) || list[0]
    return this.read(area.id)
  }
  fallback() {
    if (this.kind === 'localstorage') {
      const objects = JSON.parse(localStorage.getItem(key + 'store') || '[]')
      return new Map(objects.map((o) => [o.id, o]))
    }
    return new Map(this.mem)
  }
  async list() {
    const list = this.db
      ? await request(this.db.transaction('info').objectStore('info').getAll())
      : [...this.fallback().values()].map(desc)
    return list.sort((a, b) => b.updated - a.updated)
  }
  async read(id) {
    const s = this.db
      ? await request(this.db.transaction('areas').objectStore('areas').get(id))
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
      const tx = this.db.transaction(['areas', 'info', 'copies'], 'readwrite', { durability: 'strict' }),
        finished = complete(tx)
      try {
        const areas = tx.objectStore('areas'),
          info = tx.objectStore('info'),
          copies = tx.objectStore('copies')
        const prior = await request(areas.get(id))
        if (seed) {
          const ids = await request(info.getAllKeys(undefined, 1))
          if (ids.length) {
            const found = await request(areas.get(ids[0]))
            await finished
            return validate(found)
          }
        }
        next = change(prior)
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
          copies.put({ id, list: [{ state: prior, bytes }, ...keep] })
        }
        areas.put(next)
        info.put(desc(next))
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
      next = globalThis.navigator?.locks?.request
        ? await navigator.locks.request(key + 'save', update)
        : update()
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
    return (
      (await request(this.db.transaction('copies').objectStore('copies').get(id)))?.list.map(
        (x) => x.state
      ) || []
    )
  }
  async erase(id, current, rev) {
    assert(id !== current, 'Wechsle vor dem Löschen in einen anderen Arbeitsbereich.')
    if (this.db) {
      const tx = this.db.transaction(['areas', 'info', 'copies', 'drafts'], 'readwrite'),
        done = complete(tx)
      const info = await request(tx.objectStore('info').get(id))
      if (!info || (rev != null && info.rev !== rev)) {
        await done
        throw new Conflict('Der Bereich wurde verändert. Prüfe ihn vor dem Löschen erneut.')
      }
      for (const name of ['areas', 'info', 'copies']) tx.objectStore(name).delete(id)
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
    this.channel?.postMessage({ id, rev: -1 })
  }
  async drafts(area) {
    if (!this.db) return [...this.tmpDrafts.values()].filter((x) => x.area === area)
    const tx = this.db.transaction('drafts')
    return (await request(tx.objectStore('drafts').getAll(IDBKeyRange.bound(area + '|', area + '|\uffff'))))
      .filter((x) => !x.probe)
      .sort((a, b) => b.at - a.at)
  }
  async draft(id, value = null) {
    if (!this.db) return value ? this.tmpDrafts.set(id, value) : this.tmpDrafts.delete(id)
    const tx = this.db.transaction('drafts', 'readwrite', { durability: 'strict' }),
      done = complete(tx),
      store = tx.objectStore('drafts')
    if (value) store.put(value)
    else store.delete(id)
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
