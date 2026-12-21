import assert from 'node:assert/strict'
import {
  suite,
  go,
  click,
  start,
  backup,
  dialog,
  close,
  select,
  expectText,
  type,
  input,
  closed,
  getMain,
  watch,
} from './checks.mjs'
import { today, addDays } from '../src/core.js'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { provision } from '../tools/outlook.mjs'

const mail = 'Betreff 831 · Demo'
const login = 'https://login.microsoftonline.com',
  graph = 'https://graph.microsoft.com',
  teams = 'https://teams.microsoft.com'
const cli = '11111111-2222-4333-8444-555555555555',
  org = '55555555-2222-4333-8444-555555555555'
const moment = () => Math.floor(Date.now() / 1000)
const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
// Local contract fixtures only. No account or network is used for the Microsoft endpoints.
async function mock(ctx, url, calls) {
  const redirects = new Map()
  const source = new URL(url)
  const day = today()
  let index = 0
  const endpoint = login + '/' + org + '/oauth2/v2.0/'
  await ctx.route('**/*', async (r) => {
    const req = r.request(),
      u = new URL(req.url()),
      path = u.pathname
    if (u.origin === source.origin && ['/', '/ms-auth.html'].includes(path)) return r.continue()
    if (process.env.QA_VERBOSE) console.log('[lokale Antwort]', req.method(), path)
    const headers = {
      'access-control-allow-origin': source.origin,
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': req.headers()['access-control-request-headers'] || '*',
      'cache-control': 'no-store',
    }
    const send = (json) => r.fulfill({ json, headers })
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers })
    if (u.origin === login) {
      if (path.endsWith('/discovery/instance'))
        return send({
          tenant_discovery_endpoint: login + '/' + org + '/v2.0/.well-known/openid-configuration',
          metadata: [
            {
              preferred_network: 'login.microsoftonline.com',
              preferred_cache: 'login.windows.net',
              aliases: ['login.microsoftonline.com', 'login.windows.net'],
            },
          ],
        })
      if (path.endsWith('openid-configuration'))
        return send({
          issuer: login + '/' + org + '/v2.0',
          authorization_endpoint: endpoint + 'authorize',
          token_endpoint: endpoint + 'token',
          jwks_uri: login + '/test/keys',
          end_session_endpoint: endpoint + 'logout',
        })
      if (path.endsWith('/authorize')) {
        const q = u.searchParams
        if (q.get('client_id') !== cli || q.get('redirect_uri') !== new URL('ms-auth.html', url).href)
          return r.abort()
        const code = 'pmo-test-' + ++index
        redirects.set(code, { nonce: q.get('nonce'), scope: q.get('scope') })
        const reply = new URLSearchParams({ code, state: q.get('state') })
        return r.fulfill({
          contentType: 'text/html',
          body:
            '<!doctype html><meta charset="utf-8"><title>Lokale Testantwort</title><script>location.replace(' +
            JSON.stringify(q.get('redirect_uri') + '#' + reply) +
            ')</script>',
        })
      }
      if (path.endsWith('/token')) {
        const q = new URLSearchParams(req.postData())
        const detail = redirects.get(q.get('code'))
        if (!detail) return r.abort()
        const claims = {
          tid: org,
          iss: login + '/' + org + '/v2.0',
          oid: 'ab70ce70-de25-488e-bab2-659184e32c11',
          aud: cli,
          sub: 'qa-1',
          nonce: detail.nonce,
          iat: moment(),
          exp: moment() + 3600,
          preferred_username: 'test@beispiel.invalid',
          ver: '2.0',
        }
        const id_token = encode({ typ: 'JWT', alg: 'none' }) + '.' + encode(claims) + '.'
        return send({
          access_token: 'pmo-simulierter-zugriff',
          token_type: 'Bearer',
          scope: detail.scope,
          expires_in: 3600,
          id_token,
          client_info: encode({ uid: claims.oid, utid: org }),
        })
      }
    }
    if (u.origin === graph) {
      if (req.method() !== 'GET' || req.headers().authorization !== 'Bearer pmo-simulierter-zugriff')
        return r.abort()
      calls.push(path)
      if (path.endsWith('/messages'))
        return send({
          value: [
            {
              subject: mail,
              receivedDateTime: day + 'T10:00:00Z',
              internetMessageId: '<mail-831@beispiel.invalid>',
            },
          ],
        })
      if (path.endsWith('/calendarView'))
        return send({
          value: [
            {
              iCalUId: 'QA-KAL-11',
              subject: 'Offene Rückfragen',
              start: { dateTime: day + 'T10:00:00.0000000' },
              end: { dateTime: day + 'T11:30:00.0000000' },
            },
            {
              iCalUId: 'QA-KAL-12',
              subject: 'Ganztägig',
              start: { dateTime: day + 'T00:00:00Z' },
              end: { dateTime: addDays(day, 1) + 'T00:00:00Z' },
              isAllDay: true,
            },
            { iCalUId: 'QA-KAL-13', subject: 'Frei', showAs: 'free' },
            { iCalUId: 'QA-KAL-14', subject: 'Abgesagt', isCancelled: true },
          ],
        })
      if (path.endsWith('/drive/root/children'))
        return send({ value: [{ name: 'Berichte', folder: {}, id: 'ordner1' }] })
      if (path.endsWith('/drive/items/ordner1/children'))
        return send({
          value: [{ name: 'Bericht A.pdf', id: 'file1', webUrl: 'https://demo.invalid/berichte/a.pdf' }],
        })
    }
    if (u.origin === teams) {
      calls.push('Teams:' + u.searchParams.get('users') + ' ' + u.searchParams.get('message'))
      return r.fulfill({ contentType: 'text/html', body: '<p>Abgefangener Entwurf</p>' })
    }
    calls.push('unerwartet ' + u.origin + u.pathname)
    return r.abort()
  })
  return redirects
}
export async function graphTest(kind, url) {
  assert.ok(new URL(url).hostname === '127.0.0.1')
  await suite(
    kind,
    'graph',
    async ({ context, note }) => {
      const ctx = await context()
      const calls = []
      const redirects = await mock(ctx, url, calls)
      const p = await ctx.newPage()
      await start(p, url)
      await go(p, 'more')
      await click(p, 'ms', 'mail')
      await type(p, 'client', 'ungültig')
      await select(p, 'msForm', false)
      await watch(p).waitFor()
      await type(p, 'client', cli)
      await type(p, 'tenant', org)
      await select(p, 'msForm', false)
      await expectText(watch(p), 'bestätige')
      assert.equal(calls.length, 0)
      assert.equal(redirects.size, 0)
      await close(p)
      note('Keine Anmeldung bei ungültiger ID oder ohne Zustimmung')
      const connect = async (k) => {
        await go(p, 'more')
        await click(p, 'ms', k)
        await type(p, 'client', cli)
        await type(p, 'tenant', org)
        await input(p, 'ok').check()
        await select(p, 'msForm', false)
        await p.locator('#msForm').waitFor({ state: 'hidden', timeout: 14500 })
      }
      await connect('mail')
      await expectText(dialog(p), mail)
      await click(dialog(p), 'useMail', '0')
      assert.equal(await input(p, 'title').inputValue(), mail)
      assert.equal(await input(p, 'body').inputValue(), '')
      await select(p)
      await connect('calendar')
      await expectText(dialog(p), '2 neu')
      await select(p, 'agenda')
      await connect('files')
      await click(dialog(p), 'msFolder', '0')
      await expectText(dialog(p), 'Bericht A.pdf')
      await click(dialog(p), 'msFolder', '')
      await expectText(dialog(p), 'Berichte')
      await click(dialog(p), 'msFolder', '0')
      await click(dialog(p), 'useLink', '0')
      await select(p)
      const saved = await backup(p)
      assert.equal(saved.tasks.filter((t) => t.title === mail).length, 1)
      assert.equal(saved.absences.find((a) => a.external.startsWith('ics/QA-KAL-11')).minutes, 90)
      assert.equal(saved.absences.find((a) => a.external === 'ics/QA-KAL-12').minutes, 0)
      assert.equal(
        saved.files.find((f) => f.title === 'Bericht A.pdf').url,
        'https://demo.invalid/berichte/a.pdf'
      )
      assert.ok(!JSON.stringify(saved).includes('pmo-simulierter-zugriff'))
      const scopes = [...redirects.values()].map((x) => x.scope)
      for (const [n, scope] of ['Mail.ReadBasic', 'Calendars.ReadBasic', 'Files.Read'].entries())
        assert.ok(scopes[n].includes(scope))
      note(
        'Echte MSAL-Bibliothek und Anmeldebrücke mit lokalen Testantworten. Keine echte Microsoft-Anmeldung.',
        { calls: [...calls], scopes }
      )
      await go(p, 'tasks')
      await click(getMain(p), 'task', 't1')
      await click(dialog(p), 'shareTask')
      await type(p, 'recipient', 'kontakt@beispiel.invalid')
      await type(p, 'message', 'Sitzung ? & Übersicht')
      const windowOpen = p.waitForEvent('popup')
      await p.locator('#share button[value=teams]').click()
      const win = await windowOpen
      await win.waitForLoadState()
      assert.equal(calls.at(-1), 'Teams:kontakt@beispiel.invalid Sitzung ? & Übersicht')
      await win.close()
      await close(p)
      assert.ok(!calls.find((x) => x.startsWith('unerwartet')))
      note('Teams-Link übernimmt Ziel und Text. Zielaufruf lokal abgefangen, keine Nachricht verschickt.')
    },
    { intercepted: [login, graph, teams] }
  )
}

export async function office(kind) {
  const root = 'https://pmo.example/office/',
    host = new URL(root).origin,
    cdn = 'https://officeapis.public.onecdn.static.microsoft'
  const folder = await mkdtemp(join(tmpdir(), 'office-example-'))
  try {
    await provision(root, folder)
    const xml = await readFile(join(folder, 'manifest.xml'), 'utf8')
    const index = await readFile(join(folder, 'index.html'), 'utf8')
    const response = String.raw`
 const item={itemId:'id-planning',internetMessageId:'<abc@beispiel.invalid>',subject:'Ausgabe 27',start:new Date(2027,5,21,10,0),end:new Date(2027,5,21,11,45),
 body:{getAsync(type,done){done({status:'success',value:'Nur auf Anforderung'})}}}
 globalThis.Office={context:{mailbox:{item}},onReady:async()=>({host:'Outlook'}),HostType:{Outlook:'Outlook'},CoercionType:{Text:'text'},AsyncResultStatus:{Succeeded:'success'}}
 `
    await suite(
      kind,
      'outlook',
      async ({ context, note, save, screenshot }) => {
        const ctx = await context({ viewport: { width: 360, height: 720 } })
        const requested = []
        await ctx.route('**/*', (r) => {
          const dest = r.request().url()
          requested.push(dest)
          if (dest === root + 'index.html')
            return r.fulfill({ contentType: 'text/html;charset=utf-8', body: index })
          if (dest === cdn + '/1/office.js')
            return r.fulfill({ contentType: 'text/javascript;charset=utf-8', body: response })
          return r.abort()
        })
        const p = await ctx.newPage()
        await start(p, root + 'index.html')
        assert.deepEqual(requested, [root + 'index.html', cdn + '/1/office.js'])
        assert.deepEqual(
          await p.evaluate((xml) => {
            const parsed = new DOMParser().parseFromString(xml, 'application/xml')
            return {
              errors: parsed.querySelectorAll('parsererror').length,
              buttons: parsed.getElementsByTagNameNS('*', 'Control').length,
            }
          }, xml),
          { errors: 0, buttons: 3 }
        )
        save('manifest.xml', xml)
        await p.locator('#notice [data-act="outlookTask"]').waitFor()
        await screenshot(p, 'lesebereich')
        await click(p, 'outlookTask')
        assert.equal(await input(p, 'title').inputValue(), 'Ausgabe 27')
        assert.equal(await input(p, 'body').inputValue(), '')
        await close(p)
        await click(p, 'outlookBody')
        assert.equal(await input(p, 'body').inputValue(), 'Nur auf Anforderung')
        await select(p)
        await click(p, 'outlookDate')
        await expectText(dialog(p), '1 neu')
        await select(p, 'agenda')
        await click(p, 'outlookDate')
        await expectText(dialog(p), '1 bereits vorhanden')
        await close(p)
        await closed(p)
        const s = await backup(p)
        assert.equal(s.tasks.find((r) => r.title === 'Ausgabe 27').body, 'Nur auf Anforderung')
        assert.equal(s.absences.find((r) => r.title === 'Ausgabe 27').minutes, 105)
        note(
          'XML geparst, drei Oberflächen. Office.js lokal ersetzt. Betreff, Abruf auf Wunsch, Kalenderdauer, Dublettensperre und Sicherung nachgewiesen.'
        )
      },
      { intercepted: [host, cdn] }
    )
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}
