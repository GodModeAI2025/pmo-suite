import { find, assert, explain } from './core.js'
import { $, $$, btn, esc, note } from './ui.js'
import { attachOutlook } from './outlook.js'
import { Session } from './session.js'
import { actions, filter, move, step, shiftTask } from './actions.js'
import { scenarioResults } from './scenario.js'
import { newRow } from './forms.js'
import { pref } from './store.js'
import { unlock } from './protect.js'

const c = new Session()
const dialog = $('#dialog')
dialog.oncancel = (e) => {
  // Eine abgebrochene Dateiauswahl schickt ihr cancel bis hierher.
  if (e.target !== dialog) return
  e.preventDefault()
  c.guard(() => c.dismiss())
}
let pressedOutside = false
dialog.addEventListener('pointerdown', (e) => {
  pressedOutside = e.target === dialog
})
dialog.addEventListener('click', (e) => {
  if (pressedOutside && e.target === dialog) c.guard(() => c.dismiss())
  pressedOutside = false
})
const clearError = () => {
  const alert = $('#modalError')
  if (alert) alert.hidden = true
}
let submitting = null
document.addEventListener('submit', (e) => {
  e.preventDefault()
  if (!c.submit || c.busy || submitting === e.target) return
  const form = e.target
  submitting = form
  clearError()
  c.guard(() => c.submit(e)).finally(() => {
    if (form === submitting) submitting = null
  })
})
document.addEventListener(
  'invalid',
  (e) => {
    const detail = e.target.closest('details')
    if (detail) detail.open = true
  },
  true
)
let suppress = null
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-act]')
  if (!button || button.disabled || button.closest('[inert]')) return
  if (c.busy && !(c.stop && button.dataset.act === 'close')) return
  if (suppress && suppress === button) {
    e.preventDefault()
    suppress = null
    return
  }
  const { act: name, id = '' } = button.dataset
  c.guard(async () => {
    assert(Object.hasOwn(actions, name), 'Unbekannte Aktion.')
    clearError()
    if (
      c.edit &&
      !['close', 'suggest', 'usePerson', 'delete', 'download'].includes(name) &&
      c.beforeLeave &&
      !(await c.beforeLeave())
    )
      return
    if (c.navOpen && !['toggleNav', 'hideNav'].includes(name)) c.nav(false)
    if (['backup', 'export', 'print', 'download', 'oneEvent', 'allEvents', 'shareTask'].includes(name)) {
      const view = c.f,
        filters = JSON.stringify(view),
        portfolio = c.portfolio
      await c.latest()
      assert(
        view === c.f && portfolio === c.portfolio && JSON.stringify(c.f) === filters,
        'Auswahl wurde geändert. Bitte starte den Export erneut.'
      )
    }
    return actions[name](c, id, e)
  })
})
document.addEventListener('keydown', (e) => {
  // Nach einem abgelehnten cancel schließt das nächste Escape den Dialog, ohne die Seite zu fragen.
  if (e.key === 'Escape' && c.busy && !c.stop) return e.preventDefault()
  if (e.key === 'Escape' && c.navOpen && !$('dialog[open]')) {
    actions.hideNav(c)
    return
  }
  if (!c.s || $('dialog[open]')) return
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    c.nav(false)
    actions.search(c)
  }
  if (e.target.matches('[data-shift]') && e.altKey && ['ArrowRight', 'ArrowLeft'].includes(e.key)) {
    e.preventDefault()
    const t = find(c.s, 'tasks', e.target.dataset.shift)
    c.guard(() => shiftTask(c, t, e.key === 'ArrowRight' ? 1 : -1))
  }
})
document.addEventListener('input', (e) => {
  const el = e.target
  if (el.matches('input[data-filter]')) filter(c, el.dataset.filter, el.value)
})
document.addEventListener('change', (e) => {
  const el = e.target
  c.guard(async () => {
    if (el.matches('[data-choice]')) {
      c.f.scenario = $$('#main [data-choice]:checked').map((i) => i.dataset.choice)
      $('#scenarioTotal').innerHTML = scenarioResults(c)
      return
    }
    if (el.matches('select[data-filter]')) filter(c, el.dataset.filter, el.value)
    if (el.dataset.move) {
      const t = find(c.s, 'tasks', el.dataset.move)
      try {
        await move(c, t, el.value)
      } catch (e) {
        el.value = t.status
        throw e
      }
    }
    if (el.dataset.step) {
      try {
        await step(c, el)
      } catch (e) {
        el.checked = !el.checked
        throw e
      }
    }
  })
})
let held = null
document.addEventListener('dragstart', (e) => {
  const el = e.target.closest('[data-card]')
  if (!el || !el.draggable) return
  held = find(c.s, 'tasks', el.dataset.card)
  c.moving = true
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/plain', held.id)
  el.classList.add('dragging')
})
const dropArea = (e) => (held ? e.target.closest('[data-drop]') : e.target.closest('.drop-zone'))
document.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types.includes('Files') || held) e.preventDefault()
  const node = dropArea(e)
  if (!node || $('dialog[open]')) return
  e.preventDefault()
  e.dataTransfer.dropEffect = held ? 'move' : 'copy'
  node.classList.add('over')
})
document.addEventListener('dragleave', (e) => {
  const el = dropArea(e)
  if (el && !el.contains(e.relatedTarget)) el.classList.remove('over')
})
function doneDragging() {
  for (const el of $$('.over,.dragging')) el.classList.remove('over', 'dragging')
  held = null
  c.moving = false
}
document.addEventListener('dragend', doneDragging)
document.addEventListener('drop', (e) => {
  if (e.dataTransfer?.types.includes('Files') || held) e.preventDefault()
  const area = dropArea(e),
    row = held
  doneDragging()
  if (!area || $('dialog[open]')) return
  e.preventDefault()
  c.guard(async () => {
    if (row) return move(c, row, area.dataset.drop)
    if (e.dataTransfer.files.length) {
      assert(e.dataTransfer.files.length === 1, 'Bitte je Dokument eine Datei ablegen.')
      const file = e.dataTransfer.files[0]
      newRow(c, 'files:' + c.focus, { title: file.name.slice(0, 180) }, { file })
    }
  })
})
// A sticky row heading can cover a cell which the browser considers on screen.
// Reposition only keyboard focus so a pointer drag keeps its original coordinates.
function revealCell(target) {
  if (document.activeElement !== target || !target.matches(':focus-visible')) return
  const wrapper = target.closest('.scroll,.g-scroll')
  const row = target.closest('tr,.g-row')
  if (!wrapper || !row) return
  const fixed = row.firstElementChild
  const frame = wrapper.getBoundingClientRect()
  const item = target.getBoundingClientRect()
  const inset = (start, end, min, max) => {
    if (end - start >= max - min) return (start + end - min - max) * 0.5
    const gap = Math.min(5, (max - min - end + start) / 2)
    if (start < min + gap) return start - min - gap
    if (end > max - gap) return end - max + gap
    return 0
  }
  if (!fixed.contains(target)) {
    const left = fixed.getBoundingClientRect().right
    const dx = inset(item.left, item.right, left, frame.left + wrapper.clientWidth)
    if (Math.abs(dx) > 0.45) wrapper.scrollLeft += dx
  }
  const head = wrapper.querySelector('.g-header')
  if (head)
    wrapper.scrollTop += inset(
      item.top,
      item.bottom,
      head.getBoundingClientRect().bottom,
      frame.top + wrapper.clientHeight
    )
  const box = target.getBoundingClientRect()
  const dy = inset(box.top, box.bottom, $('#bar').getBoundingClientRect().bottom, innerHeight)
  if (Math.abs(dy) > 0.45) window.scrollBy(0, dy)
}
document.addEventListener('focusin', (event) => {
  const target = event.target
  if (target.matches('.g-row button,.workload button')) requestAnimationFrame(() => revealCell(target))
})
// Drag the existing bar itself. A keyboard alternative is available via Alt + arrow keys.
document.addEventListener('pointerdown', (e) => {
  const bar = e.target.closest('[data-shift]')
  if (!bar || e.button !== 0 || c.moving || !e.isPrimary) return
  const start = e.clientX,
    t = find(c.s, 'tasks', bar.dataset.shift),
    step = bar.closest('.g-line').getBoundingClientRect().width / Number(c.f.span)
  const ctl = new AbortController()
  let delta = 0,
    drag = false
  const stop = (evt) => {
    if (evt.pointerId !== e.pointerId) return
    ctl.abort()
    if (!drag) return
    bar.style.removeProperty('translate')
    bar.classList.remove('shifting')
    c.moving = false
    suppress = bar
    setTimeout(() => {
      if (suppress === bar) suppress = null
    }, 400)
    if (evt.type === 'pointerup' && delta) c.guard(() => shiftTask(c, t, delta))
  }
  const opts = { signal: ctl.signal }
  window.addEventListener('pointerup', stop, opts)
  window.addEventListener('pointercancel', stop, opts)
  window.addEventListener(
    'pointermove',
    (ev) => {
      if (ev.pointerId !== e.pointerId || !bar.isConnected) return
      if (!drag && Math.abs(ev.clientX - start) < 6) return
      if (!drag) {
        drag = true
        c.moving = true
        bar.classList.add('shifting')
        bar.setPointerCapture?.(ev.pointerId)
      }
      delta = Math.round((ev.clientX - start) / step)
      bar.style.translate = delta * step + 'px 0'
    },
    opts
  )
})
window.addEventListener('afterprint', () => $('#paper').replaceChildren())
async function start() {
  try {
    const area = await c.repo.init((read) => unlock(c, read))
    c.switchArea(area)
    attachOutlook(c)
    if (c.repo.adopted) c.toast('Bereiche aus dem Notspeicher übernommen. Du findest sie in der Liste.', 8000)
    c.repo.notice = (id, rev) => {
      if (!c.team && id === c.s.id && rev !== c.s.rev) c.refresh()
    }
    const visible = () => document.visibilityState === 'visible'
    window.addEventListener('focus', () => c.refresh())
    window.addEventListener('pageshow', () => c.refresh())
    document.addEventListener('visibilitychange', () => {
      if (visible()) {
        c.clock()
        c.refresh()
      }
    })
    window.addEventListener('pagehide', () => {
      c.mcp.stop()
      if (c.team) c.team.close()
    })
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        // Ein anderes Fenster kann den Schutz inzwischen eingerichtet haben.
        if (c.repo.header || pref('protected', false)) return c.repo.leave()
        if (c.team?.stopped) c.guard(() => actions.disconnect(c))
        else c.render()
      }
    })
    setInterval(() => {
      if (visible()) c.refresh()
    }, 1400)
    setInterval(() => {
      if (visible()) c.clock()
    }, 1000)
    const pending = await c.repo.drafts(area.id)
    if (pending.length && c.s === area && !$('dialog[open]')) c.guard(() => actions.drafts(c))
  } catch (error) {
    if (error.changed) return location.reload()
    $('#main').innerHTML =
      `<section class="card info-card"><h1>Bereich konnte nicht geöffnet werden</h1>${note(esc(explain(error)), 'warn')}
  <p>Die gespeicherten Daten werden nicht zurückgesetzt. ${pref('protected', false) ? 'Schließe andere Fenster der PMO Suite oder starte den Browser neu, oft sind sie danach wieder da. Löschen ist der letzte Ausweg.' : 'Öffne eine vorhandene Sicherung oder versuche es erneut.'}</p><div class="actions">${btn('retry', 'Erneut versuchen', 'RefreshCw')}${pref('protected', false) ? btn('startOver', 'Daten löschen und neu beginnen', 'Trash2') : btn('restore', 'Sicherung öffnen', 'Upload')}</div></section>`
    actions.retry = () => location.reload()
  }
}
start()
