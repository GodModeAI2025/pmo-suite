import test from 'node:test'
import assert from 'node:assert/strict'
import { create, enter, seal, open, passwordProblem } from '../src/schutz.js'

test('Kennwortschutz öffnet nur mit Kennwort oder Ersatzschlüssel und bindet Einträge an ihren Platz', async () => {
  const { key, header, spare } = await create('Grüße an Zoë 2026')
  assert.deepEqual(await enter(header, 'Grüße an Zoë 2026'.normalize('NFD')), key)
  assert.deepEqual(await enter(header, ' ' + spare.toUpperCase() + '\n'), key)
  assert.equal(await enter(header, 'Grüße an Zoe 2026'), null)
  assert.equal(
    await enter(
      header,
      spare.replace(/^./, (x) => (x === '0' ? '1' : '0'))
    ),
    null
  )
  await assert.rejects(enter({ ...header, v: 2 }, 'x'), /neueren Version/)
  const value = { name: 'Straße 😀', list: [1, null, { a: 'b' }] },
    box = seal(key, 'areas:w1', value)
  assert.deepEqual(open(key, 'areas:w1', box), value)
  assert.notDeepEqual(seal(key, 'areas:w1', value), box)
  assert.ok(!Buffer.from(box).includes('Straße'))
  assert.throws(() => open(key, 'areas:w2', box))
  box[20] ^= 1
  assert.throws(() => open(key, 'areas:w1', box))
  assert.match(passwordProblem('kurz', 'kurz'), /12 Zeichen/)
  assert.match(passwordProblem('121212121212', '121212121212'), /verschiedene/)
  assert.match(passwordProblem('lang genug, ja', 'lang genug, nein'), /überein/)
  assert.equal(passwordProblem('lang genug, ja', 'lang genug, ja'), '')
})
