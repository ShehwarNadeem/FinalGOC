import test from 'node:test'
import assert from 'node:assert/strict'
import { ChatWindows, newestBatches } from '../lib/chat-window.ts'

const message = (id) => ({ id, text: 'fz1:example', sticker: true })

test('chat opens with the newest ten messages, without gaps on partial pages', () => {
  const page = Array.from({ length: 23 }, (_, i) => message(i + 1))
  const batches = newestBatches(page)
  assert.deepEqual(batches[0], page.slice(-10))
  assert.deepEqual(batches.reverse().flat(), page)
  assert.deepEqual(newestBatches([]), [])
})

test('an instant live message does not hide a gap in the next database read', () => {
  const chats = new ChatWindows()
  chats.remember('me:peer', [message(4)], true)
  chats.remember('me:peer', [message(6)])
  assert.equal(chats.read('me:peer').cursor, 4)
  chats.remember('me:peer', [message(5), message(6)], true)
  assert.deepEqual(
    chats.read('me:peer').rows.map((m) => m.id),
    [4, 5, 6],
  )
  assert.equal(chats.read('me:peer').cursor, 6)
})

test('a late response cannot revive a deleted message or cross accounts', () => {
  const chats = new ChatWindows()
  chats.remember('me:peer', [message(4)], true)
  chats.remove('me:peer', 4)
  chats.remember('me:peer', [message(4)])
  assert.equal(chats.read('me:peer').rows[0].text, '')
  assert.equal(chats.read('me:peer').rows[0].sticker, false)
  assert.equal(chats.read('other:peer'), undefined)
})

test('only the 50 newest rows in 16 conversations stay in memory', () => {
  const chats = new ChatWindows()
  for (let i = 0; i < 17; i++)
    chats.remember(
      'me:' + i,
      Array.from({ length: 100 }, (_, id) => message(id)),
      true,
    )
  assert.equal(chats.read('me:0'), undefined)
  assert.equal(chats.read('me:1').rows[0].id, 50)
  assert.equal(chats.read('me:16').rows.length, 50)
})
