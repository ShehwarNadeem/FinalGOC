import assert from 'node:assert/strict'
import test from 'node:test'
import nacl from 'tweetnacl'
import { seal, unseal, encode } from '../lib/envelope.ts'

test('messages open on sender and recipient devices only', () => {
  const [a, b, c, unrelated] = Array.from({ length: 4 }, () =>
    nacl.box.keyPair(),
  )
  const payload = {
    text: 'Private hello 👋',
    author: 'A',
    context: 'message:1',
    scope: 'room:test',
  }
  const message = seal(
    a,
    [a, b, c].map((pair) => encode(pair.publicKey)),
    payload,
  )
  assert(!message.includes('Private hello'))
  for (const recipient of [a, b, c])
    assert.deepEqual(unseal(recipient, message), payload)
  assert.throws(() => unseal(unrelated, message))
  assert.throws(() => unseal(b, JSON.stringify(payload)))
})

test('a changed payload cannot be opened', () => {
  const a = nacl.box.keyPair(),
    b = nacl.box.keyPair()
  const keys = [a, b].map((pair) => encode(pair.publicKey))
  const value = seal(a, keys, { text: 'one' })
  const box = JSON.parse(value.slice(4))
  box.c = (box.c[0] === 'B' ? 'A' : 'B') + box.c.slice(1)
  assert.throws(() => unseal(b, 'fz1:' + JSON.stringify(box)))
})
