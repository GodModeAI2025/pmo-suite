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
  close,
  select,
  expectText,
  choose,
  type,
  pick,
  input,
  closed,
  getMain,
  watch,
  readDownload,
  upload,
  sha,
} from './checks.mjs'
import { addDays, today } from '../src/core.js'
import { unzipSync, strFromU8 } from 'fflate'
import ICAL from 'ical.js'

const file = (name, text, mimeType = 'text/csv') => ({
  name,
  mimeType,
  buffer: Buffer.isBuffer(text) ? text : Buffer.from(text),
})
const day = (t) => t.replaceAll('-', '')
const calendar = (t) =>
  file(
    'planung.ics',
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//PMO Suite//Pruefung//DE',
      'BEGIN:VEVENT',
      'UID:belegt-1',
      'DTSTAMP:20251216T151500Z',
      'DTSTART;TZID=Europe/Berlin:' + day(t) + 'T093000',
      'DTEND;TZID=Europe/Berlin:' + day(t) + 'T110000',
      'RRULE:FREQ=DAILY;COUNT=3',
      'SUMMARY:Auftrag abstimmen',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:belegt-2',
      'DTSTART;VALUE=DATE:' + day(t),
      'DTEND;VALUE=DATE:' + day(addDays(t, 2)),
      'SUMMARY:Fortbildung',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:abgesagt',
      'STATUS:CANCELLED',
      'DTSTART;VALUE=DATE:' + day(t),
      'SUMMARY:Absage',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n'),
    'text/calendar'
  )
const selection = (p, i) => p.locator('#dialog input[name=selected][value="' + i + '"]')
const doImport = (p, key, data, id) => upload(p, () => click(getMain(p), key, id), data)
export async function exchange(kind, url) {
  await suite(kind, 'austausch', async ({ context, note, screenshot, save }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    const before = await backup(p)
    const t = today(),
      end = addDays(t, 6)
    await go(p, 'more')
    const op = (key, data, id) => doImport(p, key, data, id)
    const projects = file(
      'Projekt.csv',
      '\ufeffNummer;Projekt;Start;Ende;Budget EUR;Portfolio;Leitung;Methode\r\nEX-123;"Wechsel; Grenze";' +
        t +
        ';' +
        end +
        ';"10300,25";Digitalisierung;Mila Sommer;Agil\r\n'
    )
    await op('loadCsv', projects, 'projects')
    await expectText(dialog(p), 'Wechsel; Grenze')
    await close(p)
    assert.deepEqual(await backup(p), before)
    await go(p, 'more')
    for (const k of ['projects', 'tasks']) {
      const f = await readDownload(p, () => click(p, 'template', k))
      assert.ok(f.name.endsWith('csv') && f.bytes.length > 60)
      save('vorlage-' + k + '.csv', f.bytes)
    }
    await op('loadCsv', projects, 'projects')
    await click(dialog(p), 'checkBatch', 'off')
    await select(p, 'csvForm', false)
    await watch(p).waitFor()
    await click(dialog(p), 'checkBatch', 'on')
    await select(p, 'csvForm')
    await go(p, 'more')
    const bad = file(
      'fehler.csv',
      'Aufgabe;Start;Ende\nKorrekt;' + t + ';' + end + '\nFalsch;' + t + ';' + end + ';EXTRA\n'
    )
    await op('loadCsv', bad, 'tasks')
    await p.locator('#toast').filter({ hasText: 'Import abgebrochen' }).waitFor()
    const tasks = file(
      'Arbeit.tsv',
      'Aufgabe\tNummer\tStart\tEnde\tAufwand in Minuten\tPerson\tPriorität\tArt\tGruppe\r\n=TEST(1)\tEX-123\t' +
        t +
        '\t' +
        end +
        '\t65\tMila Sommer\tHoch\tAufgabe\tKoordination\r\nPausenraum\tEX-123\t' +
        t +
        '\t' +
        end +
        '\t80\t\tNormal\tAufgabe\tOrganisation\r\n'
    )
    await op('loadCsv', tasks, 'tasks')
    await selection(p, 1).uncheck()
    await select(p, 'csvForm')
    let s = await backup(p)
    const pr = s.projects.find((x) => x.number === 'EX-123'),
      id = pr.id
    assert.equal(pr.method, 'agile')
    assert.equal(pr.budget, 1030025)
    const task = s.tasks.find((t) => t.project === id)
    assert.equal(task.estimate, 65)
    assert.equal(task.title, '=TEST(1)')
    assert.equal(s.tasks.length, before.tasks.length + 1)
    await go(p, 'tasks')
    await choose(p, 'project', id)
    const csv = await readDownload(p, () => click(p, 'export', 'tasks'))
    assert.ok(csv.bytes.toString().includes('"\u0027=TEST(1)"'))
    assert.ok(!csv.bytes.toString().includes('Pausenraum'))
    save('auswahl.csv', csv.bytes)
    note('Vorlagen, CSV und TSV, Abbruch, Auswahl, abweichende Zeilenbreite und Formelschutz', sha(csv.bytes))
    await go(p, 'more')
    await op('importAgenda', calendar(t))
    await pick(p, 'person', 'm0')
    await pick(p, 'project', id)
    await expectText(p.locator('#agendaRows'), '4 neu')
    await screenshot(p, 'termine')
    await select(p, 'agenda')
    await go(p, 'more')
    await op('importAgenda', calendar(t))
    await expectText(p.locator('#agendaRows'), '0 neu · 4 bereits vorhanden')
    assert.equal(await p.locator('button[form=agenda]').isEnabled(), false)
    await close(p)
    const ics = (await readDownload(p, () => click(p, 'allEvents'))).bytes.toString()
    save('alle.ics', ics)
    assert.ok(ics.endsWith('\r\n'))
    assert.ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75))
    const items = new ICAL.Component(ICAL.parse(ics)).getAllSubcomponents('vevent')
    assert.equal(items.length, s.tasks.filter((t) => t.status !== 'done').length)
    const main = items.find((e) => e.getFirstPropertyValue('summary') === '=TEST(1)')
    assert.equal(main.getFirstPropertyValue('dtend').toString(), addDays(end, 1))
    await go(p, 'tasks')
    await click(getMain(p), 'task', task.id)
    const one = await readDownload(p, () => click(dialog(p), 'oneEvent'))
    const item = new ICAL.Component(ICAL.parse(one.bytes.toString())).getAllSubcomponents('vevent')
    assert.equal(item.length, 1)
    assert.equal(item[0].getFirstPropertyValue('uid'), main.getFirstPropertyValue('uid'))
    await close(p)
    s = await backup(p)
    const entries = s.absences.filter((a) => a.project === id)
    assert.equal(entries.length, 4)
    assert.deepEqual(
      entries.filter((x) => x.minutes).map((x) => x.minutes),
      [90, 90, 90]
    )
    assert.equal(entries.find((x) => x.minutes === 0).end, addDays(t, 1))
    note(
      'ICS mit Serie, Absage, ganztägigem Termin und Dublettensperre. Export mit stabiler Kennung und exklusivem Ende.',
      items.length
    )
    await go(p, 'more')
    const eml = file(
      'thema.eml',
      [
        'From: Demo <ab@beispiel.invalid>',
        'Message-ID: <beispiel@beispiel.invalid>',
        'Subject: =?UTF-8?B?' + Buffer.from('Prüfung für Neuanlage').toString('base64') + '?=',
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=UTF-8',
        '',
        '<html><body><p>Auftrag <b>prüfen</b></p><img src="https://beispiel.invalid/nicht-laden.png"><script>text="UNERLAUBT"</script></body></html>',
      ].join('\r\n'),
      'message/rfc822'
    )
    await op('loadEml', eml)
    assert.equal(await input(p, 'title').inputValue(), 'Prüfung für Neuanlage')
    assert.equal(await input(p, 'body').inputValue(), 'Auftrag prüfen')
    await pick(p, 'project', id)
    await select(p)
    await go(p, 'more')
    await click(p, 'assistant')
    await pick(p, 'project', id)
    await type(
      p,
      'text',
      'Überschrift\n- Entwurf mit @Mila Sommer ' +
        end +
        '!\n- Entwurf mit @Mila Sommer ' +
        end +
        '!\n[x] Erledigt\nTODO: Aufgabe zwei\n3. Aufgabe drei'
    )
    await select(p, 'brief', false)
    assert.equal(await p.locator('#selection [name=selected]').count(), 3)
    await selection(p, 2).uncheck()
    await click(dialog(p), 'acceptSteps')
    await closed(p)
    await reload(p)
    s = await backup(p)
    const list = s.tasks.filter((x) => x.project === id)
    assert.equal(list.length, 4)
    assert.ok(list.some((x) => x.title === 'Prüfung für Neuanlage' && x.body === 'Auftrag prüfen'))
    const step = list.find((t) => t.title.startsWith('Entwurf mit'))
    assert.equal(step.end, end)
    assert.equal(step.person, 'm0')
    assert.equal(step.priority, 'high')
    assert.ok(!list.find((r) => r.title === 'Aufgabe drei'))
    note(
      'EML mit HTML und UTF-8 ohne Laden von Bildern. Protokollauswahl, Datum, Person, Priorität und Duplikate geprüft.'
    )
    const raw = Buffer.from(JSON.stringify(s))
    await upload(p, () => click(getMain(p), 'restore'), file('Sicherung.json', raw, 'application/json'))
    await ok(p, false)
    assert.deepEqual(await backup(p), s)
    await upload(p, () => click(getMain(p), 'restore'), file('Sicherung.json', raw, 'application/json'))
    await ok(p)
    await getMain(p).locator('.metrics').waitFor()
    const copy = await backup(p)
    assert.notEqual(copy.id, s.id)
    assert.deepEqual(copy.tasks, s.tasks)
    assert.deepEqual(copy.projects, s.projects)
    const invalid = { ...s, tasks: [...s.tasks, s.tasks[0]] }
    await upload(
      p,
      () => click(getMain(p), 'restore'),
      file('doppelt.json', JSON.stringify(invalid), 'application/json')
    )
    await p.locator('#toast').filter({ hasText: 'Doppelte Kennung' }).waitFor()
    assert.deepEqual(await backup(p), copy)
    note(
      'Projektdatei nach Abbruch unverändert, als eigener Bereich wiederhergestellt, ungültige Kopie verworfen',
      { projects: copy.projects.length, tasks: copy.tasks.length }
    )
    const all = await readDownload(p, async () => {
      await go(p, 'more')
      await click(p, 'export', 'all')
    })
    const book = unzipSync(all.bytes)
    assert.ok(strFromU8(book['xl/workbook.xml']).includes('Auslastung'))
    const taskXml = strFromU8(book['xl/worksheets/sheet4.xml'])
    assert.ok(taskXml.includes('=TEST(1)') && !taskXml.includes('<f>'))
    save('gesamt.xlsx', all.bytes)
    note('Excel mit sieben Tabellen. Gefährdete Zellinhalte sind Text.', sha(all.bytes))
  })
}

export async function reports(kind, url) {
  await suite(kind, 'berichte', async ({ context, note, save, screenshot }) => {
    const ctx = await context()
    const p = await ctx.newPage()
    await start(p, url)
    const original = await backup(p)
    const project = row(original, 'projects', 'p1')
    await go(p, 'reports')
    const types = await p
      .locator('[data-filter=report] option')
      .evaluateAll((os) => os.map((o) => [o.value, o.textContent]))
    assert.equal(types.length, 8)
    const opened = await ctx.newPage()
    if (kind === 'chromium')
      await p.evaluate(() => {
        window.print = () => (window.pmoPrintRequest = true)
      })
    for (const [key, text] of types) {
      await choose(p, 'report', key)
      const report = p.locator('#main .report')
      await expectText(report, text)
      const live = await report.locator('tbody tr').count()
      const download = (type) => readDownload(p, () => click(getMain(p), 'export', type))
      const html = await download('html'),
        book = await download('xlsx')
      save(key + '.html', html.bytes)
      save(key + '.xlsx', book.bytes)
      const plain = html.bytes.toString()
      assert.match(plain, /^<!doctype html>/)
      assert.doesNotMatch(plain, /<script|<button|<iframe|<form/i)
      await opened.setContent(plain)
      await expectText(opened.locator('h2').first(), text)
      assert.equal(await opened.locator('tbody tr').count(), live)
      const sheets = unzipSync(book.bytes)
      const sheetNames = Object.keys(sheets).filter((k) => k.startsWith('xl/worksheets/'))
      assert.ok(sheetNames.length)
      const rows = (strFromU8(sheets[sheetNames[0]]).match(/<row /g) || []).length - 1
      if (!['budget', 'status'].includes(key)) assert.equal(rows, live, 'Tabellenzeilen ' + key)
      if (['budget', 'status'].includes(key)) assert.equal(rows, original.projects.length)
      if (key === 'status') {
        await screenshot(p, 'statusbericht')
        await screenshot(opened, 'html')
      }
      let pdf = null
      if (kind === 'chromium') {
        await p.evaluate(() => (window.pmoPrintRequest = false))
        await click(p, 'print')
        await p.waitForFunction(() => window.pmoPrintRequest === true)
        const paper = p.locator('#paper')
        assert.equal(await paper.locator('tbody tr').count(), live)
        const file = await p.pdf({ printBackground: true, preferCSSPageSize: true })
        assert.equal(file.subarray(0, 5).toString(), '%PDF-')
        save(key + '.pdf', file)
        pdf = sha(file)
        await p.evaluate(() => window.dispatchEvent(new Event('afterprint')))
        assert.equal(await paper.innerText(), '')
      }
      note(text + ' · HTML, Tabellen und Druckvorlage', {
        html: sha(html.bytes),
        tables: sheetNames.length,
        firstSheetRows: rows,
        screenRows: live,
        pdf,
      })
    }
    await choose(p, 'report', 'status')
    await choose(p, 'project', project.id)
    const only = await readDownload(p, () => click(p, 'export', 'xlsx'))
    const sheet = unzipSync(only.bytes)
    const projects = strFromU8(sheet['xl/worksheets/sheet1.xml'])
    assert.equal(projects.match(/<row /g).length, 2)
    assert.ok(projects.includes(project.title))
    assert.equal(
      strFromU8(sheet['xl/worksheets/sheet2.xml']).match(/<row /g).length,
      1 + original.tasks.filter((t) => t.project === project.id).length
    )
    await choose(p, 'project', '')
    await choose(p, 'report', 'time')
    await choose(p, 'bill', 'true')
    const billed = await readDownload(p, () => click(p, 'export', 'xlsx'))
    assert.equal(
      strFromU8(unzipSync(billed.bytes)['xl/worksheets/sheet1.xml']).match(/<row /g).length,
      1 + original.logs.filter((t) => t.billable).length
    )
    await go(p, 'tasks')
    await choose(p, 'project', 'p1')
    const target = act(getMain(p), 'task', 't1')
    await target.waitFor()
    const exports = ['tasks', 'logs', 'amounts', 'risks']
    const pages = ['tasks', 'time', 'finance', 'risks']
    for (const [i, name] of pages.entries()) {
      await go(p, name)
      if (name === 'finance') await click(p, 'switch', 'ledger:lines')
      const csv = await readDownload(p, () => click(p, 'export', exports[i]))
      assert.ok(csv.bytes.toString().startsWith('\uFEFF"'))
      assert.equal(
        csv.bytes.toString().trimEnd().split('\r\n').length,
        1 + (await getMain(p).locator('table tbody tr').count())
      )
      save(name + '.csv', csv.bytes)
    }
    note('Projektumfang, abrechenbare Zeiten und vier Listenexporte entsprechen den aktiven Filtern')
  })
}
