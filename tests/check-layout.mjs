import assert from 'node:assert/strict'
import { suite, go, click, act, start, close, getMain, dialog, expectText } from './checks.mjs'
import { createRequire } from 'node:module'
const req = createRequire(import.meta.url)
const names =
  'home projects requests tasks timeline resources calendar time finance risks decisions reports mind documents messages webmcp more settings'.split(
    ' '
  )
const variants = {
  requests: 'view:scenario',
  projects: 'view:cards',
  tasks: 'board:board',
  timeline: 'span:168',
  resources: 'view:cards',
  calendar: 'cal:list',
  finance: 'ledger:lines',
  mind: 'mind:list',
  messages: 'feed:changes',
}
const checks = async (p) =>
  p.evaluate(() => {
    const missing = [
      ...new Set(
        [...document.querySelectorAll('use')]
          .filter((el) => !document.querySelector(el.getAttribute('href')))
          .map((x) => x.getAttribute('href'))
      ),
    ]
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id)
    const extra = ids.filter((id, i) => ids.indexOf(id) !== i)
    const root = document.querySelector('dialog[open]') || document.getElementById('main')
    const dw = document.documentElement.scrollWidth - innerWidth
    const overflow = [
      ...root.querySelectorAll(
        '.btn,.navbtn,.heading,.metric,.modal-foot,.modal-body,.toggle,.toolbar,.card'
      ),
    ]
      .filter(
        (x) =>
          x.clientWidth &&
          x.scrollWidth > x.clientWidth + 3 &&
          getComputedStyle(x).overflowX === 'visible' &&
          !x.querySelector('.plot-inner')
      )
      .slice(0, 6)
      .map((x) => x.className + ' ' + x.innerText.slice(0, 55) + ' ' + (x.scrollWidth - x.clientWidth))
    const bad = [...root.querySelectorAll('button,a,input,select,textarea')]
      .filter(
        (e) =>
          e.getClientRects().length && e.getBoundingClientRect().width < 5 && !e.closest('.swatch,.glyph')
      )
      .map((e) => e.innerText || e.name || e.outerHTML.slice(0, 108))
    const controls = [...root.querySelectorAll('[data-act]')]
      .filter((x) => x.getClientRects().length)
      .map((e) => e.dataset.act)
    const danger = [...root.querySelectorAll('.modal-head,.modal-foot')].filter((x) => {
      const r = x.getBoundingClientRect()
      return r.top < -1 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1
    }).length
    return {
      dw,
      missing,
      extra,
      bad,
      danger,
      overflow,
      actions: [...new Set(controls)].sort(),
      controls: controls.length,
    }
  })
async function a11y(p) {
  return p.evaluate(async () => {
    const r = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    })
    return r.violations.map((v) => ({
      rule: v.id,
      count: v.nodes.length,
      examples: v.nodes.slice(0, 3).map((n) => ({ target: n.target[0], issue: n.failureSummary })),
    }))
  })
}
export async function layout(
  kind,
  url,
  { width = 1440, dark = false, local = false, audit = false, dialogs = true, zoom = 100 } = {}
) {
  const label =
    'layout-' +
    (local ? 'datei-' : '') +
    width +
    '-' +
    (dark ? 'dunkel' : 'hell') +
    (zoom !== 100 ? '-' + zoom : '')
  await suite(kind, label, async ({ context, note, screenshot, save }) => {
    const ctx = await context({
      viewport: { width, height: width >= 1000 ? 960 : width === 320 ? 640 : 844 },
      hasTouch: width < 900 && kind !== 'firefox',
      colorScheme: dark ? 'dark' : 'light',
    })
    if (audit) await ctx.addInitScript({ path: req.resolve('axe-core/axe.min.js') })
    const p = await ctx.newPage()
    await start(p, url)
    if (zoom !== 100) await p.evaluate((z) => (document.documentElement.style.fontSize = z + '%'), zoom)
    assert.equal(await p.locator('html').getAttribute('data-tone'), dark ? 'dark' : 'light')
    const repo = p.getByRole('link', { name: 'Privates Projekt auf GitHub öffnen, neuer Tab' })
    assert.equal(await repo.count(), 1)
    assert.equal(await repo.getAttribute('href'), 'https://github.com/GodModeAI2025/pmo-suite')
    assert.equal(await repo.getAttribute('rel'), 'noopener noreferrer')
    assert.equal(await repo.getAttribute('target'), '_blank')
    assert.equal(await repo.locator('use').getAttribute('href'), '#i-Github')
    await repo.click({ trial: true })
    note('Privater Projektlink', await repo.getAttribute('href'))
    const found = await p.locator('#side .navbtn').evaluateAll((nodes) => nodes.map((el) => el.dataset.id))
    assert.deepEqual(found, names)
    const issues = []
    const check = async (key, ax = true) => {
      const r = await checks(p)
      const violations = audit && ax ? await a11y(p) : []
      note(key, { ...r, axe: !!(audit && ax), violations })
      if (
        violations.length ||
        r.dw > 1 ||
        r.bad.length ||
        r.extra.length ||
        r.missing.length ||
        r.overflow.length ||
        r.danger
      ) {
        issues.push({ key, ...r, violations })
        if (process.env.QA_VERBOSE)
          console.log(
            key,
            r.dw,
            r.bad,
            r.missing,
            r.extra,
            r.overflow,
            violations.map((x) => x.rule)
          )
        await screenshot(p, 'problem-' + key)
      }
    }
    for (const name of names) {
      await go(p, name)
      if (
        [
          'home',
          'timeline',
          'projects',
          'tasks',
          'resources',
          'calendar',
          'webmcp',
          'risks',
          'mind',
          'finance',
          'reports',
        ].includes(name)
      )
        await screenshot(p, name)
      await check(name)
      if (dialogs) {
        const btns = getMain(p).locator('button[data-act=new]')
        const buttons = await btns.evaluateAll((els) => [
          ...new Set(els.map((e) => e.dataset.id).filter((k) => k.split(':').length < 3)),
        ])
        for (const id of buttons) {
          await click(getMain(p), 'new', id)
          await p.locator('#dialog[open] h2').waitFor()
          await check(name + '-neu-' + id.split(':')[0])
          await close(p)
        }
      }
      if (name === 'projects') {
        await click(p, 'switch', 'view:sales')
        await check('projekt-vertrieb')
        await click(getMain(p), 'edit', 'projects:p10')
        await p.locator('#record').waitFor()
        await check('projekt-vertrieb-formular')
        await close(p)
      }
      if (variants[name]) {
        await click(p, 'switch', variants[name])
        if (name === 'requests') {
          await p.locator('#scenarioTotal').waitFor()
          await p.locator('#main [data-choice]').first().uncheck()
        } else
          assert.equal(await act(getMain(p), 'switch', variants[name]).getAttribute('aria-pressed'), 'true')
        await check(name + '-alternative')
        if (['requests', 'tasks', 'projects', 'resources'].includes(name))
          await screenshot(p, name + '-alternative')
      }
    }
    await go(p, 'projects')
    await click(getMain(p), 'project', 'p1')
    await expectText(getMain(p).locator('h1'), 'Kundenportal')
    await check('projekt')
    const tabs = await getMain(p)
      .locator('[data-act=tab]')
      .evaluateAll((el) => el.map((e) => e.dataset.id))
    assert.ok(tabs.length >= 6)
    for (const tab of tabs) {
      await click(p, 'tab', tab)
      assert.equal(await act(getMain(p), 'tab', tab).getAttribute('aria-current'), 'page')
      await check('projekt-' + tab, false)
    }
    await go(p, 'home')
    for (const name of ['areas', 'alerts', 'search', 'profile', 'custom']) {
      if (name === 'areas' && width <= 930) await click(p, 'toggleNav')
      await click(p, name)
      await dialog(p).waitFor()
      await check('dialog-' + name)
      await close(p)
    }
    const html = await p.locator('html').getAttribute('lang')
    assert.equal(html, 'de')
    save('hinweise.json', JSON.stringify(issues, null, 2))
    assert.equal(issues.length, 0, label + ' · Auffälligkeiten in ' + issues.map((x) => x.key).join(', '))
  })
}
