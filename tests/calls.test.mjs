import test from 'node:test'
import assert from 'node:assert/strict'
import { iceServers } from '../lib/ice-servers.ts'
import { candidateExchange } from '../lib/rtc.ts'

test('Metered configuration supports UDP, TCP and TLS and keeps the API key server-side', async () => {
  const config = {
    METERED_TURN_HOST: 'https://unit-test.metered.live/',
    METERED_TURN_API_KEY: 'test+key',
  }
  const routes = [
    'turn:example.test:80',
    'turn:example.test:443?transport=tcp',
    'turns:example.test:443?transport=tcp',
  ]
  const servers = await iceServers(config, async (url, init) => {
    assert.equal(url.hostname, 'unit-test.metered.live')
    assert.equal(url.pathname, '/api/v1/turn/credentials')
    assert.equal(url.searchParams.get('apiKey'), config.METERED_TURN_API_KEY)
    assert.equal(init.redirect, 'error')
    assert.equal(init.cache, 'no-store')
    return Response.json([
      {
        urls: routes,
        username: 'client',
        credential: 'short-lived',
        apiKey: 'test+key',
      },
    ])
  })
  assert.deepEqual(
    servers.filter((s) => s.username).map((s) => s.urls),
    routes,
  )
  assert(!JSON.stringify(servers).includes(config.METERED_TURN_API_KEY))
})

test('invalid provider origins cannot receive credentials and direct fallback remains available', async () => {
  let requests = 0
  for (const host of [
    'notmetered.live',
    'x.metered.live.invalid',
    'a.metered.live@bad.test',
    'x.metered.live/path',
  ]) {
    const servers = await iceServers(
      { METERED_TURN_HOST: host, METERED_TURN_API_KEY: 'secret' },
      async () => {
        requests++
      },
    )
    assert(
      servers.length >= 2 &&
        servers.every((row) => row.urls.startsWith('stun:')),
    )
  }
  assert.equal(requests, 0)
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
