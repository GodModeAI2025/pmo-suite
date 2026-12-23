// Real browser actions, fresh profiles, fictional data and no live Microsoft tenant.
import { fileURL, server, version, store } from './checks.mjs'
import { keys } from './check-keys.mjs'
import { layout } from './check-layout.mjs'
import { plan } from './check-plan.mjs'
import { collab, finance } from './check-work.mjs'
import { views } from './check-views.mjs'
import { scenario } from './check-scenario.mjs'
import { sales } from './check-sales.mjs'
import { exchange, reports } from './check-exchange.mjs'
import { together, recovery, team } from './check-sync.mjs'
import { office, graphTest } from './check-office.mjs'
import * as schutz from './check-schutz.mjs'
import { native, preview, conflict } from './check-webmcp.mjs'
const args = process.argv.slice(2)
const full = args.includes('--full')
if (args.some((a) => a !== '--full' && !a.startsWith('--only=')))
  throw Error('Nutze --full oder --only=chromium,webkit,firefox.')
const engines =
  args
    .find((x) => x.startsWith('--only='))
    ?.slice(7)
    .split(',') || (full ? ['chromium', 'webkit', 'firefox'] : ['chromium'])
if (!engines.every((e) => ['chromium', 'webkit', 'firefox'].includes(e))) throw Error('Unbekannter Browser')
const app = await server()
const url = app.url
const state = { html: version, mode: full ? 'full' : 'compact', engines, started: new Date(), runs: [] }
const tasks = []
for (const kind of engines) {
  const chrome = kind === 'chromium',
    safari = kind === 'webkit'
  const loc = safari ? fileURL : url
  const test = (label, fn) => tasks.push({ kind, label, fn })
  const screen = (width, dark = false, local = false, zoom = 100, audit = false) =>
    test('Ansicht ' + width + ' ' + zoom + ' %' + (local ? ' Datei' : ' Web'), () =>
      layout(kind, local ? fileURL : url, { width, dark, local, zoom, audit })
    )
  screen(1440, false, false, 100, chrome)
  if (chrome) {
    test('WebMCP', () => native(url))
    test('WebMCP und Versionswechsel', () => conflict(url))
  }
  test('Werkzeugvorschau', () => preview(kind, loc))
  test('Planung', () => plan(kind, loc))
  test('Zusammenarbeit', () => collab(kind, loc))
  test('Finanzen', () => finance(kind, loc))
  test('Eigene Ansichten', () => views(kind, loc, safari ? 320 : 1440))
  test('Budgetvergleich', () => scenario(kind, loc, safari ? 320 : 1440))
  test('Vertrieb', () => sales(kind, loc, safari ? 320 : 1440))
  test('Datenaustausch', () => exchange(kind, loc))
  test('Berichte', () => reports(kind, loc))
  test('Zwei Fenster', () => together(kind, url))
  test('Wiederanlauf', () => recovery(kind, url))
  test('Kennwortschutz', () => schutz.protection(kind, loc))
  test('Kennwortschutz bei Störfällen', () => schutz.incidents(kind, loc))
  test('Kennwortschutz und eigene Ansichten', () => schutz.viewsMove(kind, loc))
  test('Kennwortschutz bei vollem Speicher', () => schutz.fullStorage(kind, loc))
  test('Kennwortschutz im alten Fenster', () => schutz.oldWindow(kind, url))
  test('Kennwortschutz beim Sperren', () => schutz.slowLock(kind, url))
  test('Kennwortschutz bei offener Eingabe', () => schutz.lateInput(kind, url))
  test('Kennwortschutz bei beschädigtem Bereich', () => schutz.damagedArea(kind, loc))
  test('Kennwortschutz mit mehreren Fenstern', () => schutz.severalWindows(kind, loc))
  test('Kennwortschutz bei stummer Blockade', () => schutz.silentBlock(kind, url))
  test('Kennwortschutz ohne Antwort', () => schutz.noAnswer(kind, url))
  test('Verschlüsselte Sicherung', () => schutz.sealedBackup(kind, loc))
  test('Teamdienst', () => team(kind))
  if (!process.env.PMO_TEST_URL) {
    test('Outlook mit Testdaten', () => office(kind))
    test('Microsoft Graph mit Testdaten', () => graphTest(kind, url))
  }
  if (full) {
    test('Tastatur 320', () => keys(kind, fileURL, 320))
    test('Tastatur 390', () => keys(kind, url, 390))
    screen(320, true, true)
    screen(390, true, false, 100, chrome)
    screen(820, false, true)
    screen(1024, true, false, 130)
    test('Zwei Dateifenster', () => together(kind, fileURL, true))
    test('Wiederanlauf als Datei', () => recovery(kind, fileURL, true))
  }
}
console.log('PMO Suite', version, tasks.length, 'Prüfprogramme')
try {
  for (const { kind, label, fn } of tasks) {
    const log = { kind, label, start: new Date() }
    try {
      await fn()
      log.passed = true
    } catch (e) {
      log.passed = false
      log.reason = e.message
      console.error(kind, label, e)
      process.exitCode = 1
    }
    log.end = new Date()
    state.runs.push(log)
    store('Uebersicht.json', JSON.stringify(state, null, 2))
  }
} finally {
  await app.close()
  state.completed = new Date()
  store('Uebersicht.json', JSON.stringify(state, null, 2))
}
console.log(state.runs.filter((r) => r.passed).length, 'von', tasks.length, 'Prüfprogrammen bestanden')
