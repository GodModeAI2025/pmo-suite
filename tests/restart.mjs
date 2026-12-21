// Separate browser processes with disposable, persistent test profiles.
import { chromium, webkit, firefox } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  fileURL,
  server,
  version,
  store,
  start,
  go,
  getMain,
  act,
  click,
  select,
  pick,
  input,
  type,
  backup,
  expectText,
  ok,
  close,
} from './checks.mjs'
const app = await server()
const log = { html: version, started: new Date(), runs: [] }
async function restart(kind, url) {
  const label = url === fileURL ? 'Datei' : 'Web'
  const stat = { kind, label }
  const folder = await mkdtemp(join(tmpdir(), 'pmo-testprofile-'))
  const engine = { chromium, webkit, firefox }[kind]
  let ctx
  async function launch() {
    const profile = await engine.launchPersistentContext(folder, {
      locale: 'de-DE',
      timezoneId: 'Europe/Berlin',
      reducedMotion: 'reduce',
      acceptDownloads: true,
      ...(kind === 'chromium'
        ? {
            ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
            args: ['--enable-features=WebMCP'],
          }
        : {}),
    })
    ctx = profile
    stat.version = profile.browser()?.version()
    const p = profile.pages()[0] || (await profile.newPage())
    p.setDefaultTimeout(7500)
    await start(p, url)
    return p
  }
  try {
    const a = await launch()
    const first = await backup(a)
    await go(a, 'home')
    await click(getMain(a), 'custom')
    await pick(a, 'scope', 'pf1')
    await pick(a, 'months', '12')
    await type(a, 'saveAs', 'Montagsrunde')
    await select(a, 'display')
    await go(a, 'projects')
    await click(getMain(a), 'project', 'p1')
    await click(getMain(a), 'edit', 'projects:p1')
    const name = 'Stand vor Neustart · ' + kind + ' · ' + label
    await type(a, 'title', name)
    await select(a)
    const expected = await backup(a)
    assert.equal(expected.rev, first.rev + 1)
    assert.equal(expected.projects.find((x) => x.id === 'p1').title, name)
    if (kind === 'chromium') {
      await go(a, 'webmcp')
      await click(a, 'mcpOn', 'read')
      await ok(a)
      await a.waitForFunction(async () => (await document.modelContext.getTools()).length === 11)
      stat.activeBefore = 11
    }
    await ctx.close()
    ctx = null
    const p = await launch()
    if (kind === 'chromium') {
      stat.activeAfter = await p.evaluate(async () => (await document.modelContext.getTools()).length)
      assert.equal(stat.activeAfter, 0)
    }
    const after = await backup(p)
    assert.deepEqual(after, expected, 'Sicherung weicht nach Browserneustart ab.')
    await go(p, 'home')
    await click(getMain(p), 'custom')
    await expectText(p.locator('#myDashboards'), 'Montagsrunde')
    await act(p, 'loadView').click()
    assert.equal(await input(p, 'months').inputValue(), '12')
    assert.equal(await input(p, 'scope').inputValue(), 'pf1')
    await select(p, 'display')
    await expectText(act(getMain(p), 'project', 'p1').first(), name)
    await click(p, 'custom')
    await close(p)
    stat.saved = { title: name, rev: after.rev, view: 'Montagsrunde', months: 12, scope: 'pf1' }
    stat.passed = true
    console.log(kind, label, 'OK')
  } catch (e) {
    stat.passed = false
    stat.error = e.message.slice(0, 320)
    process.exitCode = 1
    console.error(kind, label, stat.error)
  } finally {
    log.runs.push(stat)
    if (ctx) await ctx.close()
    await rm(folder, { recursive: true, force: true, maxRetries: 4 })
    store('Neustart.json', JSON.stringify(log, null, 2))
  }
}
try {
  for (const kind of ['chromium', 'webkit', 'firefox'])
    for (const url of [fileURL, app.url]) await restart(kind, url)
} finally {
  await app.close()
  log.ended = new Date()
  store('Neustart.json', JSON.stringify(log, null, 2))
}
