import assert from 'node:assert/strict'
import {
  suite,
  go,
  click,
  ok,
  act,
  start,
  backup,
  dialog,
  select,
  expectText,
  type,
  input,
  getMain,
  watch,
  pick,
  close,
} from './checks.mjs'
import { money } from '../src/core.js'
export async function views(kind, url, width = 1440) {
  await suite(kind, 'ansichten-' + width, async ({ context, note, screenshot }) => {
    const ctx = await context({ viewport: { width, height: 900 } })
    let p = await ctx.newPage()
    await start(p, url)
    const before = await backup(p)
    const projects = before.projects.filter((r) => r.portfolio === 'pf1' && r.phase !== 'archived')
    const old = projects.reduce((sum, r) => sum + r.budget, 0)
    const edit = () => click(getMain(p), 'custom')
    const check = async (total) => {
      const main = getMain(p)
      const scope = main.locator('[data-filter=portfolio]')
      assert.equal(await scope.inputValue(), 'pf1')
      const space = await scope.evaluate((el) => {
        const s = getComputedStyle(el),
          ctx = document.createElement('canvas').getContext('2d')
        ctx.font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily
        return (
          el.clientWidth -
          parseFloat(s.paddingLeft) -
          parseFloat(s.paddingRight) -
          ctx.measureText(el.selectedOptions[0].textContent).width
        )
      })
      assert.ok(space >= 0, 'Vollständiger Portfolioname, Platz ' + space)
      assert.equal(await main.locator('.metrics .metric strong').nth(1).textContent(), money(total))
      assert.equal(await main.locator('.compare-bars').count(), 12)
      await expectText(main, 'Kapazität für die nächsten sieben Tage')
      assert.equal(await main.locator('.ring-card').count(), 0)
    }
    await go(p, 'home')
    await edit()
    for (const [k, v] of Object.entries({
      scope: 'pf1',
      metric: 'hours',
      graph: 'bar',
      months: '12',
      lower: 'capacity',
    }))
      await pick(p, k, v)
    await input(p, 'showRing').uncheck()
    await type(p, 'saveAs', 'Montagsrunde')
    await select(p, 'display')
    await check(old)
    await edit()
    await type(p, 'saveAs', ' montagsrunde ')
    await select(p, 'display', false)
    await expectText(watch(p), 'bereits vergeben')
    await type(p, 'saveAs', '')
    await click(p, 'displayReset')
    await select(p, 'display')
    assert.equal(await getMain(p).locator('.compare-bars').count(), 0)
    assert.deepEqual(await backup(p), before)
    note(
      'Vorlage gespeichert, gleichnamige Kopie abgelehnt, Standard wiederhergestellt ohne Änderung am Arbeitsbereich'
    )
    await go(p, 'projects')
    const project = projects[0]
    await click(getMain(p), 'project', project.id)
    await click(getMain(p), 'edit', 'projects:' + project.id)
    await type(p, 'budget', project.budget / 100 + 113)
    await select(p)
    await p.close()
    p = await ctx.newPage()
    await start(p, url)
    await edit()
    await expectText(p.locator('#myDashboards'), 'Montagsrunde')
    await click(p, 'loadView')
    assert.equal(await input(p, 'metric').inputValue(), 'hours')
    await select(p, 'display')
    await check(old + 11300)
    await screenshot(p, 'montag')
    note(
      'Nach erneutem Öffnen zeigt die gespeicherte Ansicht das aktuelle Budget, die gewählte Quelle und den Tagesstand',
      { alt: old, neu: old + 11300 }
    )
    await edit()
    await click(p, 'deleteView')
    await ok(p, false)
    assert.equal(await act(dialog(p), 'loadView').count(), 1)
    await click(p, 'deleteView')
    await ok(p)
    await act(dialog(p), 'loadView').waitFor({ state: 'detached' })
    await close(p)
    await edit()
    assert.equal(await act(dialog(p), 'loadView').count(), 0)
    await close(p)
    const after = await backup(p)
    assert.equal(after.rev, before.rev + 1)
    assert.equal(after.projects.find((x) => x.id === project.id).budget, project.budget + 11300)
    assert.ok(!JSON.stringify(after).includes('Montagsrunde'))
    note('Löschen erst nach Bestätigung. Nur die bewusste Budgetänderung steht in der Projektsicherung.')
  })
}
