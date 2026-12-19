import test from 'node:test'
import assert from 'node:assert/strict'
import { candidateExchange, directDescription } from '../lib/rtc.ts'
import { mediaPackets, newVoiceKeys } from '../lib/media-packets.ts'

test('direct setup keeps a working offer and releases a blocked or stalled peer', async () => {
  let closed = 0
  const discard = () => closed++
  assert.equal(await directDescription(async () => 'offer', discard), 'offer')
  assert.equal(closed, 0)
  const blocked = async () => {
    throw Error('WebRTC unavailable')
  }
  assert.equal(await directDescription(blocked, discard), '')
  assert.equal(
    await directDescription(() => new Promise(() => {}), discard, 10),
    '',
  )
  assert.equal(closed, 2)
})

test('private fallback transports audio and split video in both directions', () => {
  const keys = newVoiceKeys(),
    a = mediaPackets(keys, false),
    b = mediaPackets(keys, true)
  const data = new Uint8Array(12000).fill(47)
  const frames = a.pack(2, data)
  assert.equal(frames.length, 3)
  assert.equal(b.open(frames[0]), undefined)
  assert.equal(b.open(frames[1]), undefined)
  assert.deepEqual(b.open(frames[2]), { kind: 2, data })
  assert.equal(b.open(frames[2]), undefined)
  const voice = new Uint8Array(640).fill(37)
  const [audio] = b.pack(1, voice)
  assert.equal(b.open(audio), undefined)
  assert.equal(mediaPackets(newVoiceKeys(), false).open(audio), undefined)
  assert.deepEqual(a.open(audio), { kind: 1, data: voice })
})
test('lost video chunks do not block the next audio packet', () => {
  const keys = newVoiceKeys(),
    a = mediaPackets(keys, false),
    b = mediaPackets(keys, true)
  const frames = a.pack(2, new Uint8Array(12400))
  b.open(frames[0])
  assert.equal(b.open(frames[2]), undefined)
  const [audio] = a.pack(1, Uint8Array.of(1, 2, 3))
  assert.equal(b.open(audio).kind, 1)
})

test('late ICE candidates survive a slow write and cumulative batches are deduplicated', async () => {
  const pc = new EventTarget(),
    sent = [],
    added = []
  pc.remoteDescription = { type: 'answer' }
  pc.addIceCandidate = async (row) => {
    added.push(row)
  }
  const candidate = (i) => ({
    candidate: 'candidate:' + i,
    sdpMid: '0',
    sdpMLineIndex: 0,
  })
  function discover(i) {
    const event = new Event('icecandidate')
    event.candidate = { ...candidate(i), toJSON: () => candidate(i) }
    pc.dispatchEvent(event)
  }
  let unblock
  const blocked = new Promise((r) => {
    unblock = r
  })
  const exchange = candidateExchange(pc, async (rows) => {
    sent.push(rows)
    await blocked
  })
  discover(1)
  exchange.start('a=candidate:1\r\n')
  discover(2)
  await new Promise((r) => setTimeout(r, 150))
  discover(3)
  unblock()
  await new Promise((r) => setTimeout(r, 150))
  assert.deepEqual(sent, [[candidate(2)], [candidate(2), candidate(3)]])
  await exchange.apply(sent[0])
  await exchange.apply(sent[1])
  assert.deepEqual(added, [candidate(2), candidate(3)])
  exchange.stop()
  await exchange.apply([candidate(4)])
  assert.equal(added.length, 2)
})
