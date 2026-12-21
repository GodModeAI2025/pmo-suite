// All examples are fictional. Seed once per local browser database.
import { today, addDays, monday, month, days, emptyState, blank, defaultWeek } from './core.js'
import { validate } from './schema.js'
export function demoState(now = today()) {
  const s = emptyState('Beispielbereich', true),
    base = monday(now)
  const add = (t, o) => {
    const r = { ...blank(s, t, o.project || ''), ...o, v: 0 }
    s[t].push(r)
    return r
  }
  for (const [id, name, goal, cap, color] of [
    ['pf1', 'Digitalisierung', 'Dienste vereinfachen und Wartezeiten verkürzen', 1090000, 'violet'],
    ['pf2', 'Organisation', 'Die Zusammenarbeit der Standorte verbessern', 760000, 'blue'],
    ['pf3', 'Nachhaltigkeit', 'Ressourcenverbrauch und Betriebskosten senken', 610000, 'teal'],
  ])
    add('portfolios', { id, name, goal, cap: cap * 100, color })
  const profiles = [
    ['Mila Sommer', 'Produkt', 'Projektleitung', 'Strategie, UX, Scrum', 86, 'violet'],
    ['Jonas Winter', 'Technik', 'Engineering', 'Web, API, Datenanalyse', 94, 'blue'],
    ['Aylin Kaya', 'Betrieb', 'Prozessmanagement', 'Logistik, Einkauf, Qualität', 82, 'orange'],
    ['Leo Hahn', 'Produkt', 'Design', 'Design, UX, Workshops', 75, 'teal'],
    ['Nora Kern', 'Technik', 'Entwicklung', 'App, Datenanalyse, API', 90, 'pink'],
    ['Emil Sturm', 'Betrieb', 'Controlling', 'Finanzen, Einkauf, Risiko', 79, 'indigo'],
    ['Lina Mohr', 'Produkt', 'Konzeption', 'Training, Redaktion, Strategie', 72, 'sky'],
    ['Ben Linde', 'Technik', 'Qualitätssicherung', 'Tests, Web, Energie', 85, 'green'],
  ]
  for (const [i, [name, team, role, skills, rate, color]] of profiles.entries())
    add('people', {
      id: 'm' + i,
      name,
      team,
      role,
      skills,
      rate: rate * 100,
      billRate: (rate + 40) * 100,
      color,
      week: [...defaultWeek.slice(0, 4), i === 2 || i === 6 ? 0 : 420, 0, 0],
    })
  const projects = [
    [
      'Kundenportal 2.0',
      'PanelsTopLeft',
      'violet',
      1,
      0,
      260,
      5,
      45,
      'Zugang und Self-Service vereinfachen.',
      'Prototyp abnehmen',
      'Barrierefreiheit prüfen',
      'Portalseiten entwickeln',
      'UX',
    ],
    [
      'Logistikzentrum Nord',
      'Warehouse',
      'blue',
      2,
      2,
      340,
      6,
      36,
      'Durchlaufzeiten im Wareneingang senken.',
      'Transportkonzept abnehmen',
      'Lieferfenster abstimmen',
      'Lagertechnik aufbauen',
      'Logistik',
    ],
    [
      'Mobile Service-App',
      'Smartphone',
      'teal',
      1,
      4,
      185,
      4,
      62,
      'Aufträge direkt vor Ort dokumentieren.',
      'App im Feld testen',
      'Fehlermeldungen auswerten',
      'Schnittstellen anbinden',
      'App',
    ],
    [
      'Energie-Monitoring',
      'Leaf',
      'orange',
      3,
      7,
      210,
      7,
      40,
      'Lastspitzen rechtzeitig erkennen.',
      'Messpunkte einrichten',
      'Sensordaten auswerten',
      'Pilotbereich ausstatten',
      'Energie',
    ],
    [
      'Markenauftritt',
      'Sparkles',
      'pink',
      2,
      3,
      118,
      3,
      32,
      'Das Erscheinungsbild für digitale Kanäle vereinheitlichen.',
      'Gestaltungssystem entwickeln',
      'Varianten präsentieren',
      'Bildsprache abstimmen',
      'Design',
    ],
    [
      'Lernplattform',
      'GraduationCap',
      'indigo',
      1,
      6,
      129,
      8,
      31,
      'Einarbeitung für neue Teammitglieder bündeln.',
      'Kurse konzipieren',
      'Inhalte redigieren',
      'Lernpfade erproben',
      'Training',
    ],
    [
      'Datenplattform',
      'Cpu',
      'sky',
      1,
      1,
      297,
      7,
      55,
      'Zahlen an einem Ort auswertbar machen.',
      'Quellen verbinden',
      'Datenqualität prüfen',
      'Pilotdaten abgleichen',
      'API',
    ],
    [
      'Standortwerkstatt',
      'Wrench',
      'green',
      2,
      2,
      92,
      3,
      43,
      'Abläufe zwischen den Standorten angleichen.',
      'Teams befragen',
      'Workshops moderieren',
      'Ergebnisse bereitstellen',
      'Qualität',
    ],
    [
      'Kreislaufkonzept',
      'Route',
      'blue',
      3,
      5,
      155,
      8,
      64,
      'Mehrwegverpackungen einführen.',
      'Kosten vergleichen',
      'Pilotstandorte auswählen',
      'Rücklauf erproben',
      'Einkauf',
    ],
    [
      'Digitale Akte',
      'BookOpen',
      'orange',
      1,
      4,
      136,
      9,
      38,
      'Die Ablage für das Team strukturieren.',
      'Aktenplan erstellen',
      'Zugriffe abstimmen',
      'Testdaten übernehmen',
      'Web',
    ],
    [
      'Werkstatt für Ideen',
      'Lightbulb',
      'amber',
      2,
      0,
      88,
      0,
      89,
      'Interne Ideen bewerten und rasch erproben.',
      'Kriterien formulieren',
      'Themen sammeln',
      'Auftakt vorbereiten',
      'Strategie',
    ],
    [
      'Grüne Standorte',
      'Globe',
      'green',
      3,
      7,
      172,
      0,
      120,
      'Flächen besser nutzen und Energie sparen.',
      'Bestand prüfen',
      'Flächen vermessen',
      'Maßnahmen erproben',
      'Energie',
    ],
  ]
  const monthly = [0.74, 1.05, 0.82, 1.2, 1.03, 1.32, 0.95, 1.48, 1.24, 1.7, 1.48, 1.96]
  for (const [
    i,
    [title, icon, color, port, lead, thousands, span, until, objective, job, next, dev, skill],
  ] of projects.entries()) {
    const id = 'p' + (i + 1),
      manager = 'm' + lead,
      start = span ? month(now, 1 - span) : addDays(base, 14),
      end = addDays(base, until)
    const p = add('projects', {
      id,
      number: 'P-' + (101 + i),
      title,
      portfolio: 'pf' + port,
      manager,
      objective,
      start,
      end,
      budget: thousands * 100000,
      icon,
      color,
      priority: [0, 1, 3].includes(i) ? 'high' : 'normal',
      method: ['agile', 'classic', 'hybrid'][i % 3],
      phase: span ? 'active' : 'planned',
      description: objective + ' Das Projektbüro koordiniert Planung, Umsetzung und Abnahme.',
      fields: [
        { key: 'Bereich', value: s.people[lead].team },
        { key: 'Kostenstelle', value: 'K-' + (120 + i) },
      ],
      sponsor: 'Lenkungskreis ' + s.portfolios[port - 1].name,
    })
    if ([0, 2, 7, 9, 10, 11].includes(i)) {
      const [stage, chance, amount, follow, action, customer] = {
        0: ['won', 100, 310000, 0, '', 'Fachbereich West'],
        2: ['won', 100, 215000, 0, '', 'Fachbereich West'],
        7: ['lost', 0, 59000, 0, '', 'Musterbereich Blau'],
        9: ['offer', 55, 184000, 3, 'Angebot besprechen', 'Musterbereich Blau'],
        10: ['lead', 20, 112000, 7, 'Anforderungen klären', 'Musterbereich Nord'],
        11: ['talks', 80, 215000, -1, 'Vertragsentwurf prüfen', 'Fachbereich West'],
      }[i]
      p.sponsor = customer
      p.deal = {
        stage,
        chance,
        amount: amount * 100,
        contact: customer === 'Fachbereich West' ? 'Ida Weiß' : '',
        next: follow ? addDays(now, follow) : '',
        action,
      }
    }
    const firstEnd = span > 1 ? addDays(start, 13) : addDays(start, 4)
    const first = add('tasks', {
      id: 't' + (i + 1) + 'a',
      project: id,
      person: manager,
      title: 'Projektauftrag klären',
      start,
      end: firstEnd,
      status: span ? 'done' : 'todo',
      progress: span ? 100 : 0,
      estimate: 14 * 60,
      group: 'Planung',
    })
    const phaseStart = span ? addDays(base, -21) : addDays(firstEnd, 1)
    const prep = add('tasks', {
      id: 't' + (i + 1) + 'b',
      project: id,
      person: 'm' + ((lead + 1) % 8),
      title: dev,
      start: phaseStart,
      end: addDays(phaseStart, 18),
      status: span ? 'done' : 'todo',
      progress: span ? 100 : 0,
      estimate: (span + 2) * 540,
      group: 'Umsetzung',
      depends: [first.id],
    })
    const current = span ? addDays(base, -2) : addDays(prep.end, 1)
    const t = add('tasks', {
      id: 't' + (i + 1),
      project: id,
      title: job,
      person: manager,
      start: current,
      end: addDays(current, 8 + (i % 6)),
      estimate: 60 * [24, 30, 22, 18, 16, 11, 28, 18, 24, 16, 14, 9][i],
      priority: i < 4 ? 'high' : 'normal',
      status: span ? (i % 4 === 0 ? 'review' : 'doing') : 'todo',
      progress: span ? [90, 32, 55, 48, 90, 25, 65, 41, 90, 35][i] : 0,
      depends: [prep.id],
      skills: skill,
      group: 'Umsetzung',
      body: 'Gemeinsam mit dem Team vorbereiten. Ergebnisse und offene Punkte im Projekt dokumentieren.',
      checks: [
        { text: 'Rahmenbedingungen sammeln', done: !!span },
        { text: 'Ergebnis im Team vorstellen', done: false },
      ],
    })
    const nextTask = add('tasks', {
      id: 't' + (i + 1) + 'c',
      project: id,
      title: next,
      person: 'm' + ((lead + 3) % 8),
      start: addDays(t.end, 1),
      end: addDays(t.end, 7),
      estimate: 60 * (8 + (i % 5) * 4),
      depends: [t.id],
      group: 'Umsetzung',
    })
    add('tasks', {
      id: 't' + (i + 1) + 'm',
      project: id,
      title: 'Freigabe · ' + title,
      person: manager,
      start: end,
      end,
      kind: 'milestone',
      estimate: 0,
      depends: [nextTask.id],
      group: 'Abschluss',
    })
    if (!span) continue
    const factor =
      i === 1 ? 1.005 : i === 3 ? 0.9 : [0.63, 0.48, 0.42, 0.53, 0.35, 0.72, 0.56, 0.63, 0.69, 0.76][i]
    const weights = monthly.slice(-span).map((w, j) => w * (1 + Math.sin(j * 3 + i) * 0.18))
    const total = weights.reduce((a, b) => a + b, 0)
    for (let m = 0; m < span; m++) {
      const ref = month(now, 1 - span + m)
      const date = addDays(ref, Math.min(11, days(ref, now)))
      const billed = Math.round((p.budget * factor * weights[m]) / total)
      const plan = Math.round(
        (p.budget * 0.77 * [0.63, 0.97, 0.79, 1.09, 1.21, 0.86, 1.38, 1.21, 1.5][9 - span + m]) /
          (span * 1.35)
      )
      add('amounts', {
        project: id,
        category: ['Umsetzung', 'Software', 'Material', 'Dienstleistung'][(i + m) % 4],
        day: date,
        amount: billed,
        kind: 'expense',
        stage: 'actual',
        note: 'Leistungsnachweis ' + (m + 1),
      })
      add('amounts', {
        project: id,
        category: 'Projektkosten',
        day: date,
        amount: plan,
        kind: 'expense',
        stage: 'plan',
        note: 'Planrate ' + (m + 1),
      })
      if (i % 3 !== 1)
        add('amounts', {
          project: id,
          category: 'Leistungsabrechnung',
          day: date,
          amount: Math.round(billed * 1.32),
          kind: 'income',
          stage: 'actual',
          note: '',
        })
      if (i % 3 !== 1)
        add('amounts', {
          project: id,
          category: 'Honorar',
          day: date,
          amount: Math.round(plan * 1.4),
          kind: 'income',
          stage: 'plan',
          note: '',
        })
    }
    for (const [k, h] of [2.5, 4].entries()) {
      const actor = s.people[lead],
        d = addDays(base, k ? -3 : 0)
      add('logs', {
        project: id,
        person: manager,
        task: k ? prep.id : t.id,
        day: d,
        minutes: h * 60,
        billable: i % 3 === 0,
        rate: actor.rate,
        billRate: actor.billRate,
        note: k ? 'Abstimmung' : 'Vorbereitung',
      })
    }
  }
  for (const [i, [project, title, probability, impact, response]] of [
    ['p1', 'Testzugänge fehlen', 2, 3, 'Zugänge vor dem nächsten Durchlauf prüfen.'],
    ['p2', 'Lange Lieferfrist', 4, 4, 'Ergänzendes Angebot und alternative Anlieferung prüfen.'],
    ['p3', 'Geringe Beteiligung am Feldtest', 3, 3, 'Zusätzliche Testgruppe einplanen.'],
    ['p4', 'Schwankende Materialpreise', 3, 3, 'Einkaufspreise jede Woche abgleichen.'],
    ['p5', 'Absprachen zu Bildrechten', 2, 2, 'Freigabe vor Veröffentlichung einholen.'],
    ['p6', 'Verzögerte Rückmeldungen', 2, 2, 'Wöchentliche offene Sprechstunde anbieten.'],
    ['p7', 'Datenquelle wird abgelöst', 5, 4, 'Umstellung verbindlich abstimmen und Parallelbetrieb planen.'],
    ['p8', 'Terminüberschneidungen', 2, 4, 'Termine mit Vertretungen abstimmen.'],
  ].entries()) {
    const owner = s.projects.find((p) => p.id === project).manager
    add('risks', {
      project,
      title,
      owner,
      probability,
      impact,
      response,
      cost: 250000 * (1 + (i % 3)),
      end: addDays(now, 3 + i * 2),
    })
  }
  for (const [i, title] of [
    'Automatisierter Monatsbericht',
    'Digitaler Empfang',
    'Gemeinsamer Lernraum',
    'Flottenplanung',
  ].entries())
    add('requests', {
      title,
      owner: 'm' + i,
      portfolio: 'pf' + (1 + (i % 3)),
      description: 'Potenzial und Umsetzung in einer Pilotphase prüfen.',
      value: 5 - (i % 3),
      strategy: 4 - (i % 2),
      effort: i + 1,
      risk: 2 + (i % 2),
      urgency: 5 - i,
      budget: 4800000 + i * 3700000,
      start: addDays(base, 28),
      end: addDays(base, 141),
      status: i < 3 ? 'review' : 'draft',
    })
  add('absences', {
    title: 'Fachtag',
    person: 'm2',
    type: 'training',
    start: addDays(base, 2),
    end: addDays(base, 3),
    minutes: 0,
  })
  add('absences', {
    title: 'Urlaub',
    person: 'm4',
    type: 'leave',
    start: addDays(base, 8),
    end: addDays(base, 11),
    minutes: 0,
  })
  add('absences', {
    title: 'Designrunde',
    project: 'p1',
    person: 'm3',
    type: 'meeting',
    start: addDays(base, 3),
    end: addDays(base, 3),
    minutes: 90,
  })
  add('decisions', {
    title: 'Testkreis erweitern',
    project: 'p1',
    owner: 'm0',
    body: 'Zweite Gruppe für den Prototyp einladen.',
    end: addDays(now, 4),
  })
  add('comments', {
    project: 'p1',
    task: 't1',
    author: 'm3',
    body: 'Die neue Ansicht liegt zur Prüfung bereit. @Mila Sommer kannst du die Abnahme koordinieren?',
    mentions: ['m0'],
    at: Date.now() - 3480000,
  })
  add('notes', {
    project: 'p1',
    task: 't1',
    title: 'Protokoll der Designrunde',
    body: 'Navigation vereinfachen und mit zwei Gruppen testen. Die zweite Gruppe prüft die Tastaturbedienung.',
  })
  add('notes', {
    project: 'p2',
    task: '',
    title: 'Ablauf der Anlieferung',
    body: 'Material nach Bauabschnitt bündeln. Lieferfenster vorab bestätigen lassen.',
  })
  const ideas = [
    ['Self-Service', '', 'violet'],
    ['Zugang', 'n0', 'blue'],
    ['Hilfebereich', 'n0', 'teal'],
    ['Übersicht', 'n0', 'orange'],
    ['Ohne Passwort', 'n1', 'blue'],
    ['Fragen sammeln', 'n2', 'teal'],
    ['Häufige Aufgaben', 'n3', 'orange'],
  ]
  for (const [i, [title, parent, color]] of ideas.entries())
    add('nodes', { id: 'n' + i, project: 'p1', title, parent, color, task: i === 3 ? 't1' : '' })
  return validate(s)
}
