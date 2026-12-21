import assert from 'node:assert/strict'
import {
  suite,
  go,
  click,
  start,
  backup,
  expectText,
  choose,
  getMain,
  readDownload,
  close,
} from './checks.mjs'
import { money } from '../src/core.js'

export async function scenario(kind, url, width = 1440) {
  await suite(kind, 'szenario-' + width, async ({ context, note, screenshot, save }) => {
    const ctx = await context({ viewport: { width, height: 960 } }),
      p = await ctx.newPage()
    await start(p, url)
    const before = await backup(p)
    const pending = before.requests.filter((r) => r.status === 'review')
    const a = pending[0],
      pf = before.portfolios.find((x) => x.id === a.portfolio)
    const used = before.projects
      .filter((x) => x.phase !== 'archived' && x.portfolio === a.portfolio)
      .reduce((sum, x) => sum + x.budget, 0)
    const total = p.locator('#scenarioTotal')
    const checked = () => p.locator('#main [data-choice]:checked').count()
    const header = async (index, text) => {
      const current = await total.locator('dd').nth(index).innerText()
      assert.equal(current.replaceAll('\u00a0', ' '), text.replaceAll('\u00a0', ' '))
    }
    await go(p, 'requests')
    await click(getMain(p), 'switch', 'view:scenario')
    await total.waitFor()
    assert.equal(await checked(), pending.length)
    await header(1, money(pending.reduce((sum, x) => sum + x.budget, 0)))
    await click(p, 'batch', 'none')
    assert.equal(await checked(), 0)
    await header(1, money(0))
    await getMain(p)
      .locator('[data-choice="' + a.id + '"]')
      .check()
    await header(0, '1 Antrag')
    await header(1, money(a.budget))
    await screenshot(p, 'auswahl')
    note('Gesamter Bedarf, leere Auswahl und einzelne Checkbox', {
      antrag: a.title,
      bedarf: a.budget,
      geplant: used,
    })
    const { name, bytes } = await readDownload(p, () => click(p, 'export', 'scenario'))
    assert.match(name, /Budgetvergleich.*\.csv$/)
    const rows = bytes
      .toString()
      .trim()
      .split('\r\n')
      .map((x) => x.slice(1, -1).split('";"'))
    assert.equal(rows.length, 1 + before.portfolios.length)
    const line = rows.find((x) => x[0] === pf.name)
    assert.deepEqual(
      line,
      [
        pf.name,
        pf.cap / 100,
        used / 100,
        1,
        a.budget / 100,
        (used + a.budget) / 100,
        (pf.cap - used - a.budget) / 100,
        a.title,
      ].map(String)
    )
    for (const x of pending.slice(1)) assert.ok(!bytes.toString().includes(x.title))
    save('Auswahl.csv', bytes)
    note('CSV hat exakt den ausgewählten Antrag und die neu berechneten Beträge', line)
    await choose(p, 'portfolio', pf.id)
    assert.equal(await checked(), 1)
    await header(2, money(used + a.budget))
    await click(getMain(p), 'evaluate', a.id)
    await expectText(p.locator('#dialog'), a.title)
    await close(p)
    await choose(p, 'portfolio', '')
    await click(p, 'batch', 'none')
    await click(p, 'batch', 'all')
    assert.equal(await checked(), pending.length)
    await click(getMain(p), 'switch', 'view:list')
    assert.equal(await getMain(p).locator('tbody tr').count(), before.requests.length)
    assert.deepEqual(await backup(p), before)
    note('Portfolio, Prüfung mit Abbruch und Rückkehr zur Antragsliste ohne Änderung der Sicherung')
  })
}
