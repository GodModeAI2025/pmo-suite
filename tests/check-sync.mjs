import assert from 'node:assert/strict'
import {
  suite,
  go,
  click,
  ok,
  act,
  start,
  reload,
  backup,
  row,
  dialog,
  close,
  select,
  expectText,
  type,
  input,
  closed,
  getMain,
  watch,
  readDownload,
} from './checks.mjs'
import { makeService } from './team-fixture.mjs'

const change = async (p, id, text, save = true) => {
  await go(p, 'projects')
  await click(getMain(p), 'project', id)
  await click(getMain(p), 'edit', 'projects:' + id)
  await type(p, 'title', text)
  if (save) await select(p)
}
const expectProject = (p, id, name) => expectText(act(getMain(p), 'project', id).first(), name)
const named = async (p, id, text) => {
  await go(p, 'projects')
  await expectProject(p, id, text)
}
const savedDraft = async (p) => expectText(dialog(p).locator('.form-state'), 'Entwurf im Browser gesichert')
export async function together(kind, url, local = false) {
  await suite(kind, local ? 'dateifenster' : 'browserfenster', async ({ context, note, screenshot }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    const original = await backup(p)
    const q = await ctx.newPage()
    await start(q, url)
    assert.equal((await backup(q)).id, original.id)
    await go(q, 'projects')
    await change(p, 'p1', 'Kundenportal Nord')
    await q.bringToFront()
    await expectProject(q, 'p1', 'Kundenportal Nord')
    note('Neue Bezeichnung in zweitem Fenster ohne Neuladen')
    await go(p, 'projects')
    await change(q, 'p2', 'Lager West')
    await p.bringToFront()
    await expectProject(p, 'p2', 'Lager West')
    note('Gegenrichtung ohne Neuladen')
    await change(q, 'p3', 'Entwurf Süd', false)
    await savedDraft(q)
    await change(p, 'p4', 'Energie West')
    await q.bringToFront()
    await p.waitForTimeout(1620)
    assert.equal(await input(q, 'title').inputValue(), 'Entwurf Süd')
    await select(q)
    await p.bringToFront()
    await named(p, 'p3', 'Entwurf Süd')
    const a = await backup(p),
      b = await backup(q)
    assert.deepEqual(a, b)
    assert.equal(row(a, 'projects', 'p4').title, 'Energie West')
    assert.equal(a.rev, original.rev + 4)
    note('Offener Entwurf bleibt trotz anderem Projekt erhalten. Beide Exporte stimmen überein.', a.rev)
    await change(p, 'p2', 'Erster Entwurf', false)
    await change(q, 'p2', 'Zweiter Entwurf', false)
    await select(p)
    await q.bringToFront()
    await expectText(watch(q), 'inzwischen geändert')
    await select(q, 'record', false)
    await expectText(watch(q), 'Entwurf')
    assert.equal(await input(q, 'title').inputValue(), 'Zweiter Entwurf')
    await screenshot(q, 'konflikt')
    await q.keyboard.press('Escape')
    await ok(q, false)
    assert.equal(await input(q, 'title').inputValue(), 'Zweiter Entwurf')
    await q.keyboard.press('Escape')
    await ok(q)
    await closed(q)
    const c = await backup(q)
    assert.equal(row(c, 'projects', 'p2').title, 'Erster Entwurf')
    assert.equal(c.rev, b.rev + 1)
    await reload(p)
    assert.deepEqual(c, await backup(p))
    note('Gleichzeitige Bearbeitung desselben Projekts schützt fremde Änderung und offenen Entwurf')
    await click(p, 'copies')
    await click(dialog(p), 'recover', '0')
    await ok(p)
    await p
      .locator('#side .workspace')
      .filter({ hasText: 'Stand ' + a.rev })
      .waitFor()
    const past = await backup(p)
    assert.equal(past.rev, a.rev)
    assert.notEqual(past.id, a.id)
    assert.deepEqual(past.projects, a.projects)
    assert.deepEqual(await backup(q), c)
    note('Vorgängerversion in eigener Kopie geöffnet, laufendes Fenster bleibt im Ursprungsbestand')
    // A saved change should also be in the first download immediately after switching windows.
    await go(q, 'settings')
    const r = await ctx.newPage()
    await start(r, url)
    await click(r, 'areas')
    await click(dialog(r), 'switchArea', c.id)
    await change(r, 'p5', 'Freigabe vor Export')
    const downloaded = await readDownload(q, () => click(getMain(q), 'backup'))
    assert.equal(row(JSON.parse(downloaded.bytes), 'projects', 'p5').title, 'Freigabe vor Export')
    note('Erster Export im bereits geöffneten Fenster enthält die gerade gespeicherte Änderung')
  })
}

export async function recovery(kind, url, local = false) {
  await suite(kind, local ? 'dateirettung' : 'wiederanlauf', async ({ context, note, screenshot }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    await click(p, 'help')
    await click(p, 'probe')
    await expectText(p.locator('#probe'), 'Hintergrundverarbeitung')
    await expectText(p.locator('#probe tr').filter({ hasText: 'IndexedDB' }), 'Verfügbar')
    await screenshot(p, 'browsertest')
    await close(p)
    await change(p, 'p1', 'Vor dem Abbruch gespeichert')
    await go(p, 'time')
    await click(getMain(p), 'new', 'timers:')
    await type(p, 'note', 'Laufende Erfassung')
    await select(p)
    const stamp = await p.locator('[data-clock]').first().getAttribute('data-clock')
    await go(p, 'tasks')
    await click(getMain(p), 'new', 'tasks:')
    const title = 'Ungesicherte Arbeit mit Umlauten ß'
    await type(p, 'title', title)
    await type(p, 'body', 'Zeile 1\nZeile 2')
    await type(p, 'checks', '[x] Erledigt\n[ ] Offen')
    await savedDraft(p)
    const crash = kind === 'chromium'
    if (crash) {
      const channel = await ctx.newCDPSession(p)
      const ready = p.waitForEvent('crash')
      const command = channel.send('Page.crash').catch(() => {})
      await ready
      await p.close()
      await command
    } else await p.close()
    const q = await ctx.newPage()
    await start(q, url)
    await expectText(dialog(q), 'Ungespeicherte Entwürfe')
    await expectText(dialog(q), title)
    await screenshot(q, 'entwurf')
    await click(dialog(q), 'resume', '0')
    assert.equal(await input(q, 'title').inputValue(), title)
    assert.equal(await input(q, 'body').inputValue(), 'Zeile 1\nZeile 2')
    await select(q)
    await reload(q)
    await expectText(getMain(q), 'Vor dem Abbruch gespeichert')
    const s = await backup(q)
    assert.equal(s.timers.length, 1)
    assert.equal(s.timers[0].started, +stamp)
    assert.equal(s.tasks.filter((x) => x.title === title).length, 1)
    assert.deepEqual(
      s.tasks.find((t) => t.title === title).checks.map((x) => x.done),
      [true, false]
    )
    await click(q, 'drafts')
    await expectText(dialog(q), 'Keine offenen Entwürfe')
    note(
      crash
        ? 'Chrome-Renderer mit Page.crash beendet. Gespeicherter Stand, bestätigter Entwurf und Stoppuhr wiederhergestellt.'
        : 'Tab geschlossen. Gespeicherter Stand, Entwurf und Stoppuhr wiederhergestellt.',
      { rev: s.rev, crash, started: +stamp }
    )
  })
}

const openTeam = async (p, team, url) => {
  await start(p, url)
  await go(p, 'more')
  await click(p, 'team')
  await type(p, 'server', url)
  await type(p, 'key', team.token)
  await select(p, 'teamForm', false)
  await ok(p)
  await expectText(p.locator('#notice'), team.name)
  await closed(p)
  const stored = await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
  assert.ok(!stored.includes(team.token))
}
export async function team(kind) {
  const service = await makeService()
  try {
    const { url, invite, owner, cli } = service
    const reader = invite('Lesen', 'Blick ins Projekt')
    const co = invite('Team', 'Team Zwei')
    await suite(kind, 'team', async ({ context, note }) => {
      const [p, q, r] = await Promise.all(
        [1, 2, 3].map(async () => {
          const ctx = await context()
          return ctx.newPage()
        })
      )
      await openTeam(p, owner, url)
      await openTeam(q, co, url)
      await openTeam(r, reader, url)
      await go(r, 'projects')
      assert.equal(await act(getMain(r), 'new').count(), 0)
      await go(r, 'webmcp')
      assert.equal(await act(r, 'mcpOn').count(), 0)
      await go(r, 'reports')
      assert.equal(await act(getMain(r), 'export').count(), 0)
      await go(q, 'tasks')
      assert.ok(await act(getMain(q), 'new').count())
      await go(q, 'projects')
      assert.equal(await act(getMain(q), 'new').count(), 0)
      note(
        'Getrennte Browserprofile für Leitung, Team und Lesen. Keine Speicherung der Zugangscodes in localStorage oder sessionStorage.'
      )
      await go(r, 'projects')
      await change(p, 'p1', 'Gemeinsames Vorhaben')
      await expectProject(r, 'p1', 'Gemeinsames Vorhaben')
      await expectProject(q, 'p1', 'Gemeinsames Vorhaben')
      await go(q, 'tasks')
      await click(getMain(q), 'new', 'tasks:')
      await type(q, 'title', 'Gemeinsamer Teamentwurf')
      await change(p, 'p4', 'Weitere Planung durch Leitung')
      await p.waitForTimeout(1650)
      assert.equal(await input(q, 'title').inputValue(), 'Gemeinsamer Teamentwurf')
      await select(q)
      await go(p, 'tasks')
      await getMain(p).getByText('Gemeinsamer Teamentwurf', { exact: true }).first().waitFor()
      const complete = await backup(p)
      assert.equal(complete.rev, 3)
      assert.equal(row(complete, 'projects', 'p4').title, 'Weitere Planung durch Leitung')
      assert.ok(complete.history[0].who === co.name && complete.history[1].who === owner.name)
      note(
        'Zwei unabhängige Änderungen und automatischer Abgleich in beide Richtungen mit Zuordnung zur angemeldeten Rolle'
      )
      await click(p, 'disconnect')
      assert.equal((await backup(p)).rev, 0)
      await reload(q)
      assert.ok(!(await p.locator('#notice').innerText()).includes(owner.name))
      assert.equal((await backup(q)).rev, 0)
      note('Trennen und Neuladen führen zum lokalen Bereich zurück. Teamdaten bleiben auf dem Teamdienst.')
      cli('revoke', '--id', reader.id)
      await expectText(r.locator('#toast'), 'widerrufen')
      await r.locator('#notice').filter({ hasText: reader.name }).waitFor({ state: 'hidden' })
      assert.equal((await backup(r)).rev, 0)
      note('Widerruf beendet den Zugriff beim nächsten Abgleich')
    })
  } finally {
    await service.close()
  }
}
