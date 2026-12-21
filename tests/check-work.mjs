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
  readDownload,
  sha,
} from './checks.mjs'
import { summary } from '../src/metrics.js'
import { today, fmtHours, money } from '../src/core.js'
const openTask = async (p, id) => {
  await go(p, 'tasks')
  await click(getMain(p), 'task', id)
  await dialog(p).waitFor()
}
const newItem = async (p, k, id = '') => {
  await click(getMain(p), 'new', k + ':' + id)
  await p.locator('#record').waitFor()
}
const readFileRecord = async (p, fid, n, want) => {
  const { bytes } = await readDownload(p, () => click(dialog(p), 'download', fid + ':' + n))
  assert.deepEqual(bytes, want)
  return { revision: n + 1, size: bytes.length, sha256: sha(bytes) }
}
export async function collab(kind, url) {
  await suite(kind, 'zusammenarbeit', async ({ context, note, screenshot }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    let s = await backup(p)
    const [me, recipient, other] = s.people
    const text = '@Prüfung · <b>nur Text</b> & "Antwort"'
    await openTask(p, 't1')
    await click(dialog(p), 'linked', 'comments:t1')
    await pick(p, 'author', me.id)
    await type(p, 'body', text)
    await p.locator('[name=mentions][value="' + recipient.id + '"]').check()
    await select(p)
    await reload(p)
    await go(p, 'messages')
    await choose(p, 'mentioned', recipient.id)
    const message = p.locator('.comment').filter({ hasText: text })
    await expectText(message, '@' + recipient.name)
    assert.equal(await message.locator('p.pre b').count(), 0)
    await click(message, 'edit')
    assert.equal(await p.locator('#record [name=mentions]:checked').count(), 1)
    assert.equal(await p.locator('#record [name=mentions]:checked').getAttribute('value'), recipient.id)
    await close(p)
    await choose(p, 'mentioned', other.id)
    assert.equal(await message.count(), 0)
    await choose(p, 'mentioned', recipient.id)
    await click(message, 'task', 't1')
    await expectText(dialog(p), text)
    await screenshot(p, 'kommentar')
    note(
      'Erwähnung wird gespeichert, gezielt gefiltert und mit derselben Aufgabe erneut geöffnet. Markup bleibt Text.'
    )
    const a = Buffer.from('Projektfreigabe · Fassung 1\r\nKosten geprüft.\n')
    const b = Buffer.from('Projektfreigabe · Fassung 2\nTermin und Kosten geprüft.\r\n')
    const f = (buffer) => ({ name: 'Freigabe.txt', mimeType: 'text/plain', buffer })
    await click(dialog(p), 'linked', 'files:t1')
    await input(p, 'upload').setInputFiles(f(a))
    assert.equal(await input(p, 'title').inputValue(), 'Freigabe.txt')
    await type(p, 'title', 'Freigegebener Stand')
    await select(p)
    s = await backup(p)
    const record = s.files.find((x) => x.title === 'Freigegebener Stand')
    const fid = record.id
    assert.equal(record.task, 't1')
    assert.equal(record.project, 'p1')
    assert.deepEqual(s.comments.find((r) => r.body === text).mentions, [recipient.id])
    await go(p, 'documents')
    await click(getMain(p), 'edit', 'files:' + fid)
    await input(p, 'upload').setInputFiles(f(b))
    await select(p)
    await reload(p)
    await openTask(p, 't1')
    await click(dialog(p), 'edit', 'files:' + fid)
    const v1 = await readFileRecord(p, fid, 0, a),
      v2 = await readFileRecord(p, fid, 1, b)
    const removeFirst = input(p, 'forget0')
    await removeFirst.check()
    await select(p, 'record', false)
    await expectText(p.locator('#choice'), 'Version 1')
    await ok(p, false)
    assert.ok(await removeFirst.isChecked())
    await select(p, 'record', false)
    await ok(p)
    await closed(p)
    s = await backup(p)
    const kept = row(s, 'files', fid).versions
    assert.equal(kept.length, 1)
    assert.deepEqual(Buffer.from(kept[0].data, 'base64'), b)
    note(
      'Zwei gleichnamige Dateiversionen über die verknüpfte Aufgabe einzeln heruntergeladen und auf Bytegleichheit geprüft',
      [v1, v2]
    )
    await go(p, 'documents')
    await newItem(p, 'notes')
    await type(p, 'title', 'Qualitätsprotokoll')
    await pick(p, 'project', 'p1')
    await pick(p, 'task', 't1')
    await type(p, 'body', 'Prüfwort Planbarkeitsfenster')
    await select(p)
    await p.keyboard.press('Control+k')
    await p.locator('#dialog input[type=search]').fill('Planbarkeitsfenster')
    await p.locator('#dialog button').filter({ hasText: 'Qualitätsprotokoll' }).first().click()
    assert.equal(await input(p, 'task').inputValue(), 't1')
    await close(p)
    note('Volltextsuche führt zum Dokument und zur richtigen Aufgabe')
    await go(p, 'mind')
    await choose(p, 'project', 'p1')
    await click(getMain(p), 'child', 'n0')
    await type(p, 'title', 'Idee mit Folgeschritt')
    await type(p, 'body', 'Ein Arbeitspaket aus der Mindmap')
    assert.equal(await input(p, 'parent').inputValue(), 'n0')
    await select(p)
    s = await backup(p)
    const idea = s.nodes.find((r) => r.title === 'Idee mit Folgeschritt')
    await go(p, 'mind')
    await choose(p, 'project', 'p1')
    await click(getMain(p), 'convert', idea.id)
    assert.equal(await input(p, 'title').inputValue(), idea.title)
    await select(p)
    await reload(p)
    s = await backup(p)
    const taskId = row(s, 'nodes', idea.id).task,
      task = row(s, 'tasks', taskId)
    assert.equal(task.body, idea.body)
    assert.equal(task.project, idea.project)
    assert.equal(task.title, idea.title)
    await go(p, 'tasks')
    await click(p, 'switch', 'board:board')
    await expectText(p.locator('[data-card="' + taskId + '"]'), idea.title)
    await go(p, 'timeline')
    await p.locator('[data-shift="' + taskId + '"]').waitFor()
    await go(p, 'mind')
    await choose(p, 'project', 'p1')
    assert.equal(await act(getMain(p), 'convert', idea.id).count(), 0)
    await screenshot(p, 'mindmap')
    note('Idee wird genau einmal zur verknüpften Aufgabe in Kanban und Gantt', { taskId })
    await openTask(p, taskId)
    await click(dialog(p), 'assign')
    const target = act(dialog(p), 'assigned').first()
    const who = await target.getAttribute('data-id')
    await target.click()
    await closed(p)
    s = await backup(p)
    assert.equal(row(s, 'tasks', taskId).person, who)
    assert.notEqual(who, task.person)
    await go(p, 'resources')
    await p.locator('[data-filter=q]').fill(row(s, 'people', who).name)
    const resource = p.locator('[data-act=edit][data-id="people:' + who + '"]')
    await resource.waitFor()
    const openCell = p.locator('[data-act=load][data-id^="' + who + ':"]').first()
    await openCell.click()
    await expectText(dialog(p), row(s, 'people', who).name)
    await close(p)
    note('Kapazität, Teamfilter und Neuverteilung bleiben an die Person gebunden', { who })
  })
}
export async function finance(kind, url) {
  await suite(kind, 'finanzen', async ({ context, note, screenshot, save }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    const before = await backup(p)
    const one = (s) => summary(s, [row(s, 'projects', 'p1')], today()).list[0]
    const base = one(before),
      who = before.people[1]
    await openTask(p, 't1')
    await click(dialog(p), 'linked', 'logs:t1')
    await pick(p, 'person', who.id)
    await type(p, 'minutes', '1,25')
    await type(p, 'rate', '82,10')
    await type(p, 'billRate', '121,60')
    await type(p, 'note', 'Fachliche Prüfung')
    await input(p, 'billable').check()
    await select(p)
    await openTask(p, 't1')
    await click(dialog(p), 'linked', 'timers:t1')
    await pick(p, 'person', who.id)
    await type(p, 'note', 'Abstimmung')
    await input(p, 'billable').check()
    await select(p)
    await reload(p)
    const badge = p.locator('#timerStatus button')
    await badge.waitFor()
    const started = await badge.locator('[data-clock]').getAttribute('data-clock')
    await p.waitForFunction(
      (value) =>
        Number(document.querySelector('#timerStatus [data-clock]').dataset.clock) === value &&
        Date.now() - value > 1100,
      Number(started)
    )
    await badge.click()
    await click(p, 'stopTimer')
    await close(p)
    await click(p, 'stopTimer')
    await type(p, 'time0', '21')
    await select(p, 'booking')
    assert.equal(await act(p, 'stopTimer').count(), 0)
    let s = await backup(p)
    const log1 = s.logs.find((x) => x.note === 'Fachliche Prüfung'),
      log2 = s.logs.find((x) => x.note === 'Abstimmung' && x.person === who.id && x.task === 't1')
    assert.equal(log1.minutes, 75)
    assert.equal(log1.billRate, 12160)
    assert.equal(log1.rate, 8210)
    assert.equal(log2.minutes, 21)
    assert.equal(log2.rate, who.rate)
    assert.equal(s.timers.length, 0)
    assert.equal(s.logs.length, before.logs.length + 2)
    const added = Math.round((75 * 8210) / 60) + Math.round((21 * who.rate) / 60)
    assert.equal(one(s).actual - base.actual, added)
    assert.equal(
      one(s).billable - base.billable,
      Math.round((75 * 12160) / 60) + Math.round((21 * who.billRate) / 60)
    )
    note('Zeit, laufende Stoppuhr nach Neuladen, Abbruch, Korrektur und getrennte Stundensätze', {
      minutes: [75, 21],
      internalCents: added,
    })
    await go(p, 'finance')
    await choose(p, 'project', 'p1')
    for (const [stage, kind, amount] of [
      ['plan', 'expense', '240,25'],
      ['actual', 'expense', '172,85'],
      ['actual', 'income', '3.500,33'],
    ]) {
      await newItem(p, 'amounts', 'p1')
      await type(p, 'category', 'Zusatzposten 137')
      await pick(p, 'stage', stage)
      await pick(p, 'kind', kind)
      await type(p, 'amount', amount)
      await select(p)
    }
    await click(p, 'switch', 'ledger:lines')
    await expectText(getMain(p), '3.500,33')
    await screenshot(p, 'finanzposten')
    s = await backup(p)
    const state = one(s)
    assert.equal(state.actual - base.actual, added + 17285)
    assert.equal(state.plan - base.plan, 24025)
    assert.equal(state.revenue - base.revenue, 350033)
    assert.equal(state.margin - base.margin, 350033 - added - 17285)
    note('Plan und Ist sowie Einnahmen, Marge und Restbudget nach drei zusätzlichen Posten', {
      expense: 17285,
      income: 350033,
      delta: state.margin - base.margin,
    })
    await go(p, 'risks')
    await choose(p, 'project', 'p1')
    await newItem(p, 'risks', 'p1')
    await type(p, 'title', 'Engpass für Freigabe')
    await pick(p, 'probability', '4')
    await pick(p, 'impact', '5')
    await type(p, 'cost', '10.000,00')
    await type(p, 'response', 'Zweite Prüfung einplanen')
    await select(p)
    await click(p, 'cell', '4-5')
    await expectText(getMain(p), 'Engpass für Freigabe')
    await screenshot(p, 'risiko')
    s = await backup(p)
    assert.equal(one(s).health, 'bad')
    assert.equal(one(s).riskValue - base.riskValue, 800000)
    const risk = s.risks.find((r) => r.title === 'Engpass für Freigabe')
    await go(p, 'risks')
    await click(getMain(p), 'edit', 'risks:' + risk.id)
    const all = await input(p, 'status')
      .locator('option')
      .evaluateAll((nodes) => nodes.map((o) => o.value))
    assert.ok(all.includes('closed'))
    await pick(p, 'status', 'closed')
    await select(p)
    await go(p, 'decisions')
    await newItem(p, 'decisions')
    await type(p, 'title', 'Freigabe erteilen')
    await pick(p, 'project', 'p1')
    await pick(p, 'status', 'yes')
    await select(p, 'record', false)
    await expectText(watch(p), 'Begründung')
    await type(p, 'resolution', 'Nachprüfung liegt vor')
    await select(p)
    await reload(p)
    s = await backup(p)
    assert.equal(row(s, 'risks', risk.id).status, 'closed')
    assert.equal(one(s).riskValue, base.riskValue)
    assert.equal(one(s).health, base.health)
    const decision = s.decisions.find((x) => x.title === 'Freigabe erteilen')
    assert.equal(decision.status, 'yes')
    assert.equal(decision.resolution, 'Nachprüfung liegt vor')
    note('Risikomatrix, rote Projektampel und Entwarnung. Beschlüsse setzen eine Begründung voraus.')
    await go(p, 'calendar')
    await click(p, 'day', today())
    await click(dialog(p), 'appointment')
    await type(p, 'title', 'Entwurf testen')
    await pick(p, 'project', 'p1')
    await pick(p, 'person', who.id)
    await type(p, 'minutes', '1,5')
    await select(p)
    s = await backup(p)
    const e = s.absences.find((r) => r.title === 'Entwurf testen')
    assert.equal(e.minutes, 90)
    await go(p, 'calendar')
    await click(p, 'day', today())
    await click(dialog(p), 'eventLog', e.id)
    assert.equal(await input(p, 'minutes').inputValue(), '1,5')
    await select(p)
    await go(p, 'time')
    await choose(p, 'project', 'p1')
    await expectText(getMain(p), fmtHours(90))
    await go(p, 'resources')
    const d = today()
    await click(p, 'load', who.id + ':' + d)
    await expectText(dialog(p), 'Entwurf testen')
    await close(p)
    s = await backup(p)
    assert.ok(s.logs.find((r) => r.person === who.id && r.note === e.title && r.minutes === 90))
    await go(p, 'finance')
    await choose(p, 'project', 'p1')
    await expectText(getMain(p), money(one(s).actual))
    save('schlussstand.json', JSON.stringify(s, null, 2))
    note('Kalendereintrag reserviert Kapazität und wird auf ausdrücklichen Wunsch als Projektzeit gebucht', {
      amount: money(one(s).actual),
    })
  })
}
