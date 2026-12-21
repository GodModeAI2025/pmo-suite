import { tools, readTool, prepareTool, availableTools } from './tools.js'
import { assert, allowed, addDays, today } from './core.js'
import { header, note, table, keyval, chip, esc, card, btn, link, circle, $ } from './ui.js'
import { textArea } from './forms.js'
const api = () => {
  try {
    if (document.modelContext?.registerTool) return document.modelContext
    if (navigator.modelContext?.registerTool) return navigator.modelContext
  } catch {}
  return null
}
const shared =
  'Projekt- und Antragstitel, Nummern, Termine, Personen­namen, Auslastung, Beschlüsse, Risikotitel, Vertriebsphasen, Geschäftswerte und Summen des gesamten geöffneten Bereichs. Der aktuelle Ansichtsfilter gilt hier nicht.'
const trust =
  'Nur für einen Assistenten freigeben, dem du vertraust. Er kann Ergebnisse an seinen Anbieter übertragen. Anhänge, Kommentare, Vertriebskontakte, E-Mail-Felder, Freitextbeschreibungen und Zugangscodes werden nicht abgefragt.'
export class WebMCP {
  constructor(c) {
    this.c = c
    this.active = false
    this.proposals = false
    this.count = 0
    this.history = []
    this.ids = []
  }
  get supported() {
    return Boolean(api())
  }
  stop() {
    this.active = false
    this.proposals = false
    if (this.controller) {
      this.controller.abort()
      for (const name of this.ids)
        try {
          this.provider?.unregisterTool?.(name)
        } catch {}
    }
    this.controller = null
    this.provider = null
    this.ids = []
  }
  async enable(proposals) {
    const c = this.c,
      provider = api()
    assert(provider, 'Keine WebMCP-Schnittstelle im Browser verfügbar.')
    assert(allowed(c.rights, 'export'), 'Deine Rolle erlaubt keine Datenweitergabe.')
    const id = c.s.id
    const yes = await c.confirm(
      'WebMCP für diesen Tab freigeben?',
      keyval(
        [
          ['Bereich', esc(c.s.name)],
          ['Leserechte', shared],
          ['Änderungen', proposals ? 'Vorschläge mit einzelner Bestätigung' : 'Keine'],
        ],
        'vertical'
      ) + note(trust, 'warn', 'ShieldAlert'),
      proposals ? 'Lesen und vorschlagen' : 'Lesen erlauben'
    )
    if (!yes || id !== c.s.id) return
    this.stop()
    const controller = (this.controller = new AbortController()),
      signal = controller.signal
    this.provider = provider
    this.proposals = proposals
    try {
      for (const spec of availableTools(c.rights, proposals)) {
        const { name, title, description, inputSchema, table } = spec
        const tool = {
          name,
          title,
          description,
          inputSchema,
          annotations: { readOnlyHint: !table, untrustedContentHint: true, consequentialHint: !!table },
          execute: async (input = {}) => {
            const check = () =>
              assert(
                !signal.aborted &&
                  this.active &&
                  this.controller === controller &&
                  c.s.id === id &&
                  availableTools(c.rights, this.proposals).includes(spec),
                'Freigabe abgelaufen.'
              )
            check()
            const args = structuredClone(input)
            await c.refresh(true)
            check()
            let result
            if (!table) result = readTool(c.s, spec, args)
            else {
              assert(
                !c.busy && !$('dialog[open]'),
                'Schließe zuerst das offene Fenster oder warte, bis gespeichert wurde.'
              )
              const rev = c.s.rev
              const { ops, details } = prepareTool(c.s, spec, args, c.rights)
              const body =
                note(
                  'Ein Assistent schlägt diese Änderung vor. Entscheide selbst, ob du sie speichern möchtest.',
                  'warn',
                  'Sparkles'
                ) + keyval([['Bereich', esc(c.s.name)], ...details.map(([k, v]) => [k, esc(v)])], 'vertical')
              const ok = await c.confirm(title, body, 'Änderung speichern', false, 'consent', signal)
              check()
              if (ok) {
                await c.refresh(true)
                check()
                assert(c.s.rev === rev, 'Daten haben sich inzwischen geändert. Prüfe den Vorschlag erneut.')
                await c.save(ops, 'WebMCP · Änderung gespeichert', { source: 'WebMCP', revision: rev })
                result = { saved: true, id: ops[0].id, revision: c.s.rev }
              } else result = { saved: false, reason: 'Abgelehnt. Keine Wiederholung ohne neuen Auftrag.' }
            }
            check()
            this.history.unshift({
              at: Date.now(),
              name,
              status: table ? (result.saved ? 'Gespeichert' : 'Abgelehnt') : 'Gelesen',
            })
            this.history = this.history.slice(0, 20)
            this.count++
            if (c.page === 'webmcp') c.render()
            if (provider === document.modelContext) return result
            return { content: [{ type: 'text', text: JSON.stringify(result) }] }
          },
        }
        await provider.registerTool(tool, { signal })
        if (signal.aborted) return
        this.ids.push(name)
      }
      this.active = true
    } catch (error) {
      this.stop()
      throw new Error('Die Registrierung ist fehlgeschlagen. ' + error.message)
    }
    c.render()
    c.toast(this.ids.length + ' Werkzeuge freigegeben')
  }
}
export function webmcpPage(c) {
  const m = c.mcp,
    can = allowed(c.rights, 'export'),
    running = m.active
  const status = !can
    ? 'Keine Exportrechte'
    : running
      ? m.ids.length + ' Werkzeuge aktiv'
      : m.supported
        ? 'Verfügbar, aus'
        : 'WebMCP fehlt'
  const state = chip(status, running ? 'green' : m.supported && can ? 'violet' : 'orange', true)
  const controls =
    (running ? btn('mcpOff', 'Freigabe beenden', 'Power', '', 'danger') : '') +
    (can && m.supported
      ? (!running || m.proposals
          ? btn('mcpOn', 'Nur lesen', 'BookOpen', 'read', running ? '' : 'primary')
          : '') + (!running || !m.proposals ? btn('mcpOn', 'Lesen und vorschlagen', 'Sparkles', 'write') : '')
      : '')
  const history = table(
    ['Uhrzeit', 'Werkzeug', 'Ergebnis'],
    m.history.map((x) => [new Date(x.at).toLocaleTimeString('de-DE'), esc(x.name), x.status]),
    'Letzte WebMCP-Aufrufe'
  )
  const rows = tools.map((t) => {
    const active = m.ids.includes(t.name) && running
    const available = availableTools(c.rights, true).includes(t)
    return [
      `<span class="line"><strong>${esc(t.title)}</strong><small>${t.name}</small></span>`,
      chip(t.table ? 'Vorschlag' : 'Abfrage', t.table ? 'violet' : 'blue'),
      active ? chip('Aktiv', 'green', true) : available ? 'Aus' : 'Gesperrt',
      available ? btn('toolLocal', 'Vorschau', 'Play', t.name, 'small') : '',
    ]
  })
  return (
    header('WebMCP', state, 'Werkzeuge für deinen KI-Assistenten') +
    `
 <div class="columns"><section class="card info-card">${circle('Sparkles', 'violet', 22)}<h2>Mit dem Portfolio sprechen</h2>
 <p>Über WebMCP kann ein kompatibler Assistent direkt mit dieser geöffneten Seite arbeiten. Die PMO Suite enthält keinen Chatbot und benötigt dafür keinen eigenen KI-Schlüssel.</p>
 <ol><li>Öffne den gewünschten Arbeitsbereich in einem Browser mit WebMCP.</li>
 <li>Gib hier die Abfragen frei. Für Änderungen wähle „Lesen und vorschlagen“.</li>
 <li>Wähle die offene Seite in deinem Assistenten aus und stelle deine Frage. Jeden Schreibvorschlag bestätigst du einzeln hier in der App.</li></ol>
 <p class="example">„Welche Projekte sind kritisch? Zeig mir die nächsten Meilensteine und wer noch freie Kapazität hat.“</p>
 ${link('https://developer.chrome.com/docs/ai/webmcp/imperative-api', 'WebMCP-Dokumentation öffnen')}</section>
 <section class="card info-card">${circle('ShieldCheck', 'teal', 22)}<h2>Freigabe für „${esc(c.s.name)}“</h2>
 <p>${shared}</p><p>${trust}</p>
 <p>Beim Wechsel des Arbeitsbereichs oder beim Neuladen endet die Freigabe. Bereits gelesene Ergebnisse bleiben beim Empfänger.</p>
 ${!can ? note('Die aktuelle Rolle darf keine Daten exportieren.', 'warn') : !m.supported ? note('Dieser Browser stellt hier keine WebMCP-API bereit. Nutze einen unterstützten Browser über HTTPS oder localhost. Die lokale Vorschau unten funktioniert unabhängig davon.', 'warn') : ''}
 <div class="actions">${controls}</div></section></div>
 ${card('Werkzeuge', note('In der lokalen Vorschau siehst du die Eingaben und das Ergebnis. Dabei wird nichts an einen Assistenten geschickt oder gespeichert.') + table(['Funktion', 'Zugriff', 'Freigabe', 'Details'], rows, 'WebMCP-Werkzeuge'))}
 ${m.history.length ? card('Letzte Aufrufe in diesem Tab', history) : ''}`
  )
}
const example = (s, t) => {
  const p = s.projects.find((x) => x.phase !== 'archived'),
    user = s.people[0],
    task = s.tasks.find((t) => t.status === 'todo') || s.tasks[0]
  const data = {
    project: p?.id || '',
    task: task?.id || '',
    person: user?.id || '',
    title: 'Abnahme mit dem Team',
    start: today(),
    end: addDays(today(), 7),
    day: today(),
    budgetCents: 100000,
    version: task?.v ?? 0,
    status: task?.status === 'doing' ? 'review' : 'doing',
    probability: 3,
    impact: 4,
    minutes: 60,
  }
  return Object.fromEntries(t.inputSchema.required.map((k) => [k, data[k]]))
}
export function previewTool(c, id) {
  const t = availableTools(c.rights, true).find((x) => x.name === id)
  assert(t, 'Werkzeug nicht verfügbar.')
  c.modal(
    'Lokale Vorschau',
    `<h3>${esc(t.name)}</h3><p>${esc(t.description)}</p><details><summary>Eingabeschema</summary><pre>${esc(JSON.stringify(t.inputSchema, null, 2))}</pre></details>
 <form id="preview">${textArea('params', 'Eingabe als JSON', JSON.stringify(example(c.s, t), null, 2), { rows: t.table ? 8 : 3, maxlength: 5000 })}</form>
 <pre id="result" class="output" aria-live="polite" hidden></pre>`,
    btn('close', 'Schließen') +
      '<button class="btn primary" type="submit" form="preview">Vorschau ausführen</button>'
  )
  c.submit = () => {
    const el = $('#result')
    el.hidden = true
    el.textContent = ''
    const args = JSON.parse($('#preview').elements.params.value)
    const data = t.table
      ? { vorschau: true, aktion: prepareTool(c.s, t, args, c.rights).details }
      : readTool(c.s, t, args)
    el.textContent = JSON.stringify(data, null, 2)
    el.hidden = false
    el.scrollIntoView({ block: 'nearest' })
  }
}
