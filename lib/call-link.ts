import type { WebSocket } from 'ws'
import { Client } from 'pg'
import { createHash, randomUUID } from 'crypto'
import { db } from './db'

const nearby = new Map<string, WebSocket>()
type Seat = { id: string; key: 'callerLink' | 'calleeLink'; lease: string }

// The caller and callee each receive their own one-use ticket from the
// authenticated social route. Only the digest touches storage.
export async function claimSeat(token: string): Promise<Seat | null> {
  const match = /^([a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(token)
  if (!match) return null
  const [, id, ticket] = match
  const digest = createHash('sha256').update(ticket).digest('hex')
  const lease = randomUUID()
  const result = await db.$queryRaw<{ outgoing: boolean }[]>`
    UPDATE "Call" SET
      "callerLink"=CASE WHEN "callerLink"=${digest} THEN ${lease} ELSE "callerLink" END,
      "calleeLink"=CASE WHEN "calleeLink"=${digest} THEN ${lease} ELSE "calleeLink" END,
      expires=(now() AT TIME ZONE 'UTC')+interval '90 seconds'
    WHERE id=${id} AND answer IS NOT NULL AND expires>now() AT TIME ZONE 'UTC'
      AND ("callerLink"=${digest} OR "calleeLink"=${digest})
    RETURNING "callerLink"=${lease} AS outgoing`
  return result.length
    ? { id, key: result[0].outgoing ? 'callerLink' : 'calleeLink', lease }
    : null
}
export async function joinLink(ws: WebSocket, seat: Seat) {
  const { id, key, lease } = seat
  const topic = 'voice_' + id.replaceAll('-', '')
  const outgoing = key === 'callerLink'
  const here = topic + (outgoing ? 'a' : 'b'),
    other = topic + (outgoing ? 'b' : 'a')
  const direct = new URL(process.env.FUZION_DATABASE_URL_UNPOOLED!)
  if (direct.searchParams.get('sslmode') === 'require')
    direct.searchParams.set('sslmode', 'verify-full')
  const pg = new Client({
    connectionString: direct.href,
    connectionTimeoutMillis: 5000,
  })
  const waiting: string[] = []
  let closed = false,
    publishing = false,
    packets = 0,
    bytes = 0
  const reset = setInterval(() => {
    packets = bytes = 0
  }, 1000)
  const renew = setInterval(async () => {
    try {
      const existing = await db.call.updateMany({
        where: { id, [key]: lease, expires: { gt: new Date() } },
        data: { expires: new Date(Date.now() + 90000) },
      })
      if (!existing.count) ws.close(1000)
      else ws.ping()
    } catch {
      ws.close(1011)
    }
  }, 25000)
  // Reconnect cleanly ahead of the platform's five-minute request limit.
  const lifetime = setTimeout(() => ws.close(1012), 285000)
  function close() {
    if (closed) return
    closed = true
    if (nearby.get(here) === ws) nearby.delete(here)
    clearInterval(renew)
    clearInterval(reset)
    clearTimeout(lifetime)
    void pg.end().catch(() => {})
    if (ws.readyState === 1) ws.close(1011)
  }
  ws.once('close', close)
  ws.once('error', close)
  pg.on('error', close)
  pg.on('end', close)
  async function publish() {
    if (publishing) return
    publishing = true
    try {
      while (!closed && waiting.length) {
        const batch = waiting.splice(0)
        await pg.query(
          'SELECT pg_notify($1, payload) FROM unnest($2::text[]) AS frames(payload)',
          [other, batch],
        )
      }
    } catch {
      close()
    } finally {
      publishing = false
    }
  }
  try {
    await pg.connect()
    if (closed) return
    pg.on('notification', ({ payload }) => {
      if (payload && ws.readyState === 1 && ws.bufferedAmount < 48000)
        ws.send(Buffer.from(payload, 'base64'))
    })
    await pg.query('LISTEN ' + here)
    if (closed) return
    nearby.get(here)?.close(1000)
    nearby.set(here, ws)
    ws.on('message', (data, binary) => {
      if (
        closed ||
        !binary ||
        !Buffer.isBuffer(data) ||
        data.length < 44 ||
        data.length > 5600
      )
        return
      bytes += data.length
      if (++packets > 90 || bytes > 160000) return ws.close(1008)
      // Prefer memory on one instance. Across instances, use transient
      // Postgres notifications. No media is written to a table.
      const peer = nearby.get(other)
      if (peer?.readyState === 1) {
        if (peer.bufferedAmount < 48000) peer.send(data)
      } else if (waiting.length < 12) {
        waiting.push(data.toString('base64'))
        void publish()
      }
    })
    ws.send('ready')
  } catch {
    close()
  }
}
