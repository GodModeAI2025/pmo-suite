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
  select,
  expectText,
  type,
  input,
  closed,
  getMain,
  watch,
  readDownload,
  pick,
  choose,
} from './checks.mjs'
import { strFromU8, unzipSync } from 'fflate'
import { money, today } from '../src/core.js'
export async function sales(kind, url, width = 1440) {
  await suite(kind, 'vertrieb-' + width, async ({ context, note, screenshot }) => {
    const ctx = await context({ viewport: { width, height: 960 } }),
      p = await ctx.newPage()
    await start(p, url)
    const show = async () => {
      await go(p, 'projects')
      await click(getMain(p), 'switch', 'view:sales')
    }
    const rowCount = () => getMain(p).locator('tbody tr').count()
    const edit = async (id) => {
      await click(getMain(p), 'edit', 'projects:' + id)
      await input(p, 'dealStage').waitFor()
    }
    const first = await backup(p)
    await show()
    assert.equal(await rowCount(), 6)
    const values = getMain(p).locator('.metrics .metric strong')
    const check = async (expected) =>
      assert.deepEqual(
        (await values.allTextContents()).slice(0, 3),
        expected.map((k) => money(k))
      )
    await check([51100000, 29560000, 52500000])
    await screenshot(p, 'uebersicht')
    await choose(p, 'deal', 'won')
    assert.equal(await rowCount(), 2)
    await check([0, 0, 52500000])
    await choose(p, 'deal', '')
    await getMain(p).locator('input[data-filter=q]').fill('Ida Weiß')
    assert.equal(await rowCount(), 3)
    note(
      'Offene, gewichtet offene und gewonnene Beträge bleiben getrennt. Phasen- und Kontaktfilter',
      await values.allTextContents()
    )
    await getMain(p).locator('input[data-filter=q]').fill('')
    await edit('p10')
    await type(p, 'sponsor', '')
    await select(p, 'record', false)
    await expectText(watch(p), 'Auftraggeber')
    await type(p, 'sponsor', 'Prüfbereich 83')
    await type(p, 'dealChance', 101)
    await select(p, 'record', false)
    await expectText(watch(p), 'Wahrscheinlichkeit')
    await type(p, 'dealChance', 33)
    await type(p, 'dealAmount', '8.373,82')
    await type(p, 'dealContact', 'Kontakt Beispiel')
    await type(p, 'dealDate', today())
    await type(p, 'dealAction', '<img src=x> als Text')
    await pick(p, 'dealStage', 'won')
    assert.equal(await input(p, 'dealChance').inputValue(), '100')
    assert.equal(await input(p, 'dealChance').isEditable(), false)
    await pick(p, 'dealStage', 'talks')
    assert.equal(await input(p, 'dealChance').inputValue(), '33')
    await select(p)
    await check([33537382, 19716336, 52500000])
    await reload(p)
    await show()
    await choose(p, 'deal', 'talks')
    const own = getMain(p).locator('tbody tr').filter({ hasText: 'Prüfbereich 83' })
    await expectText(own, '<img src=x> als Text')
    assert.equal(await own.locator('img').count(), 0)
    note('Einzelgeschäft 8.373,82 Euro zu 33 Prozent ergibt gerundet 2.763,36 Euro')
    const v = await backup(p)
    const d = row(v, 'projects', 'p10').deal
    assert.deepEqual(d, {
      amount: 837382,
      stage: 'talks',
      chance: 33,
      contact: 'Kontakt Beispiel',
      next: today(),
      action: '<img src=x> als Text',
    })
    assert.deepEqual(v.amounts, first.amounts)
    await go(p, 'reports')
    await choose(p, 'report', 'sales')
    await choose(p, 'project', 'p10')
    await expectText(getMain(p).locator('.report'), money(276336))
    const out = await readDownload(p, () => click(getMain(p), 'export', 'xlsx'))
    const bytes = strFromU8(unzipSync(out.bytes)['xl/worksheets/sheet1.xml'])
    assert.equal(bytes.match(/<row /g).length, 2)
    assert.match(bytes, />2763\.36</)
    const h = await readDownload(p, () => click(getMain(p), 'export', 'html'))
    assert.ok(!h.bytes.toString().includes('<img src=x>'))
    assert.ok(h.bytes.toString().includes('Prüfbereich 83'))
    note('Der gefilterte HTML-Bericht und die Excel-Datei entsprechen dem gespeicherten Stand')
    await show()
    await edit('p10')
    await pick(p, 'dealStage', '')
    assert.equal(await input(p, 'dealAmount').isVisible(), false)
    await select(p, 'record', false)
    await ok(p, false)
    await dialog(p).waitFor()
    await select(p, 'record', false)
    await ok(p)
    await closed(p)
    assert.equal(await act(getMain(p), 'edit', 'projects:p10').count(), 0)
    const end = await backup(p)
    assert.equal('deal' in row(end, 'projects', 'p10'), false)
    assert.equal(row(end, 'projects', 'p10').sponsor, 'Prüfbereich 83')
    assert.deepEqual(end.amounts, first.amounts)
    note(
      'Abbruch vor dem Entfernen. Bestätigung entfernt nur Vertriebsangaben, Projekt und Buchungen sind erhalten'
    )
  })
}
