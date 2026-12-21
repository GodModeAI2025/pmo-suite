import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeService } from './team-fixture.mjs'
import { put } from '../src/schema.js'
import { TeamConnection } from '../src/store.js'

test('Teamdienst mit Rollen, Entzug, Versionskonflikt, OData und Neustart', async () => {
  const service = await makeService()
  const { url, owner, invite, cli } = service
  const as = (t) => ({ headers: { Authorization: 'Bearer ' + t } })
  const admin = new TeamConnection(url, owner.token)
  const r = invite('Lesen')
  const reader = new TeamConnection(url, r.token)
  const colleague = new TeamConnection(url, invite('Team').token)
  const analyst = invite('Bericht')
  try {
    assert.equal((await fetch(url + '/api/state')).status, 401)
    assert.equal(
      (
        await fetch(url + '/api/state', {
          headers: { ...as(owner.token).headers, Origin: 'https://test.example' },
        })
      ).status,
      403
    )
    const start = await admin.read(),
      other = await reader.read()
    assert.equal(start.rev, 0)
    assert.deepEqual(start, other)
    const edit = put('tasks', { ...start.tasks[0], title: 'Teamtermin' })
    await assert.rejects(reader.save(start.id, [edit]), /Rolle/)
    assert.equal((await admin.read()).rev, 0)
    assert.equal(await admin.read(0), null)
    const projected = put('projects', { ...start.projects[0], title: 'Neu' })
    await assert.rejects(colleague.save(start.id, [projected]), /Rolle/)
    const a = await colleague.save(start.id, [edit])
    assert.equal(a.rev, 1)
    assert.equal(a.history[0].who, 'Testrolle')
    await assert.rejects(admin.save(start.id, [edit]), /inzwischen/)
    await assert.rejects(admin.save(start.id, [projected], { revision: 0 }), /inzwischen/)
    const b = await admin.save(start.id, [projected])
    assert.equal(b.rev, 2)
    assert.equal(b.projects[0].title, 'Neu')
    assert.equal(b.tasks[0].title, 'Teamtermin')
    assert.equal((await reader.read()).rev, 2)
    assert.equal((await fetch(url + '/odata/Projects', as(r.token))).status, 403)
    assert.equal((await fetch(url + '/api/state', as(analyst.token))).status, 403)
    const basic = {
      headers: { Authorization: 'Basic ' + Buffer.from('Report:' + analyst.token).toString('base64') },
    }
    const md = await fetch(url + '/odata/$metadata', basic)
    assert.equal(md.status, 200)
    assert((await md.text()).includes('EntitySet Name="Projects"'))
    const names = (await (await fetch(url + '/odata/', basic)).json()).value
    assert.equal(names.length, 5)
    for (const name of names) {
      const rows = await (await fetch(url + '/odata/' + name.name + '?$top=1&$count=true', basic)).json()
      assert(rows['@odata.count'] > 0)
      assert.equal(rows.value.length, 1)
    }
    const projects = await (await fetch(url + '/odata/Projects?$top=1&$select=Title,Id', basic)).json()
    assert.deepEqual(projects.value, [{ Title: 'Neu', Id: 'p1' }])
    assert.equal((await fetch(url + '/odata/Projects?$select=Missing', basic)).status, 400)
    assert.equal((await fetch(url + '/odata/Projects?$filter=abc', basic)).status, 400)
    assert.equal((await fetch(url + '/odata/Projects', { ...basic, method: 'POST' })).status, 403)
    cli('revoke', '--id', r.id)
    await assert.rejects(reader.read())
    const backup = join(service.folder, 'stand.json')
    cli('backup', '--rev', '1', '--file', backup)
    assert.deepEqual(JSON.parse(readFileSync(backup, 'utf8')), a)
    await service.stop()
    const reopen = new TeamConnection(await service.start(), owner.token)
    assert.deepEqual(await reopen.read(), b)
    const proposals = ['A', 'B'].map((title) => put('tasks', { ...b.tasks[0], title }))
    const writes = await Promise.allSettled(proposals.map((op) => reopen.save(b.id, [op])))
    assert.equal(writes.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal((await reopen.read()).rev, 3)
    reopen.close()
    await assert.rejects(reopen.read())
  } finally {
    await service.close()
  }
})
