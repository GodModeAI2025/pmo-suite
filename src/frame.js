import { find } from './core.js'
import { alerts, scopeProjects } from './metrics.js'
import { I, esc, act, btn, iconBtn, initialsEl, repoLink, select, asOptions, note } from './ui.js'
import { pref } from './store.js'
import { protectQuestion } from './protect.js'
export const sections = [
  [
    'Portfolio',
    [
      ['home', 'Übersicht', 'LayoutDashboard'],
      ['projects', 'Projekte', 'FolderKanban'],
      ['requests', 'Anträge', 'Inbox'],
    ],
  ],
  [
    'Planung',
    [
      ['tasks', 'Aufgaben', 'SquareCheckBig'],
      ['timeline', 'Zeitplan', 'ChartGantt'],
      ['resources', 'Ressourcen', 'Users'],
      ['calendar', 'Kalender', 'CalendarDays'],
      ['time', 'Zeiterfassung', 'Clock3'],
    ],
  ],
  [
    'Steuerung',
    [
      ['finance', 'Finanzen', 'Wallet'],
      ['risks', 'Risiken', 'ShieldAlert'],
      ['decisions', 'Entscheidungen', 'GitPullRequest'],
      ['reports', 'Berichte', 'ChartNoAxesCombined'],
    ],
  ],
  [
    'Zusammenarbeit',
    [
      ['mind', 'Mindmap', 'Workflow'],
      ['documents', 'Dokumente', 'Files'],
      ['messages', 'Aktivität', 'MessagesSquare'],
    ],
  ],
]
export const titles = Object.fromEntries(
  [
    ...sections.flatMap(([, a]) => a),
    ['project', 'Projekt'],
    ['settings', 'Einstellungen'],
    ['webmcp', 'WebMCP'],
    ['more', 'Verbindungen'],
  ].map(([id, n]) => [id, n])
)
export const menuEntry = (id, name, icon, mark = '') =>
  act('page', id, I(icon, 18) + esc(name) + mark, 'navbtn')
export const headingFor = (c) => (c.page === 'project' ? c.project?.title || 'Projekte' : titles[c.page])
export function sidebar(c) {
  const s = c.s
  const remote = c.team ? 'Teamdienst' : s.demo ? 'Demodaten' : 'Lokaler Bereich'
  const entry = (id, name, icon, mark = '') =>
    act(
      'page',
      id,
      I(icon, 18) + '<span>' + esc(name) + '</span>' + mark,
      'navbtn',
      '',
      'aria-current="' + ((c.page === 'project' ? 'projects' : c.page) === id ? 'page' : 'false') + '"'
    )
  const req = s.requests.filter(
    (r) => r.status === 'review' && (!c.portfolio || r.portfolio === c.portfolio)
  ).length
  return `<div class="brandline">${act('page', 'home', '<img width="34" height="34" src="' + __BRAND__ + '" alt=""><b>PMO Suite</b>', 'brand', 'PMO Suite, Übersicht')}${iconBtn('hideNav', 'Navigation schließen', 'X', '', 'mobile')}</div>
 ${act('areas', '', `<span class="space-icon">${I(c.team ? 'Cloud' : 'Building2', 18)}</span><span class="line"><strong>${esc(s.name)}</strong><small>${remote}</small></span>${I('ChevronsUpDown', 15)}`, 'workspace', '', 'title="Arbeitsbereich wechseln"')}
 <nav aria-label="Hauptnavigation" class="nav-scroll">${sections.map(([title, list]) => `<div class="section"><h2>${title}</h2>${list.map(([id, text, icon]) => entry(id, text, icon, id === 'requests' && req ? '<span class="count">' + req + '</span>' : '')).join('')}</div>`).join('')}</nav>
 <div class="side-foot">
 ${entry('webmcp', 'WebMCP', 'Sparkles', '<span class="mcpdot ' + (c.mcp.active ? 'enabled' : '') + '" title="' + (c.mcp.active ? 'Aktiv' : 'Inaktiv') + '"></span>')}
 ${entry('more', 'Verbindungen', 'Plug')}
 ${entry('settings', 'Einstellungen', 'Settings')}
 </div>`
}
export function topbar(c) {
  const { s, page } = c,
    owner = find(s, 'people', c.me)
  const current = page === 'project' ? c.project?.number : titles[page]
  const parent =
    page === 'project'
      ? 'Projekte'
      : sections.find(([, items]) => items.some(([id]) => id === page))?.[0] || 'Arbeitsbereich'
  const notify = alerts(s, scopeProjects(s, c.portfolio)).length
  const avatar = c.team ? c.team.who : owner?.name || 'Projektbüro'
  const persist = c.team
    ? 'Teamdienst'
    : c.repo.kind === 'memory'
      ? 'Ungesichert'
      : c.repo.kind === 'localstorage'
        ? 'Im Browser'
        : c.repo.header
          ? 'Lokal verschlüsselt gespeichert'
          : 'Lokal gespeichert'
  return `<div class="bread">${iconBtn('toggleNav', 'Navigation ein- oder ausblenden', 'PanelLeft', '', 'nav-toggle')}<span class="parent">${esc(parent)}</span><span class="crumb-icon">${I('ChevronRight', 14)}</span><strong>${esc(current)}</strong></div>
 <div class="bar-tools">${act('search', '', I('Search', 17) + '<span>Suchen …</span><kbd aria-hidden="true">⌘ K</kbd>', 'search-main', '', 'aria-keyshortcuts="Meta+k Control+k" title="Arbeitsbereich durchsuchen"')}
 ${iconBtn('connectInfo', persist, c.team ? 'CloudCheck' : 'DatabaseZap', '', 'save-state')}
 ${repoLink()}${iconBtn('help', 'Hilfe und Browsertest', 'CircleHelp', '', 'help-main')}
 ${act('alerts', '', I('Bell', 19) + (notify ? '<span class="notif"></span>' : ''), 'icon-btn', 'Hinweise, ' + notify + ' Einträge')}
 ${act('profile', '', initialsEl(avatar, owner?.color || 'indigo'), 'profile', 'Profil, ' + avatar)}
 </div>`
}
export const scopeSelect = (c) =>
  select(
    'portfolio',
    'Portfolio wechseln',
    asOptions(c.s.portfolios, 'Alle Portfolios'),
    c.portfolio,
    'Layers',
    'white'
  )
export function banners(c) {
  if (c.error)
    return note(
      esc(c.error) + ' ' + btn('refresh', 'Erneut versuchen', 'RefreshCw', '', 'small'),
      'warn',
      'TriangleAlert'
    )
  if (!c.team && c.repo.kind === 'memory')
    return note(
      'Browserdaten sind blockiert. Neue Einträge bleiben nur in diesem Tab. ' +
        btn('backup', 'Sicherung erstellen', 'Download', '', 'small'),
      'warn',
      'TriangleAlert'
    )
  if (!c.team && c.repo.kind === 'localstorage')
    return note(
      'Eingeschränkter Browserspeicher. Versionskopien und Eingabeentwürfe bleiben nur in diesem Tab.',
      'warn',
      'TriangleAlert'
    )
  if (c.team)
    return note(
      'Teamdienst · ' +
        esc(c.team.who) +
        ' · ' +
        esc(c.team.role) +
        ' ' +
        btn('disconnect', 'Trennen', '', '', 'small'),
      'cloud',
      'Cloud'
    )
  const stuck = c.repo.stuck
    ? note(
        'Im Browserspeicher liegen noch lesbare Daten, die sich nicht übernehmen ließen. Gib Speicher frei und lade die Seite neu. Bleibt der Hinweis, sind diese Reste oder deine gespeicherten Ansichten beschädigt.',
        'warn',
        'TriangleAlert'
      )
    : ''
  if (c.repo.damaged)
    return (
      stuck +
      note(
        (c.repo.damaged === 1
          ? 'Ein Arbeitsbereich ist beschädigt und lässt sich nicht öffnen. '
          : c.repo.damaged + ' Arbeitsbereiche sind beschädigt und lassen sich nicht öffnen. ') +
          'Ist davon ein früherer Stand lesbar, setzt ihn die App beim Ändern des Kennworts ein. ' +
          btn('areas', 'Bereiche verwalten', '', '', 'small'),
        'warn',
        'TriangleAlert'
      )
    )
  if (stuck) return stuck
  if (c.repo.kind === 'indexeddb' && !c.repo.header && !c.s.demo && pref('protect', '') !== 'no')
    return protectQuestion()
  return ''
}
