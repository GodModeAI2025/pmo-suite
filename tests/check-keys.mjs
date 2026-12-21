import { suite, start, go, getMain, dialog, closed } from './checks.mjs'
import assert from 'node:assert/strict'
async function observe(p, target) {
  return target.evaluate((el) => {
    const focus = el === document.activeElement
    const box = el.getBoundingClientRect()
    const grid = el.closest('.g-scroll,.scroll')
    const rect = grid.getBoundingClientRect()
    const sticky = el.closest('tr')?.firstElementChild || el.closest('.g-row')?.querySelector('.g-label')
    const left = sticky && !sticky.contains(el) ? sticky.getBoundingClientRect().right : rect.left
    const right = rect.left + grid.clientWidth
    const top = Math.max(
      document.querySelector('#bar').getBoundingClientRect().bottom,
      grid.querySelector('.g-header')?.getBoundingClientRect().bottom || rect.top
    )
    const bottom = Math.min(innerHeight, rect.top + grid.clientHeight)
    const middle = box.left + box.width * 0.5
    const center = el.contains(document.elementFromPoint(middle, box.top + box.height * 0.5))
    const visible =
      Math.min(right, box.right) - Math.max(left, box.left) >= Math.min(right - left, box.width) - 2
    return {
      id: el.dataset.id,
      kind: el.dataset.act,
      focus,
      center,
      visible: visible && box.top >= top - 2 && box.bottom <= bottom + 2,
      area: [left, right, top, bottom].map(Math.round),
      rect: [box.left, box.right, box.top, box.bottom].map(Math.round),
      actual: focus ? null : document.activeElement.outerHTML.slice(0, 100),
    }
  })
}
export async function keys(kind, url, width = 390) {
  await suite(kind, 'tastatur-' + width, async ({ context, note, screenshot, save }) => {
    const ctx = await context({ viewport: { width, height: width === 320 ? 640 : 844 } })
    const p = await ctx.newPage()
    await start(p, url)
    let all = []
    for (const [name, selector] of [
      ['timeline', '.g-scroll'],
      ['resources', '.scroll:has(.workload)'],
    ]) {
      await go(p, name)
      const grid = getMain(p).locator(selector),
        buttons = grid.locator('button:visible')
      const count = await buttons.count()
      assert.ok(count >= 50)
      await grid.focus()
      const measures = []
      const move = async (i, reverse = false) => {
        const target = buttons.nth(i)
        const key = (reverse ? 'Shift+' : '') + (kind === 'webkit' ? 'Alt+' : '') + 'Tab'
        await p.keyboard.press(key)
        await p.evaluate(() => new Promise(requestAnimationFrame))
        let x = await observe(p, target)
        if (!x.center || !x.visible) {
          await p.waitForTimeout(100)
          x = await observe(p, target)
        }
        if (!x.focus) {
          save('fokus.json', JSON.stringify({ name, i, x }, null, 2))
          throw Error(name + ' · ' + i + ' · ' + JSON.stringify(x))
        }
        if (i % 19 === 1 && x.center && x.visible) {
          await p.keyboard.press(reverse ? 'Space' : 'Enter')
          await dialog(p).waitFor()
          await p.keyboard.press('Escape')
          await closed(p)
          const back = await observe(p, target)
          assert.ok(back.focus && back.center && back.visible, 'Dialogrückkehr ' + JSON.stringify(back))
          x.returned = true
        }
        if (!(x.center && x.visible) && !measures.some((e) => !e.center || !e.visible))
          await screenshot(p, name + '-problem')
        measures.push({ ...x, i, reverse })
      }
      for (let i = 0; i < count; i++) await move(i)
      for (let i = count - 2; i >= 0; i--) await move(i, true)
      const bad = measures.filter((x) => !x.center || !x.visible)
      save(name + '.json', JSON.stringify(measures, null, 2))
      note(name, {
        elements: count,
        positions: measures.length,
        openClose: measures.filter((x) => x.returned).length,
        failed: bad.length,
      })
      all = all.concat(bad)
    }
    assert.equal(
      all.length,
      0,
      'Verdeckte Fokusziele · ' + all.length + ' · ' + JSON.stringify(all.slice(0, 2))
    )
  })
}
