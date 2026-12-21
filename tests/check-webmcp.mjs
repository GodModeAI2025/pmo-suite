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
  getMain,
  type,
} from './checks.mjs'
import { tools } from '../src/tools.js'
import { addDays } from '../src/core.js'

const list = (p) =>
  p.evaluate(async () => {
    const api = document.modelContext
    if (!api?.executeTool || !api?.getTools)
      throw Error('Keine native WebMCP-API mit Tester-Unterstützung verfügbar')
    return (await api.getTools())
      .map((t) => ({
        name: t.name,
        read: t.annotations.readOnlyHint,
        untrusted: t.annotations.untrustedContentHint,
        consequential: t.annotations.consequentialHint,
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  })
const call = (p, name, args = {}) =>
  p.evaluate(
    async ([name, args]) => {
      const api = document.modelContext,
        t = (await api.getTools()).find((x) => x.name === name)
      return JSON.parse(await api.executeTool(t, args))
    },
    [name, args]
  )
async function enable(p, id, n) {
  await go(p, 'webmcp')
  await click(p, 'mcpOn', id)
  await ok(p)
  await p.getByText(n + ' Werkzeuge aktiv', { exact: true }).waitFor()
  const actual = await list(p)
  assert.equal(actual.length, n)
  for (const x of actual) {
    const tool = tools.find((t) => t.name === x.name)
    assert.ok(tool)
    assert.equal(x.read, !tool.table)
    assert.equal(x.untrusted, true)
    assert.equal(x.consequential, !!tool.table)
  }
  return actual
}
export const native = async (url) =>
  suite(
    'chromium',
    'webmcp',
    async ({ context, note, screenshot, save }) => {
      const ctx = await context(),
        p = await ctx.newPage()
      await start(p, url)
      assert.deepEqual(await list(p), [])
      await go(p, 'webmcp')
      await click(p, 'mcpOn', 'write')
      await ok(p, false)
      assert.deepEqual(await list(p), [])
      note('Bei Start und nach abgebrochener Freigabe kein registriertes Werkzeug')
      const readers = await enable(p, 'read', 11)
      assert.ok(readers.every((x) => x.read))
      note('Freigabe nur für die elf Leseaktionen', readers)
      const original = await backup(p)
      const t = (await call(p, 'pmo_portfolio')).today
      const replies = {}
      for (const tool of readers) {
        const r = await call(p, tool.name)
        assert.equal(r.revision, original.rev)
        assert.equal(r.today, t)
        assert.doesNotMatch(
          JSON.stringify(r),
          /"(?:history|body|description|note|comments|email|contact|sponsor|action|people|data|attachments|files|versions|reason|response|address|token)":/
        )
        if (tool.name === 'pmo_portfolio') {
          assert.equal(r.projects, 12)
          assert.equal(
            r.budgetCents,
            original.projects.reduce((a, x) => a + x.budget, 0)
          )
          assert.equal(r.good + r.watch + r.critical, r.projects)
        } else {
          assert.ok(r.total > 0)
          assert.equal(r.items.length, Math.min(25, r.total))
        }
        replies[tool.name] = r
        note('Chrome führt ' + tool.name + ' am geöffneten Bestand aus', { total: r.total ?? r.projects })
      }
      save('abfragen.json', JSON.stringify(replies, null, 2))
      const proposed = replies.pmo_requests.items.find((r) => r.status === 'review' && r.portfolio)
      const {
        items: [result],
      } = await call(p, 'pmo_scenario', { portfolio: proposed.portfolio, requests: [proposed.id] })
      assert.equal(result.additionalCents, proposed.budgetCents)
      assert.equal(result.requests, 1)
      const {
        items: [base],
      } = await call(p, 'pmo_scenario', { portfolio: proposed.portfolio, requests: [] })
      assert.equal(base.additionalCents, 0)
      assert.equal(base.committedCents, result.committedCents)
      assert.deepEqual(await backup(p), original)
      note('Simulation mit einem und ohne Antrag ändert keine Daten', { result, base })
      const page2 = await call(p, 'pmo_tasks', { limit: 5, offset: 5 })
      assert.deepEqual(page2.items, replies.pmo_tasks.items.slice(5, 10))
      assert.equal(page2.next, 10)
      const bad = await call(p, 'pmo_projects', { health: 'bad' })
      assert.equal(bad.total, replies.pmo_portfolio.critical)
      assert.ok(bad.items.every((r) => r.health === 'bad'))
      const privatePage = await ctx.newPage()
      await start(privatePage, url)
      assert.deepEqual(await list(privatePage), [])
      note(
        'Suchfilter, Paginierung und getrennte Freigabe je Tab',
        bad.items.map((x) => x.title)
      )
      const signed = await call(p, 'pmo_sales', { stage: 'won' })
      assert.equal(signed.total, 2)
      assert.equal(
        signed.items.reduce((n, x) => n + x.amountCents, 0),
        52500000
      )
      assert.ok(signed.items.every((x) => x.weightedOpenCents === 0))
      note('Vertriebschancen und Auftragswerte ohne Kontaktdaten und Wiedervorlagetexte')
      const all = await enable(p, 'write', 17)
      note('17 Werkzeuge einschließlich sechs bestätigungspflichtiger Vorschläge', all)
      await screenshot(p, 'freigabe')
      const propose = async (name, args, consent = true) => {
        if (process.env.QA_VERBOSE) console.log('Vorschlag', name, consent)
        const pending = call(p, 'pmo_' + name, args).catch((e) => ({ err: e.message }))
        const ready = await Promise.race([
          p
            .locator('#consent[open]')
            .waitFor()
            .then(() => true),
          pending,
        ])
        assert.equal(ready, true, JSON.stringify(ready))
        const text = await p.locator('#consent .modal-body').innerText()
        assert.ok(text.includes(original.name))
        if (args.title) assert.ok(text.includes(args.title))
        if (!consent) {
          await screenshot(p, 'zustimmung')
          await p.locator('#consent [data-ok]').evaluate((x) => x.click())
          assert.ok(await p.locator('#consent').isVisible())
        }
        await ok(p, consent, 'consent')
        const result = await pending
        assert.equal(result.saved, consent, JSON.stringify(result))
        if (consent) assert.ok(result.id)
        note((consent ? 'Bestätigt · ' : 'Abgelehnt · ') + 'pmo_' + name, result)
        return result
      }
      const office = original.people[0]
      const data = {
        title: 'Prüfprojekt 27',
        portfolio: 'pf1',
        manager: office.id,
        method: 'classic',
        budgetCents: 873523,
        start: t,
        end: addDays(t, 15),
      }
      await propose('create_project', data, false)
      assert.deepEqual(await backup(p), original)
      note(
        'Synthetischer Klick bleibt wirkungslos, echte Ablehnung lässt die Sicherung byteinhaltlich unverändert'
      )
      const p1 = await propose('create_project', data)
      const changes = {
        project: p1.id,
        start: t,
        end: addDays(t, 2),
        person: office.id,
        title: 'Kurze Abnahme',
        priority: 'high',
        estimate: 75,
      }
      const task = await propose('create_task', changes)
      const first = (await call(p, 'pmo_tasks', { project: p1.id })).items[0]
      assert.equal(first.id, task.id)
      assert.equal(first.estimateMinutes, 75)
      const move = { task: task.id, status: 'doing', version: first.version }
      await propose('change_task', move)
      const risk = await propose('add_risk', {
        title: 'Fachtermin fehlt',
        project: p1.id,
        owner: office.id,
        end: t,
        probability: 4,
        impact: 5,
      })
      const log = await propose('log_time', {
        project: p1.id,
        person: office.id,
        task: task.id,
        day: t,
        minutes: 78,
        billable: true,
      })
      const request = await propose('add_request', {
        title: 'Prüfantrag',
        start: t,
        end: t,
        budgetCents: 96100,
      })
      const after = await backup(p)
      assert.equal(after.rev, original.rev + 6)
      assert.equal(row(after, 'projects', p1.id).budget, 873523)
      assert.equal(row(after, 'projects', p1.id).phase, 'planned')
      assert.equal(row(after, 'tasks', task.id).status, 'doing')
      assert.equal(row(after, 'logs', log.id).minutes, 78)
      assert.equal(row(after, 'logs', log.id).task, task.id)
      assert.equal(row(after, 'risks', risk.id).probability, 4)
      assert.equal(row(after, 'requests', request.id).status, 'draft')
      for (const [name, args] of [
        ['risks', { project: p1.id, minimum: 20 }],
        ['requests', { status: 'draft' }],
        ['finances', { project: p1.id }],
      ]) {
        const x = await call(p, 'pmo_' + name, args)
        if (name === 'finances') assert.equal(x.items[0].actualCents, Math.round((78 * office.rate) / 60))
        if (name === 'risks') assert.equal(x.items[0].score, 20)
        if (name === 'requests') assert.ok(x.items.find((r) => r.id === request.id))
      }
      note(
        'Sicherung, Risikomatrix, Freigabestatus und Stundensatz enthalten ausschließlich bestätigte Änderungen',
        { rev: after.rev, logMinutes: 78 }
      )
      await go(p, 'webmcp')
      await click(p, 'mcpOff')
      assert.deepEqual(await list(p), [])
      await enable(p, 'read', 11)
      await reload(p)
      assert.deepEqual(await list(p), [])
      assert.deepEqual(await backup(p), after)
      await enable(p, 'write', 17)
      await click(p, 'areas')
      await click(dialog(p), 'createDemo')
      await dialog(p).waitFor({ state: 'hidden' })
      assert.deepEqual(await list(p), [])
      assert.equal((await backup(p)).projects.length, 12)
      note(
        'Stopp, Neuladen und Bereichswechsel entfernen native Werkzeuge. Gespeicherte Daten bleiben getrennt erhalten.'
      )
    },
    { mcp: true }
  )

export const preview = async (kind, url) =>
  suite(kind, 'werkzeugvorschau', async ({ context, note, screenshot }) => {
    const ctx = await context(),
      p = await ctx.newPage()
    await start(p, url)
    const before = await backup(p)
    await go(p, 'webmcp')
    for (const spec of tools) {
      await click(p, 'toolLocal', spec.name)
      await select(p, 'preview', false)
      const msg = await p.locator('#modalError').innerText()
      assert.ok(!msg, spec.name + ' · ' + msg)
      await p.locator('#result').waitFor()
      const details = JSON.parse(await p.locator('#result').innerText())
      if (spec.table) {
        assert.ok(details.vorschau)
        assert.ok(details.aktion.length)
      } else assert.equal(details.revision, before.rev)
      if (spec.name === 'pmo_portfolio') await screenshot(p, 'portfolio')
      note('Lokale Vorschau · ' + spec.name)
      await close(p)
    }
    await act(p, 'toolLocal', 'pmo_projects').click()
    await p.locator('#preview textarea').fill('{"query":"ungültig"}')
    await select(p, 'preview', false)
    await expectText(p.locator('#modalError'), 'Unbekannte Eingabe')
    await close(p)
    const after = await backup(p)
    assert.deepEqual(after, before)
    note('Vorschauen und fehlerhafte Eingaben ohne Speichervorgang')
  })

export const conflict = async (url) =>
  suite(
    'chromium',
    'webmcp-konflikt',
    async ({ context, note }) => {
      const ctx = await context()
      const p = await ctx.newPage()
      await start(p, url)
      const q = await ctx.newPage()
      await start(q, url)
      const before = await backup(p)
      await enable(p, 'write', 17)
      const task = before.tasks.find((t) => t.status === 'todo')
      const submit = async (name, args) => {
        try {
          return await call(p, name, args)
        } catch (error) {
          return { rejected: !!error.message }
        }
      }
      const status = { task: task.id, status: 'doing', version: task.v }
      const pending = submit('pmo_change_task', status)
      await p.locator('#consent[open]').waitFor()
      const simultaneous = await submit('pmo_change_task', status)
      assert.ok(!simultaneous?.saved)
      await q.bringToFront()
      await go(q, 'tasks')
      await click(getMain(q), 'task', task.id)
      await click(dialog(q), 'edit', 'tasks:' + task.id)
      await type(q, 'title', 'Änderung im zweiten Fenster')
      await select(q)
      const current = await backup(q)
      const changed = row(current, 'tasks', task.id)
      assert.equal(changed.v, current.rev)
      await p.bringToFront()
      await ok(p, true, 'consent')
      const got = await pending
      assert.ok(!got?.saved)
      assert.deepEqual(await backup(p), current)
      note(
        'Zwei gleichzeitige Vorschläge und eine parallele Bearbeitung. Die bestätigte veraltete Änderung wird verworfen.'
      )
      for (const data of [
        status,
        { ...status, version: changed.v, extra: 'unerwartet' },
        { ...status, version: changed.v, status: 'falsch' },
      ]) {
        const v = await submit('pmo_change_task', data)
        assert.ok(!v?.saved)
        assert.equal(await p.locator('#consent').isVisible(), false)
      }
      assert.deepEqual(await backup(p), current)
      assert.equal(
        (await call(p, 'pmo_tasks', { q: 'Änderung im zweiten Fenster' })).items[0].version,
        changed.v
      )
      note(
        'Alte Version, Zusatzfeld und falscher Status bleiben wirkungslos. Die nächste Leseabfrage liefert den aktuellen Stand.'
      )
    },
    { mcp: true }
  )
