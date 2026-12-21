import { chromium, webkit, firefox } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

export const sha = (data) => createHash('sha256').update(data).digest('hex')
const file = resolve('index.html')
export const fileURL = pathToFileURL(file).href
export const version = sha(read(file))
const evidence = process.env.QA_DIR
if (evidence) mkdirSync(evidence, { recursive: true })
const safe = (s) => s.replace(/[^A-Z0-9._-]/gi, '-')
export function store(name, buffer) {
  if (!evidence) return
  write(join(evidence, safe(name)), buffer)
}
export async function server() {
  if (process.env.PMO_TEST_URL) return { url: process.env.PMO_TEST_URL, close() {} }
  const processHandle = spawn(process.execPath, ['tools/preview.mjs'], {
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  try {
    const [line] = await Promise.race([
      once(processHandle.stdout, 'data'),
      once(processHandle, 'exit').then(() => {
        throw Error('Keine Vorschau')
      }),
    ])
    const url = String(line).match(/http:\/\/127\.0\.0\.1:\d+\//)[0]
    assert.equal(
      sha(Buffer.from(await (await fetch(url)).arrayBuffer())),
      version,
      'HTML stimmt nicht überein'
    )
    return {
      url,
      async close() {
        if (processHandle.exitCode === null) {
          processHandle.kill()
          await once(processHandle, 'exit')
        }
      },
    }
  } catch (e) {
    if (processHandle.exitCode === null) processHandle.kill()
    throw e
  }
}
export async function suite(kind, label, run, { mcp = false, intercepted = [] } = {}) {
  const b = await { chromium, webkit, firefox }[kind].launch(
      kind === 'chromium'
        ? {
            ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
            args: mcp ? ['--enable-features=WebMCP'] : [],
          }
        : {}
    ),
    prefix = kind + '-' + label
  const result = {
    kind,
    version: b.version(),
    name: label,
    start: new Date(),
    html: version,
    tests: [],
    errors: [],
    external: [],
  }
  const note = (title, details = true) => {
    result.tests.push({ title, details })
  }
  const noteError = (e) => {
    result.errors.push(e.message || String(e))
    if (process.env.QA_VERBOSE) console.error(String(e).slice(0, 350))
  }
  const listen = (pg) => {
    pg.setDefaultTimeout(5800)
    pg.setDefaultNavigationTimeout(12000)
    pg.on('pageerror', noteError)
    pg.on('request', (req) => {
      const u = new URL(req.url())
      if (
        ['http:', 'https:'].includes(u.protocol) &&
        !['localhost', '127.0.0.1'].includes(u.hostname) &&
        (!process.env.PMO_TEST_URL || u.origin !== new URL(process.env.PMO_TEST_URL).origin) &&
        !intercepted.includes(u.origin) &&
        !result.external.includes(u.origin)
      )
        result.external.push(u.origin)
    })
    pg.on('console', (m) => {
      if (process.env.QA_VERBOSE && ['warning', 'error'].includes(m.type()))
        console.log(m.type(), m.text().slice(0, 140))
    })
  }
  const context = async (options = {}) => {
    const ctx = await b.newContext({
      locale: 'de-DE',
      timezoneId: 'Europe/Berlin',
      viewport: { width: 1440, height: 960 },
      reducedMotion: 'reduce',
      acceptDownloads: true,
      colorScheme: 'light',
      ...options,
    })
    ctx.on('page', listen)
    return ctx
  }
  const screenshot = async (pg, label, fullPage = false) => {
    if (evidence)
      store(
        prefix + '-' + label + '.png',
        await pg.screenshot({ fullPage, timeout: 8500, animations: 'disabled' })
      )
  }
  const save = (path, buffer) => store(prefix + '-' + path, buffer)
  try {
    await run({ context, note, screenshot, save, b, kind })
    assert.deepEqual(result.errors, [], 'Unbehandelte Browserfehler')
    assert.deepEqual(result.external, [], 'Unerwartete externe Netzwerkziele')
    assert.ok(result.tests.length > 0)
    result.ok = true
    console.log(prefix, result.tests.length, 'OK')
  } catch (e) {
    result.ok = false
    result.reason = e.message
    console.error('Fehler in', prefix, 'nach', result.tests.at(-1)?.title)
    let i = 0
    for (const ctx of b.contexts())
      for (const pg of ctx.pages()) {
        try {
          console.error(
            (
              await pg
                .locator('#main h1, dialog[open] h2, #modalError:not([hidden]), #toast:not([hidden])')
                .allTextContents()
            )
              .join(' / ')
              .slice(0, 340)
          )
          if (!['team', 'graph'].includes(label)) await screenshot(pg, 'fehler-' + ++i)
        } catch {}
      }
    throw e
  } finally {
    result.end = new Date()
    store(prefix + '.json', JSON.stringify(result, null, 2))
    await b.close()
  }
}
export const nav = (p, id) => p.locator('#side .navbtn[data-id="' + id + '"]')
export async function go(p, id) {
  if (
    await p.evaluate(
      () =>
        matchMedia('(max-width: 930px)').matches &&
        !document.querySelector('#frame').classList.contains('nav-open')
    )
  )
    await click(p, 'toggleNav')
  await nav(p, id).click()
  await p.locator('#side .navbtn[data-id="' + id + '"][aria-current=page]').waitFor({ state: 'attached' })
  await p.locator('#main h1').waitFor()
}
export const act = (p, key, id) =>
  p.locator('[data-act="' + key + '"]' + (id === undefined ? '' : '[data-id="' + id + '"]'))
export const click = (p, key, id) => act(p, key, id).first().click()
export const choose = (p, k, v) =>
  p
    .locator('#main [data-filter="' + k + '"]')
    .first()
    .selectOption(v)
export const input = (p, name) => p.locator('#dialog [name="' + name + '"]')
export const type = (p, name, text) => input(p, name).fill(String(text))
export const pick = (p, name, id) => input(p, name).selectOption(id)
export async function select(p, form = 'record', wait = true) {
  await p.locator('button[form="' + form + '"]').click()
  if (wait) await closed(p)
}
export const closed = (p) => p.locator('#dialog').waitFor({ state: 'hidden' })
export const close = async (p) => {
  await p.locator('#dialog .modal-head [data-act="close"]').click()
  await closed(p)
}
export const ok = (p, yes = true, id = 'choice') =>
  p.locator('#' + id + ' [data-' + (yes ? 'ok' : 'no') + ']').click()
export const expectText = async (loc, content) => {
  await loc.filter({ hasText: content }).first().waitFor()
  assert.ok((await loc.innerText()).includes(content), 'Gesuchter Text fehlt · ' + content)
}
export async function start(p, url) {
  await p.goto(url)
  await p.locator('#main .heading h1').waitFor()
  await p.evaluate(() => document.fonts.ready)
  assert.match(await p.title(), /Übersicht/)
}
export async function reload(p) {
  await p.reload()
  await p.locator('#main .heading h1').waitFor()
}
export const readDownload = async (p, run) => {
  const [download] = await Promise.all([p.waitForEvent('download'), run()])
  assert.equal(await download.failure(), null)
  return { name: download.suggestedFilename(), bytes: read(await download.path()) }
}
export const upload = async (p, run, file) => {
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), run()])
  await chooser.setFiles(file)
}
export async function backup(p) {
  await go(p, 'settings')
  const { name, bytes } = await readDownload(p, () => click(p, 'backup'))
  assert.match(name, /\.json$/)
  const s = JSON.parse(bytes.toString())
  assert.equal(s.schema, 1)
  return s
}
export const row = (s, k, id) => {
  let r = s[k].find((r) => r.id === id)
  assert.ok(r, 'Zeile fehlt · ' + k + ' / ' + id)
  return r
}
export const getMain = (p) => p.locator('#main')
export const dialog = (p) => p.locator('#dialog')
export const mainAction = (p, key, id) => act(getMain(p), key, id)
export const watch = (p) => p.locator('#modalError:not([hidden])')
