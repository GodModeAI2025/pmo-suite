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
  choose,
  type,
  pick,
  input,
  closed,
  getMain,
  watch,
} from './checks.mjs'
import { addDays, today } from '../src/core.js'

const named = (s, k, name) => {
  const a = s[k].filter((x) => (x.title || x.name) === name)
  assert.equal(a.length, 1, name + ' muss genau einmal vorkommen')
  return a[0]
}
const create = async (p, type) => {
  await getMain(p)
    .locator('[data-act="new"][data-id^="' + type + ':"]')
    .first()
    .click()
  await p.locator('#record').waitFor()
}
const tab = async (p, id) => {
  await click(p, 'tab', id)
  await getMain(p)
    .locator('[data-act=tab][data-id="' + id + '"][aria-current=page]')
    .waitFor()
}
const project = async (p, id) => {
  await go(p, 'projects')
  await click(getMain(p), 'project', id)
}
const check = (p, name, value) => p.locator('#record [name="' + name + '"][value="' + value + '"]').check()
export const plan = async (kind, url) =>
  suite(kind, 'planung', async ({ context, note, screenshot, save }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    const t = today(),
      tr = addDays(t, 30)
    await start(p, url)
    await click(p, 'areas')
    await type(p, 'area', 'Neues Programm')
    await select(p, 'areaForm')
    await expectText(getMain(p), 'Dein Portfolio ist bereit')
    await go(p, 'tasks')
    await click(getMain(p), 'new')
    await expectText(dialog(p), 'Projekt erforderlich')
    await close(p)
    await go(p, 'projects')
    await click(p, 'portfolios')
    await click(dialog(p), 'new')
    await type(p, 'name', 'Modellbüro')
    await type(p, 'cap', '18.000,25')
    await type(p, 'goal', 'Bessere Planung')
    await select(p)
    await go(p, 'resources')
    await create(p, 'people')
    await type(p, 'name', 'Testperson Eins')
    await type(p, 'team', 'Organisation')
    await type(p, 'skills', 'Planung, Außendienst')
    await type(p, 'rate', '80,40')
    await type(p, 'billRate', '116,00')
    await type(p, 'week4', '4,5')
    await select(p)
    await create(p, 'people')
    await type(p, 'name', 'Testperson Zwei')
    await type(p, 'skills', 'Prüfung, Gestaltung')
    await select(p)
    let s = await backup(p)
    const pf = named(s, 'portfolios', 'Modellbüro'),
      [one, two] = s.people
    assert.equal(pf.cap, 1800025)
    assert.equal(one.rate, 8040)
    assert.equal(one.week[4], 270)
    assert.equal(s.projects.length, 0)
    assert.equal(s.demo, false)
    note('Leerer Bereich, Portfolio, Rahmen, Teilzeit, Fähigkeiten und Stundensätze')
    await go(p, 'requests')
    await choose(p, 'portfolio', pf.id)
    await create(p, 'requests')
    await type(p, 'title', 'Vorhaben 27')
    assert.equal(await input(p, 'portfolio').inputValue(), pf.id)
    await type(p, 'budget', '20.500,07')
    await type(p, 'end', tr)
    for (const [key, value] of Object.entries({
      strategy: '5',
      value: '5',
      urgency: '5',
      effort: '1',
      risk: '1',
    }))
      await pick(p, key, value)
    await expectText(p.locator('#score'), '100 %')
    await select(p)
    const review = getMain(p).locator('[data-act=evaluate]').first()
    await review.click()
    await expectText(dialog(p), '2.499,82')
    await click(p, 'decline')
    await expectText(watch(p), 'begründe')
    await type(p, 'reason', 'Kosten neu bewerten')
    await click(p, 'decline')
    await ok(p, false)
    await expectText(dialog(p), 'Antrag beurteilen')
    await click(p, 'decline')
    await ok(p)
    await closed(p)
    s = await backup(p)
    const rid = s.requests[0].id
    assert.equal(s.projects.length, 0)
    assert.equal(row(s, 'requests', rid).status, 'declined')
    note(
      'Antrag bewertet, Überschreitung des Portfoliorahmens angezeigt, Ablehnung nur mit Begründung und Bestätigung'
    )
    await go(p, 'requests')
    await click(p, 'edit', 'requests:' + rid)
    await type(p, 'budget', '16.501,90')
    await pick(p, 'status', 'review')
    await select(p)
    await click(p, 'evaluate', rid)
    await type(p, 'reason', 'Finanzierung steht')
    await click(p, 'approve', rid)
    await ok(p, false)
    await click(p, 'approve', rid)
    await ok(p)
    await closed(p)
    await expectText(getMain(p).locator('h1'), 'Vorhaben 27')
    await screenshot(p, 'projekt')
    s = await backup(p)
    let r = row(s, 'requests', rid)
    const id = r.project
    assert.equal(s.projects.length, 1)
    assert.equal(r.status, 'approved')
    assert.equal(r.reason, 'Finanzierung steht')
    assert.equal(row(s, 'projects', id).budget, 1650190)
    assert.equal(row(s, 'projects', id).phase, 'planned')
    note('Erneute Einreichung und einmalige Freigabe mit Projektverknüpfung', { id, rev: s.rev })
    await project(p, id)
    await tab(p, 'tasks')
    await create(p, 'tasks')
    assert.equal(await input(p, 'project').inputValue(), id)
    await type(p, 'title', 'Schnittstellen prüfen')
    await type(p, 'start', t)
    await type(p, 'end', addDays(t, 2))
    await type(p, 'skills', 'Prüfung, Gestaltung')
    await type(p, 'estimate', '3,25')
    await type(p, 'checks', '[x] Zugriffe klären\n[ ] Protokoll erstellen')
    await p.locator('summary').filter({ hasText: 'Eigene Felder' }).click()
    await type(p, 'fields', 'Prüffeld = Abnahme')
    await click(p, 'suggest')
    assert.equal(await act(p, 'usePerson').first().getAttribute('data-id'), two.id)
    await click(p, 'usePerson', two.id)
    await select(p)
    await create(p, 'tasks')
    await type(p, 'title', 'Abnahme')
    await pick(p, 'kind', 'milestone')
    await type(p, 'start', addDays(t, 1))
    assert.equal(await input(p, 'end').inputValue(), addDays(t, 1))
    assert.equal(await input(p, 'estimate').inputValue(), '0')
    await p.locator('summary').filter({ hasText: 'Vorgänger' }).click()
    await p.locator('[data-find-deps]').fill('prüfen')
    await input(p, 'depends').check()
    await select(p)
    s = await backup(p)
    const a = named(s, 'tasks', 'Schnittstellen prüfen'),
      z = named(s, 'tasks', 'Abnahme')
    assert.equal(a.person, two.id)
    assert.equal(a.estimate, 195)
    assert.equal(a.fields[0].value, 'Abnahme')
    assert.deepEqual(z.depends, [a.id])
    assert.equal(z.start, z.end)
    assert.equal(z.estimate, 0)
    note('Fähigkeitsvorschlag, Checkliste, eigenes Feld und Meilenstein mit Vorgänger')
    await project(p, id)
    await tab(p, 'timeline')
    await click(p, 'baseline', id)
    await type(p, 'title', 'Freigegebener Stand')
    await select(p)
    const g = p.locator('[data-shift="' + a.id + '"]')
    await g.focus()
    await p.keyboard.press('Alt+ArrowRight')
    await expectText(p.locator('#choice'), 'verschieben')
    await ok(p, false)
    await g.focus()
    await p.keyboard.press('Alt+ArrowRight')
    await ok(p)
    await p.locator('#toast').filter({ hasText: 'Termin verschoben' }).waitFor()
    if (kind === 'chromium') {
      const box = await g.boundingBox(),
        unit = (await g.locator('..').boundingBox()).width / 42
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x + unit * 2, y, { steps: 5 })
      await p.mouse.up()
      await ok(p)
      await p.waitForTimeout(100)
    }
    await click(p, 'path')
    await click(p, 'replan', id)
    await expectText(dialog(p), 'Abnahme')
    await select(p, 'reschedule')
    await screenshot(p, 'zeitplan')
    s = await backup(p)
    const shift = kind === 'chromium' ? 3 : 1
    assert.equal(row(s, 'tasks', a.id).start, addDays(t, shift))
    assert.equal(row(s, 'tasks', z.id).start, addDays(t, shift + 3))
    assert.equal(s.baselines.length, 1)
    assert.equal(s.baselines[0].items.find((x) => x.id === a.id).start, t)
    note('Basisplan bleibt erhalten. Terminverschiebung und abhängige Neuplanung', {
      shift,
      days: addDays(t, shift + 3),
      pointer: kind === 'chromium',
    })
    await project(p, id)
    await tab(p, 'tasks')
    await click(p, 'switch', 'board:board')
    const card = (q) => p.locator('[data-card="' + q + '"]')
    const lane = (q, status) => p.locator('[data-drop="' + status + '"] [data-card="' + q + '"]')
    if (kind === 'chromium') {
      await card(a.id).dragTo(p.locator('[data-drop=doing]'), {
        sourcePosition: { x: 12, y: 12 },
        targetPosition: { x: 32, y: 55 },
      })
    } else await card(a.id).locator('[data-move]').selectOption('doing')
    await lane(a.id, 'doing').waitFor()
    await card(z.id).locator('[data-move]').selectOption('done')
    await p.locator('#toast').filter({ hasText: 'Voraussetzungen' }).waitFor()
    assert.equal(await card(z.id).locator('[data-move]').inputValue(), 'todo')
    await click(card(a.id), 'task', a.id)
    await click(dialog(p), 'finish', a.id)
    await expectText(watch(p), 'Voraussetzungen')
    await p.locator('[data-step*=":1:"]').check()
    await p.locator('#dialog [data-step]:checked').nth(1).waitFor()
    await click(dialog(p), 'finish', a.id)
    await closed(p)
    await lane(a.id, 'done').waitFor()
    await card(z.id).locator('[data-move]').selectOption('done')
    await lane(z.id, 'done').waitFor()
    await screenshot(p, 'kanban')
    await reload(p)
    s = await backup(p)
    for (const target of [a, z]) assert.equal(row(s, 'tasks', target.id).progress, 100)
    assert.ok(row(s, 'tasks', a.id).checks.every((k) => k.done))
    note('Kanban, blockierte Schritte und Abschluss in Reihenfolge, nach Neuladen geprüft', {
      drag: kind === 'chromium',
    })
    await go(p, 'projects')
    await choose(p, 'portfolio', '')
    await click(getMain(p), 'project', id)
    await click(p, 'edit', 'projects:' + id)
    await input(p, 'template').check()
    await pick(p, 'phase', 'active')
    await select(p)
    await go(p, 'projects')
    await create(p, 'projects')
    await type(p, 'title', 'Vorhaben 28')
    await pick(p, 'blueprint', id)
    await type(p, 'start', addDays(t, 28))
    await type(p, 'end', addDays(t, 58))
    await p.locator('summary').filter({ hasText: 'Vorgängerprojekte' }).click()
    await check(p, 'requires', id)
    await select(p)
    await create(p, 'projects')
    await type(p, 'title', 'Ablauf 29')
    await pick(p, 'blueprint', 'iterations')
    await select(p)
    await go(p, 'projects')
    await click(p, 'projectMenu', id)
    await click(dialog(p), 'archive', id)
    await ok(p)
    await closed(p)
    assert.equal(await act(getMain(p), 'project', id).count(), 0)
    await choose(p, 'phase', 'archived')
    await click(p, 'projectMenu', id)
    await click(dialog(p), 'archive', id)
    await ok(p)
    await closed(p)
    s = await backup(p)
    assert.equal(row(s, 'projects', id).phase, 'planned')
    const cp = named(s, 'projects', 'Vorhaben 28'),
      cpt = s.tasks.filter((x) => x.project === cp.id)
    assert.deepEqual(cp.requires, [id])
    assert.equal(cpt.length, 2)
    const anchor = cpt.find((x) => x.title === a.title)
    assert.equal(anchor.start, addDays(t, shift + 28))
    assert.equal(anchor.status, 'todo')
    assert.ok(anchor.checks.every((k) => !k.done))
    assert.deepEqual(cpt.find((x) => x.kind === 'milestone').depends, [anchor.id])
    assert.equal(s.tasks.filter((t) => t.project === named(s, 'projects', 'Ablauf 29').id).length, 6)
    save('ablauf.json', JSON.stringify(s, null, 2))
    note(
      'Eigene Projektvorlage verschiebt Aufgaben mit neuer Verknüpfung. Iterationsvorlage erzeugt sechs Vorgänge. Archivieren und Reaktivieren erhalten Daten.'
    )
  })
