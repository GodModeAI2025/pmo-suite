import {
  labelOf,
  find,
  names,
  fmtDay,
  initials,
  traffic,
  priorities,
  statuses,
  allowed,
  clamp,
  safeUrl,
  fmtTime,
  rowActions,
} from './core.js'
export const $ = (selector, root = document) => root.querySelector(selector)
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]
export const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
  )
export const I = (icon, n = 18) =>
  icon
    ? `<svg aria-hidden="true" focusable="false" class="icon" width="${n}" height="${n}" viewBox="0 0 24 24"><use href="#i-${esc(icon)}" width="24" height="24"/></svg>`
    : ''
export const act = (action, id, body, cls = '', title = '', extra = '') =>
  `<button type="button" class="${cls}" data-act="${action}" data-id="${esc(id)}" ${title ? 'aria-label="' + esc(title) + '" title="' + esc(title) + '"' : ''} ${extra}>${body}</button>`
export const btn = (action, title, icon = '', id = '', cls = '', extra = '') =>
  act(action, id, I(icon, 17) + esc(title), 'btn ' + cls, '', extra)
export const iconBtn = (action, title, icon, id = '', cls = '', extra = '') =>
  act(action, id, I(icon, 18), 'icon-btn ' + cls, title, extra)
export const link = (url, content, cls = 'text-link', label = '') =>
  safeUrl(url)
    ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="${cls}" ${label ? 'aria-label="' + esc(label) + '" title="' + esc(label) + '"' : ''}>${content}</a>`
    : ''
export const repoLink = () =>
  __PROJECT_URL__
    ? link(__PROJECT_URL__, I('Github', 21), 'icon-btn git', 'Projekt auf GitHub öffnen, neuer Tab')
    : iconBtn('code', 'GitHub und Quellpaket', 'Github', '', 'git')
export const chip = (text, color = 'slate', dot = false) =>
  `<span class="chip ${color}">${dot ? '<i></i>' : ''}${esc(text)}</span>`
export const dot = (color = 'violet') => `<span class="dot ${color}" aria-hidden="true"></span>`
export const circle = (icon, color = 'violet', size = 19) =>
  `<span class="circle ${color}">${I(icon, size)}</span>`
export const health = (h) => chip(traffic[h], { good: 'green', warn: 'orange', bad: 'red' }[h], true)
export const urgency = (h) => chip(priorities[h], { low: 'slate', normal: 'blue', high: 'red' }[h])
export const taskChip = (h) =>
  chip(statuses[h], { todo: 'slate', doing: 'violet', review: 'orange', done: 'green' }[h], true)
export const riskChip = (n) =>
  chip(
    n >= 15 ? 'Hoch · ' + n : n >= 8 ? 'Mittel · ' + n : 'Niedrig · ' + n,
    n >= 15 ? 'red' : n >= 8 ? 'orange' : 'green'
  )
export const progress = (value, color = 'violet', label = 'Fortschritt') =>
  `<span class="progress ${color}" role="progressbar" aria-label="${esc(label)}" aria-valuenow="${clamp(value, 0, 100)}" aria-valuetext="${value} %"><span class="track"><span style="width:${clamp(value, 0, 100)}%"></span></span><b>${value} %</b></span>`
export const initialsEl = (name, color) =>
  `<span class="avatar ${color}" aria-hidden="true">${esc(initials(name))}</span>`
export const avatar = (person, withName = true) =>
  person
    ? `<span class="who" title="${esc(person.name)}">${initialsEl(person.name, person.color)}${withName ? '<span>' + esc(person.name) + '</span>' : ''}</span>`
    : '<span class="muted">Nicht zugewiesen</span>'
export const person = (s, id, withName = true) => avatar(find(s, 'people', id), withName)
export const personName = (s, id) => find(s, 'people', id)?.name || 'Nicht zugewiesen'
export const projectName = (s, id) => find(s, 'projects', id)?.title || '–'
export const projLink = (p, sub = true) =>
  p
    ? act(
        'project',
        p.id,
        `${circle(p.icon, p.color)}<span class="line"><strong>${esc(p.title)}</strong>${sub ? '<small>' + esc(p.number) + '</small>' : ''}</span>`,
        'entity',
        '',
        'title="Projekt öffnen"'
      )
    : '–'
export const taskLink = (t, sub = '') =>
  act(
    'task',
    t.id,
    `<span class="line"><strong>${esc(t.title)}</strong>${sub ? '<small>' + esc(sub) + '</small>' : ''}</span>`,
    'entity',
    '',
    'title="Aufgabe öffnen"'
  )
export const note = (msg, cls = '', icon = 'Info') =>
  `<div class="note ${cls}">${I(icon, 17)}<div>${msg}</div></div>`
export const empty = (title, desc = '', cta = '', icon = 'Inbox') =>
  `<div class="empty">${I(icon, 25)}<strong>${esc(title)}</strong>${desc ? '<p>' + esc(desc) + '</p>' : ''}${cta}</div>`
export const startBtn = (c, t, project = '', title = '') =>
  allowed(c.rights, t)
    ? btn(
        'new',
        title ||
          {
            tasks: 'Neue Aufgabe',
            projects: 'Neues Projekt',
            risks: 'Neues Risiko',
            requests: 'Neuer Antrag',
            portfolios: 'Neues Portfolio',
            people: 'Person hinzufügen',
            amounts: 'Neuer Posten',
            absences: 'Neuer Termin',
            files: 'Dokument hinzufügen',
            logs: 'Zeit buchen',
            decisions: 'Neue Entscheidung',
            nodes: 'Neue Idee',
            notes: 'Neue Notiz',
          }[t] ||
          'Neu',
        'Plus',
        t + ':' + project,
        'primary'
      )
    : ''
export const header = (title, buttons = '', subtitle = '', extra = '') =>
  `<div class="heading"><div>${extra}<h1>${esc(title)}</h1>${subtitle ? '<p>' + esc(subtitle) + '</p>' : ''}</div><div class="buttons">${buttons}</div></div>`
export const blockTitle = (title, controls = '', subtitle = '') =>
  `<div class="block-title"><div><h2>${esc(title)}</h2>${subtitle ? '<p>' + esc(subtitle) + '</p>' : ''}</div><div class="buttons">${controls}</div></div>`
export const card = (title, body, controls = '', cls = '') =>
  `<section class="card ${cls}">${title ? blockTitle(title, controls) : ''}${body}</section>`
export const actions = (c, t, r, addition = '') =>
  `<div class="row-actions">${addition}${iconBtn('edit', (allowed(c.rights, t) ? 'Bearbeiten' : 'Details') + ', ' + labelOf(r), allowed(c.rights, t) ? 'Pencil' : 'Eye', t + ':' + r.id)}</div>`
export function options(items, value) {
  const list = Array.isArray(items) ? items : Object.entries(items)
  return list
    .map(
      ([k, label]) =>
        `<option value="${esc(k)}" ${Array.isArray(value) ? (value.includes(k) ? 'selected' : '') : String(k) === String(value) ? 'selected' : ''}>${esc(label)}</option>`
    )
    .join('')
}
export const asOptions = (rows, blank = '', display = labelOf) => [
  ...(blank ? [['', blank]] : []),
  ...rows.map((r) => [r.id, display(r)]),
]
export const projectOpts = (s, placeholder = 'Alle Projekte', all = false) =>
  asOptions(
    s.projects.filter((p) => all || p.phase !== 'archived'),
    placeholder,
    (p) => p.number + ' · ' + p.title
  )
export const personOpts = (s, placeholder = 'Alle Personen') =>
  asOptions(
    s.people,
    placeholder,
    (p) =>
      p.name +
      (s.people.filter((x) => x.name === p.name).length > 1
        ? ' · ' + (p.team || 'ohne Team') + ' · ' + p.id.slice(-5)
        : '')
  )
export function select(name, title, items, selected, icon = '', cls = '') {
  return `<label class="picker ${cls}" title="${esc(title)}">${I(icon, 16)}<select autocomplete="off" aria-label="${esc(title)}" data-filter="${name}">${options(items, selected)}</select>${I('ChevronDown', 15)}</label>`
}
export const toggle = (filter, choices, selected, title) =>
  `<div role="group" aria-label="${esc(title)}" class="toggle">${choices.map(([val, label, icon]) => act('switch', filter + ':' + val, I(icon, 15) + esc(label), '', label, 'aria-pressed="' + (String(val) === String(selected)) + '"')).join('')}</div>`
export const tabs = (items, selected, action = 'tab') =>
  `<nav class="tabs" aria-label="Ansicht">${items.map(([id, text, icon]) => act(action, id, I(icon, 15) + esc(text), '', '', 'aria-current="' + (id === selected ? 'page' : 'false') + '"')).join('')}</nav>`
export const queryInput = (value, title = 'Suchen …') =>
  `<label class="query">${I('Search', 16)}<input type="search" autocomplete="off" aria-label="${esc(title)}" value="${esc(value)}" placeholder="${esc(title)}" data-filter="q"></label>`
export const toolbar = (...items) => `<div class="toolbar">${items.join('')}</div>`
export function table(head, rows, label, cls = '') {
  return `<div class="scroll"><table class="grid-table ${cls}" aria-label="${esc(label)}"><thead><tr>${head.map((h) => (typeof h === 'string' ? '<th scope="col">' + (h ? esc(h) : '<span class="sr">Aktionen</span>') + '</th>' : `<th scope="col" ${h.sort ? 'aria-sort="' + h.sort + '"' : ''}>${h.label}</th>`)).join('')}</tr></thead><tbody>${rows.map((row) => '<tr>' + row.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
}
export const keyval = (pairs, cls = '') =>
  `<dl class="props ${cls}">${pairs.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`
export function metrics(items, cls = '') {
  return `<div class="metrics ${cls}">${items
    .map(([label, val, desc, icon, color, action, id]) => {
      const content = `<div class="metric-head">${circle(icon, color, 18)}${esc(label)}</div><strong ${String(val).length > 12 ? 'style="font-size:clamp(1rem,' + (168 / String(val).length).toFixed(1) + 'cqi,1.96rem)"' : ''}>${esc(val)}</strong><small>${desc || ''}</small>`
      return action
        ? act(action, id || '', content, 'metric card', '', 'title="Details öffnen"')
        : '<article class="metric card">' + content + '</article>'
    })
    .join('')}</div>`
}
export const dateCell = (d, late) =>
  `<time datetime="${esc(d)}" class="${late ? 'danger-text' : ''}">${esc(fmtDay(d, 'numeric'))}</time>`
export const historyList = (list, max = 100) =>
  list.length
    ? '<div class="list">' +
      list
        .slice(0, max)
        .map(
          (e) =>
            `<div class="list-item">${circle(e.action === 'create' ? 'Plus' : e.action === 'delete' ? 'Trash2' : 'Pencil', e.action === 'delete' ? 'red' : 'slate', 16)}<div class="line"><strong>${esc(e.label)}</strong><small>${esc(e.who)} · ${names[e.table]} ${rowActions[e.action] || ''}</small></div><small>${fmtTime(e.at)}</small></div>`
        )
        .join('') +
      '</div>'
    : empty('Noch keine Änderungen', 'Neue Einträge und Bearbeitungen erscheinen hier.', '', 'History')
export const colorsCss = {
  green: '#1aa477',
  red: '#e65b6c',
  orange: '#f3a342',
  violet: '#6653e5',
  blue: '#4085ed',
  indigo: '#525abf',
  teal: '#1c9a98',
  sky: '#2394c6',
  amber: '#d99b19',
  slate: '#728096',
  pink: '#c2518d',
}
export function formatSize(n) {
  return n > 1048576
    ? (n / 1048576).toFixed(1).replace('.', ',') + ' MiB'
    : Math.max(1, Math.round(n / 1024)) + ' KiB'
}
