import { find, grants, fmtClock, assert, explain, Cancelled, today, monday, month, addDays } from './core.js'
import { $, $$, esc, I, act, btn, iconBtn } from './ui.js'
import { pref, setPref, Repository, AccessEnded } from './store.js'
import { Conflict } from './schema.js'
import { WebMCP, webmcpPage } from './webmcp.js'
import { sidebar, topbar, banners, headingFor } from './frame.js'
import { dashboard, projectsPage, requestsPage, projectDetail } from './dashboard.js'
import { tasksPage, timeline, resources, calendarPage, timePage, projectList } from './work.js'
import { finance, risks, decisions, documents, messages, mindMap, reports } from './control.js'
import { displayPrefs, settings } from './settings.js'
import { outlookPanel } from './outlook.js'
import { connectionPage } from './connections.js'

const pages = {
  home: dashboard,
  projects: projectsPage,
  requests: requestsPage,
  tasks: tasksPage,
  timeline,
  resources,
  calendar: calendarPage,
  time: timePage,
  finance,
  risks,
  decisions,
  documents,
  messages,
  mind: mindMap,
  reports,
  settings,
  more: connectionPage,
  webmcp: webmcpPage,
}
const initialFilters = (page) => ({
  q: '',
  phase: '',
  view: 'list',
  deal: '',
  scenario: null,
  project: '',
  state: page === 'risks' ? 'unclosed' : '',
  owner: '',
  priority: '',
  health: '',
  stage: '',
  kind: '',
  board: 'list',
  sort: '',
  desc: false,
  from:
    page === 'calendar'
      ? month(today())
      : page === 'timeline'
        ? addDays(monday(today()), -14)
        : monday(today()),
  span: '42',
  mode: 'tasks',
  base: '',
  path: false,
  team: '',
  cal: 'grid',
  events: '',
  bill: '',
  ledger: 'overview',
  cell: '',
  mind: 'tree',
  zoom: '100',
  feed: 'discussion',
  mentioned: '',
  report: 'status',
})
export function toast(text, ms = 3500) {
  const node = $('#toast')
  clearTimeout(node.timer)
  node.hidden = false
  node.textContent = text
  node.timer = setTimeout(() => {
    node.hidden = true
  }, ms)
}
const locator = (el) => {
  if (!el || !el.closest || el.closest('dialog')) return
  let selector
  if (el.id) selector = '#' + CSS.escape(el.id)
  else
    for (const key of ['filter', 'move', 'act', 'shift', 'step', 'choice']) {
      if (el.dataset[key] == null) continue
      selector = '[data-' + key + '="' + CSS.escape(el.dataset[key]) + '"]'
      if (el.dataset.id != null) selector += '[data-id="' + CSS.escape(el.dataset.id) + '"]'
      break
    }
  if (!selector) return
  const index = $$(selector).indexOf(el)
  const pos = el.matches('input[type=search]') ? [el.selectionStart, el.selectionEnd] : null
  return () => {
    const found = $$(selector)[index]
    if (!found) return
    found.focus({ preventScroll: true })
    if (pos) found.setSelectionRange(...pos)
  }
}
export function ask(title, body, ok = 'Bestätigen', danger = false, target = 'choice', signal) {
  const d = $('#' + target)
  if (d.open || signal?.aborted) return Promise.resolve(false)
  d.className = 'prompt'
  const k = target + 'Heading'
  d.innerHTML = `<div class="modal-head"><h2 id="${k}">${esc(title)}</h2></div><div class="modal-body">${body}</div><div class="modal-foot"><button type="button" class="btn" autofocus data-no>${target === 'consent' ? 'Ablehnen' : 'Abbrechen'}</button><button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button></div>`
  return new Promise((resolve) => {
    let done = false
    const settle = (accepted) => {
      if (done) return
      done = true
      d.oncancel = null
      d.onclick = null
      d.onkeydown = null
      d.onclose = null
      d.cancelPrompt = null
      signal?.removeEventListener('abort', cancel)
      if (d.open) d.close()
      d.innerHTML = ''
      resolve(accepted)
    }
    const cancel = () => settle(false)
    signal?.addEventListener('abort', cancel, { once: true })
    d.cancelPrompt = cancel
    d.oncancel = (e) => {
      e.preventDefault()
      cancel()
    }
    d.onclick = (e) => {
      if (e.target.closest('[data-no]')) cancel()
      else if (e.target.closest('[data-ok]') && e.isTrusted) settle(true)
    }
    d.showModal()
    $('[data-no]', d).focus({ preventScroll: true })
  })
}
export class Session {
  constructor() {
    this.repo = new Repository()
    this.s = null
    this.team = null
    this.busy = false
    this.refreshing = null
    this.epoch = 0
    this.error = ''
    this.rights = grants
    this.day = today()
    this.mcp = new WebMCP(this)
    this.toast = toast
    this.confirm = ask
    this.theme = pref('theme', 'system')
    this.dark = matchMedia('(prefers-color-scheme: dark)')
    this.dark.onchange = () => this.applyTheme()
    this.applyTheme()
    this.mobile = matchMedia('(max-width: 930px)')
    this.compact = pref('compact', false) === true
    this.mobile.onchange = () => this.nav(false)
    this.nav(false)
  }
  applyTheme(theme = this.theme) {
    this.theme = ['system', 'light', 'dark'].includes(theme) ? theme : 'system'
    document.documentElement.dataset.theme = this.theme
    document.documentElement.dataset.tone =
      this.theme === 'system' ? (this.dark.matches ? 'dark' : 'light') : this.theme
  }
  nav(show) {
    this.navOpen = this.mobile.matches && show
    $('#frame').classList.toggle('nav-open', this.navOpen)
    $('#frame').classList.toggle('compact', !this.mobile.matches && this.compact)
    $('#veil').hidden = !this.navOpen
    $('#side').inert = this.mobile.matches && !show
    $('#canvas').inert = this.navOpen
    if (this.navOpen) $('[data-act=hideNav]', $('#side'))?.focus()
  }
  async guard(run) {
    try {
      return await run()
    } catch (error) {
      // Nach dem Sperren ist die Seite leer, eine Meldung hätte keinen Platz mehr.
      if (error instanceof Cancelled || this.repo?.leaving) return
      const text = explain(error)
      if (error instanceof Conflict) await this.refresh(false).catch(() => {})
      this.message(text)
    }
  }
  message(text) {
    const alert = $('#modalError')
    if (alert && $('#dialog').open) {
      alert.textContent = text
      alert.hidden = false
      alert.focus({ preventScroll: true })
    } else toast(text, 7000)
  }
  clear() {
    this.onLeave?.()
    for (const key of [
      'edit',
      'submit',
      'onLeave',
      'beforeLeave',
      'review',
      'assignment',
      'steps',
      'archive',
      'drafts',
      'openFolder',
      'mail',
      'driveFiles',
      'detail',
      'modalRow',
      'keepSpare',
      'keepKey',
    ])
      this[key] = null
    $('#dialog').onkeydown = null
  }
  close() {
    const d = $('#dialog')
    if (!d.open) return
    this.clear()
    d.close()
    d.innerHTML = ''
    this.returnFocus?.()
    this.returnFocus = null
  }
  async dismiss() {
    if (this.stop) return this.stop()
    if (!this.busy && (!this.beforeLeave || (await this.beforeLeave()))) this.close()
  }
  modal(title, body, foot = btn('close', 'Schließen'), opt = {}) {
    const d = $('#dialog')
    if (!d.open) {
      this.returnFocus = locator(document.activeElement)
    }
    this.clear()
    d.className = opt.wide ? 'wide' : ''
    d.innerHTML = `<div class="modal-head"><h2 id="modalHeading">${esc(title)}</h2>${iconBtn('close', 'Fenster schließen', 'X')}</div><div class="modal-body">${body}</div><div id="modalError" role="alert" tabindex="-1" hidden></div><div id="modalState" role="status"></div><div class="modal-foot">${foot}</div>`
    // With password protection, the browser should not keep entries, neither for its own suggestions
    // nor in its session file. Firefox ignores the form's setting for textarea and select.
    if (this.repo.header) for (const el of $$('form,textarea,select', d)) el.autocomplete = 'off'
    if (!d.open) d.showModal()
    const focus = $(
      '[autofocus],input[type=text]:not(:disabled),input[autocomplete$=-password],input[type=search],input:not([type]):not(:disabled)',
      d
    )
    if (!this.mobile.matches && focus && focus.getClientRects().length) focus.focus({ preventScroll: true })
    else $('.modal-head button', d).focus({ preventScroll: true })
    $('.modal-body', d).scrollTop = 0
  }
  go(page, filters = {}, id = '', tab = 'overview') {
    assert(page === 'project' || Object.hasOwn(pages, page), 'Unbekannte Ansicht.')
    this.close()
    this.nav(false)
    this.page = page
    this.projectId = id
    this.tab = tab
    this.f = { ...initialFilters(page === 'project' ? tab : page), ...filters }
    this.render(true)
    $('#main').focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
  switchArea(s, team = null) {
    $('#choice').cancelPrompt?.()
    $('#consent').cancelPrompt?.()
    this.close()
    this.epoch++
    this.refreshing = null
    this.mcp.stop()
    this.mcp = new WebMCP(this)
    this.team?.close()
    this.team = team
    this.s = s
    this.rights = team ? team.rights : grants
    if (!team) {
      this.localArea = s.id
      setPref('area', s.id)
    }
    this.me = team ? '' : pref('person:' + s.id, '')
    this.display = displayPrefs(s.id)
    this.portfolio = ''
    this.error = ''
    this.go('home')
  }
  render(reset = false, onlyContent = false) {
    if (!this.s) return
    const s = this.s
    if (!find(s, 'portfolios', this.portfolio)) this.portfolio = ''
    if (!find(s, 'people', this.me)) this.me = ''
    this.project = find(s, 'projects', this.projectId)
    const area = this.page === 'project' ? this.tab : this.page
    if (this.f.project) {
      const f = find(s, 'projects', this.f.project)
      if (!f || f.phase === 'archived' || (this.portfolio && f.portfolio !== this.portfolio))
        this.f.project = ''
    }
    this.visible = projectList(this, area === 'mind')
    this.focus = this.project?.id || this.f.project || (area === 'mind' ? this.visible[0]?.id : '') || ''
    const content = () =>
      this.page === 'project' ? projectDetail(this, (t) => pages[t](this)) : pages[this.page](this)
    const next = content()
    const watch = !reset ? locator(document.activeElement) : null
    const selector =
      '#main .scroll,#main .board,#main .g-scroll,#main .tabs,#main .mind-scroll,#main .cal-body'
    const positions = reset ? [] : $$(selector).map((el) => [el.scrollLeft, el.scrollTop])
    if (!onlyContent) {
      const scroll = $('#side nav')?.scrollTop || 0
      $('#side').innerHTML = sidebar(this)
      $('#side nav').scrollTop = scroll
      $('#bar').innerHTML = topbar(this)
      $('#notice').innerHTML = banners(this) + outlookPanel(this)
      // Titles end up in the browser history, where the password protection does not reach.
      document.title = (this.repo.header ? '' : headingFor(this) + ' · ') + 'PMO Suite'
    }
    $('#main').innerHTML = next
    $$(selector).forEach((el, i) => {
      if (positions[i]) {
        el.scrollLeft = positions[i][0]
        el.scrollTop = positions[i][1]
      }
      if (el.scrollWidth > el.clientWidth + 2 && el.matches('.scroll,.mind-scroll,.g-scroll')) {
        el.tabIndex = 0
        el.setAttribute('role', 'region')
        el.setAttribute(
          'aria-label',
          $('table', el)?.getAttribute('aria-label') || 'Seitlich verschiebbarer Inhalt'
        )
      }
    })
    const tab = $('#main .tabs [aria-current=page]')
    if (reset && tab?.parentElement.scrollWidth > tab?.parentElement.clientWidth)
      tab.parentElement.scrollLeft = Math.max(0, tab.offsetLeft - tab.parentElement.offsetLeft - 30)
    const theme = $('#main select[name=theme]')
    if (theme)
      theme.onchange = () => {
        this.applyTheme(theme.value)
        setPref('theme', this.theme)
      }
    watch?.()
    this.clock(true)
  }
  clock(render = false) {
    const area = $('#timerStatus')
    const rows = this.s?.timers || []
    if (render)
      area.innerHTML =
        rows.length && this.page !== 'time' && this.tab !== 'time'
          ? act(
              'page',
              'time',
              I('Timer', 17) +
                '<span data-clock="' +
                Math.min(...rows.map((t) => t.started)) +
                '"></span>' +
                (rows.length > 1 ? ' · ' + rows.length : ''),
              'timer-chip',
              'Laufende Stoppuhren öffnen'
            )
          : ''
    for (const el of $$('[data-clock]'))
      el.textContent = fmtClock(Math.max(0, (Date.now() - Number(el.dataset.clock)) / 1000))
    if (this.day !== today()) {
      this.day = today()
      if (!render) this.render()
    }
  }
  async save(ops, message, opt = {}) {
    assert(this.s && !this.busy, 'Bitte die vorherige Änderung abwarten.')
    this.busy = true
    const id = this.s.id,
      epoch = this.epoch,
      team = this.team
    const ctx = {
      rights: this.rights,
      who:
        (opt.source ? opt.source + ' · ' : '') +
        (find(this.s, 'people', this.me)?.name || 'Projektbüro').slice(0, 120),
      revision: opt.revision,
    }
    try {
      const next = team ? await team.save(id, ops, ctx) : await this.repo.save(id, ops, ctx)
      if (epoch !== this.epoch) return
      this.s = next
      this.error = ''
      if (team) this.rights = team.rights
      if (!opt.stay) this.close()
      this.render()
      toast(message)
    } catch (e) {
      if (e instanceof AccessEnded && team === this.team) await this.leaveTeam()
      throw e
    } finally {
      this.busy = false
    }
  }
  async leaveTeam() {
    if (!this.team) return
    const epoch = this.epoch,
      team = this.team
    this.mcp.stop()
    try {
      const list = await this.repo.list(),
        id = list.some((x) => x.id === this.localArea) ? this.localArea : list[0]?.id
      const local = id ? await this.repo.read(id) : await this.repo.create('Lokaler Arbeitsbereich')
      if (epoch === this.epoch) this.switchArea(local)
    } catch (e) {
      if (team.stopped && epoch === this.epoch) location.reload()
      throw e
    }
  }
  async latest() {
    const epoch = this.epoch
    await this.refresh(true)
    assert(
      epoch === this.epoch && !this.busy && !this.moving,
      'Bereich gewechselt oder geändert. Bitte versuche es erneut.'
    )
  }
  async refresh(force = false) {
    if (force) assert(this.s && !this.busy && !this.moving, 'Bitte zuerst die laufende Änderung abschließen.')
    if (!this.s || this.busy || this.moving || this.repo.leaving) return
    if (this.refreshing) {
      const when = this.epoch
      await this.refreshing
      if (!force) return
      assert(when === this.epoch, 'Bereich wurde gewechselt.')
      if (this.error) throw new Error(this.error)
      return this.refresh(true)
    }
    const { team, epoch, s } = this
    const check = async () => {
      try {
        let fresh
        if (team) fresh = await team.read(force ? -1 : s.rev)
        else {
          const rev = await this.repo.revision(s.id)
          assert(
            rev != null,
            'Dieser Bereich wurde in einem anderen Fenster entfernt. Sichere bei Bedarf den sichtbaren Stand und wechsle den Bereich.'
          )
          if (rev !== s.rev) fresh = await this.repo.read(s.id)
        }
        if (epoch !== this.epoch || this.busy || this.moving) return
        const changed = fresh && fresh.rev > this.s.rev
        if (fresh && team && fresh.id !== this.s.id)
          throw new Error('Der Teamdienst hat den Arbeitsbereich gewechselt. Verbinde dich erneut.')
        const roles = team && this.rights.join('|') !== team.rights.join('|')
        if (changed || this.error || roles) {
          this.error = ''
          if (changed) this.s = fresh
          if (roles) {
            this.rights = team.rights
            this.mcp.stop()
          }
          this.render()
          if (changed && $('#dialog').open) {
            const { row, table } = this.edit || {}
            if (row?.v != null && find(this.s, table, row.id)?.v !== row.v)
              this.message(
                'Dieser Eintrag wurde inzwischen geändert. Dein Entwurf bleibt offen. Beim Speichern wird kein fremder Stand überschrieben.'
              )
          }
        }
      } catch (error) {
        if (epoch !== this.epoch) return
        this.mcp.stop()
        if (error instanceof AccessEnded && team === this.team) {
          await this.leaveTeam()
          toast(error.message, 8500)
          if (force) throw error
          return
        }
        const text = explain(error)
        if (this.error !== text) {
          this.error = text
          this.render()
          // Der Hinweis auf der Seite liegt hinter dem offenen Formular. Steht er dort schon, womöglich
          // mit dem Zusatz zum Ersatzschlüssel, bleibt er.
          const shown = $('#modalError:not([hidden])')?.textContent
          if (error.changed && $('#dialog').open && !shown?.includes(text)) this.message(text)
        }
        if (force) throw error
      }
    }
    try {
      this.refreshing = check()
      await this.refreshing
    } finally {
      if (this.epoch === epoch) this.refreshing = null
    }
    if (force && this.error) throw new Error(this.error)
  }
}
