// Optional, explicitly started service. One database is one shared workspace.
import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { randomBytes, createHash } from 'node:crypto'
import { emptyState, grants, assert, uid } from '../src/core.js'
import { parseBackup, transact, Conflict, MAXJSON } from '../src/schema.js'
import { demoState } from '../src/demo.js'
import { feed } from './odata.mjs'
const args = process.argv.slice(2),
  action = args.shift() || 'serve'
const opt = (k, d = '') => (args.includes('--' + k) ? args[args.indexOf('--' + k) + 1] : d)
const folder = resolve(process.env.PMO_DATA || 'data'),
  dbFile = resolve(folder, 'team.sqlite')
const digest = (s) => createHash('sha256').update(s).digest('hex')
const initialRoles = {
  Leitung: grants,
  Projektleitung: ['plan', 'structure', 'staff', 'time', 'money', 'risks', 'discuss', 'ideas', 'export'],
  Team: ['plan', 'time', 'discuss', 'ideas', 'risks'],
  Controlling: ['money', 'export'],
  Lesen: [],
  Bericht: ['export'],
}
process.umask(0o077)
mkdirSync(folder, { recursive: true })
const db = new DatabaseSync(dbFile)
db.exec(
  'PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3500;CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS versions(rev INTEGER PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS roles (name TEXT PRIMARY KEY, rights TEXT NOT NULL); CREATE TABLE IF NOT EXISTS members(id TEXT PRIMARY KEY,name TEXT NOT NULL,role TEXT NOT NULL REFERENCES roles(name),digest TEXT UNIQUE NOT NULL);'
)
const load = () => db.prepare('SELECT * FROM state WHERE id=1').get()
const roles = () => db.prepare('SELECT name,rights FROM roles').all()
const getMember = (hashed) =>
  db
    .prepare(
      'SELECT members.id,members.name,role,rights FROM members JOIN roles ON roles.name=members.role WHERE digest=?'
    )
    .get(hashed)
const validName = (name) => name && name.trim() && name.length < 80 && !/[\r\n\x00]/.test(name)
function invite(name, role) {
  assert(validName(name) && roles().some((r) => r.name === role), 'Name oder Rolle ist ungültig.')
  const token = randomBytes(32).toString('base64url'),
    id = uid('u')
  db.prepare('INSERT INTO members(id,name,role,digest) VALUES(?,?,?,?)').run(id, name, role, digest(token))
  console.log(JSON.stringify({ name, role, id, token }))
}
function begin(fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const x = fn()
    db.exec('COMMIT')
    return x
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
function save(data, actor) {
  return begin(() => {
    const row = load(),
      prev = JSON.parse(row.data)
    if (!data || prev.id !== data.id || (data.revision != null && data.revision !== prev.rev))
      throw new Conflict('Ein anderer Bereich ist aktiv. Bitte erneut verbinden.')
    const next = transact(prev, data.ops, { who: actor.name, rights: JSON.parse(actor.rights) })
    db.prepare('INSERT INTO versions(rev,data) VALUES(?,?)').run(prev.rev, row.data)
    db.prepare('DELETE FROM versions WHERE rev < ?').run(next.rev - 10)
    db.prepare('UPDATE state SET data=?,rev=? WHERE id=1').run(JSON.stringify(next), next.rev)
    return next
  })
}
async function body(req) {
  assert(req.headers['content-type']?.split(';')[0] === 'application/json', 'JSON erforderlich.')
  const chunks = []
  let len = 0
  for await (const c of req) {
    len += c.length
    assert(len <= MAXJSON, 'Die Anfrage ist zu groß.')
    chunks.push(c)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    throw new Error('Ungültige JSON-Daten.')
  }
}
function serve() {
  const port = Number(process.env.PORT ?? 4492)
  const root = process.env.PMO_PUBLIC_URL
    ? new URL(process.env.PMO_PUBLIC_URL).origin
    : 'http://127.0.0.1:' + port
  const origins = (process.env.PMO_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
  const pages = new Map(
    ['index.html', 'ms-auth.html'].map((n) => ['/' + n, readFileSync(new URL('../' + n, import.meta.url))])
  )
  const handler = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Frame-Options', 'DENY')
    const send = (status, value, content = 'application/json;charset=utf-8') => {
      res.writeHead(status, { 'Content-Type': content })
      res.end(
        status === 204
          ? ''
          : typeof value === 'string' || Buffer.isBuffer(value)
            ? value
            : JSON.stringify(value)
      )
    }
    const origin = req.headers.origin
    let rootUrl = port ? root : 'http://127.0.0.1:' + handler.address().port
    if (origin && ![rootUrl, ...origins].includes(origin))
      return send(403, { error: 'Seitenadresse nicht freigegeben.' })
    if (origin) {
      res.setHeader('Vary', 'Origin')
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type')
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    }
    if (req.method === 'OPTIONS') return send(204)
    try {
      const url = new URL(req.url, rootUrl)
      if (url.origin !== rootUrl) return send(400, { error: 'Ungültige Adresse.' })
      const path = url.pathname
      if (req.method === 'GET' && (path === '/' || pages.has(path)))
        return send(200, pages.get(path === '/' ? '/index.html' : path), 'text/html;charset=utf-8')
      const odata = path.startsWith('/odata/') || path === '/odata'
      if (path === '/odata') {
        res.writeHead(308, { Location: '/odata/' })
        return res.end()
      }
      if (!['/api/state', '/api/change'].includes(path) && !odata)
        return send(404, { error: 'Nicht gefunden.' })
      const h = req.headers.authorization || ''
      const token = h.startsWith('Bearer ')
        ? h.slice(7)
        : odata && h.startsWith('Basic ')
          ? Buffer.from(h.slice(6), 'base64').toString('utf8').split(':')[1]
          : ''
      const actor = token && getMember(digest(token))
      if (!actor) {
        if (odata) res.setHeader('WWW-Authenticate', 'Basic realm="PMO-Berichte"')
        return send(401, { error: 'Zugang ungültig oder widerrufen.' })
      }
      let rights = JSON.parse(actor.rights)
      if (odata) {
        if (!rights.includes('export') || req.method !== 'GET')
          return send(403, { error: 'Export nicht freigegeben.' })
        res.setHeader('OData-Version', '4.0')
        return feed(JSON.parse(load().data), path.slice('/odata/'.length), url, send)
      }
      if (actor.role === 'Bericht')
        return send(403, { error: 'Dieser Zugang ist auf den OData-Feed beschränkt.' })
      const reply = (state, who) =>
        send(200, { who: who.name, role: who.role, rights: JSON.parse(who.rights), state })
      if (path === '/api/state' && req.method === 'GET') {
        const rev = db.prepare('SELECT rev FROM state WHERE id=1').get().rev
        if (url.searchParams.get('since') === String(rev)) return send(204)
        return reply(JSON.parse(load().data), actor)
      }
      if (path === '/api/change' && req.method === 'POST') {
        const parsed = await body(req)
        const current = getMember(digest(token))
        if (!current) return send(401, { error: 'Zugang widerrufen.' })
        return reply(save(parsed, current), current)
      }
      return send(405, { error: 'Methode nicht erlaubt.' })
    } catch (error) {
      if (error instanceof Conflict) return send(409, { error: error.message })
      if (error.code?.startsWith('ERR_SQLITE')) return send(500, { error: 'Speichern nicht möglich.' })
      return send(400, { error: error instanceof TypeError ? 'Ungültige Daten.' : error.message })
    }
  })
  handler.listen(port, '127.0.0.1', () =>
    console.log(JSON.stringify({ listening: 'http://127.0.0.1:' + handler.address().port }))
  )
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => {
      handler.close(() => db.close())
    })
}
try {
  if (action === 'init') {
    assert(!load(), 'Dieser Bereich existiert bereits.')
    const s = opt('file')
      ? parseBackup(readFileSync(opt('file'), 'utf8'))
      : args.includes('--demo')
        ? demoState()
        : emptyState(opt('name', 'Projektbüro'))
    assert(validName(s.name), 'Bitte einen kürzeren Namen verwenden.')
    begin(() => {
      db.prepare('INSERT INTO state(id,rev,data) VALUES(1,?,?)').run(s.rev, JSON.stringify(s))
      for (const [name, rights] of Object.entries(initialRoles))
        db.prepare('INSERT INTO roles VALUES(?,?)').run(name, JSON.stringify(rights))
      invite('Projektbüro', 'Leitung')
    })
  } else {
    assert(load(), 'Zuerst node server/team.mjs init ausführen.')
    if (action === 'invite') invite(opt('name'), opt('role', 'Lesen'))
    else if (action === 'members')
      console.log(JSON.stringify(db.prepare('SELECT id,name,role FROM members').all()))
    else if (action === 'roles') console.log(JSON.stringify(roles()))
    else if (action === 'revoke') {
      assert(db.prepare('DELETE FROM members WHERE id=?').run(opt('id')).changes === 1, 'Zugang unbekannt.')
      console.log('Widerrufen.')
    } else if (action === 'role') {
      const key = opt('name'),
        rights = opt('rights').split(',').filter(Boolean)
      assert(
        validName(key) && !['Leitung', 'Bericht'].includes(key) && rights.every((x) => grants.includes(x)),
        'Rollenname oder Recht ungültig.'
      )
      assert(roles().some((r) => r.name === key) || roles().length < 10, 'Maximal zehn Rollen pro Bereich.')
      begin(() => {
        db.prepare('INSERT OR REPLACE INTO roles VALUES(?,?)').run(key, JSON.stringify(rights))
        const state = JSON.parse(load().data)
        state.rev++
        db.prepare('UPDATE state SET rev=?,data=? WHERE id=1').run(state.rev, JSON.stringify(state))
      })
    } else if (action === 'backup') {
      const row = opt('rev')
        ? db.prepare('SELECT data FROM versions WHERE rev=?').get(Number(opt('rev')))
        : load()
      assert(row, 'Version nicht gefunden.')
      writeFileSync(opt('file', 'pmo-' + Date.now() + '.json'), row.data, { flag: 'wx' })
    } else if (action === 'serve') serve()
    else throw new Error('Befehle sind init, invite, members, revoke, role, roles, backup und serve.')
  }
  if (action !== 'serve') db.close()
} catch (e) {
  console.error(e.message)
  db.close()
  process.exitCode = 1
}
