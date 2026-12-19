import { Client } from 'pg'
import { channel } from '@/lib/events'
import { auth } from '@clerk/nextjs'

export const dynamic = 'force-dynamic'
export const preferredRegion = 'sin1'
export const maxDuration = 60

// A single stream follows this account's authorized threads. Never accept
// LISTEN channel names or recipient IDs from the browser.
async function subscriptions(
  client: Client,
  userId: string,
  params: URLSearchParams,
) {
  const { rows } = await client.query<{
    id: string
    topic: string
    room: boolean
  }>(
    `
    WITH me AS (SELECT id FROM "Profile" WHERE "userId"=$1)
    SELECT CASE WHEN f."senderId"=me.id THEN f."receiverId" ELSE f."senderId" END AS id,
      f.id AS topic,false AS room FROM "Friendship" f,me
      WHERE f.accepted AND (f."senderId"=me.id OR f."receiverId"=me.id)
    UNION ALL
    SELECT "serverId","serverId",true FROM "Member" m JOIN me ON me.id=m."profileId"
  `,
    [userId],
  )
  const topics = new Map<string, string>()
  const legacy = params.has('peer') || params.has('community')
  for (const r of rows) {
    if (legacy && params.get(r.room ? 'community' : 'peer') !== r.id) continue
    topics.set(channel(r.topic), r.id)
  }
  return topics
}

export async function GET(req: Request) {
  const { userId } = auth()
  if (!userId) return new Response(null, { status: 401 })
  const params = new URL(req.url).searchParams
  const connectionString = process.env.FUZION_DATABASE_URL_UNPOOLED
  if (!connectionString) return new Response(null, { status: 503 })
  const direct = new URL(connectionString)
  if (direct.searchParams.get('sslmode') === 'require')
    direct.searchParams.set('sslmode', 'verify-full')
  const client = new Client({
    connectionString: direct.toString(),
    connectionTimeoutMillis: 5000,
  })
  let stop = () => {}
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false
      const encode = new TextEncoder()
      const write = (line: string) => {
        if (!closed) controller.enqueue(encode.encode(line + '\n\n'))
      }
      const keep = setInterval(() => write(': ping'), 14000)
      const limit = setTimeout(() => stop(), 50000)
      stop = () => {
        if (closed) return
        closed = true
        clearTimeout(limit)
        clearInterval(keep)
        req.signal.removeEventListener('abort', stop)
        void client.end().catch(() => {})
        try {
          controller.close()
        } catch {}
      }
      client.on('error', stop)
      client.on('end', stop)
      req.signal.addEventListener('abort', stop)
      if (req.signal.aborted) return stop()
      try {
        await client.connect()
        if (closed) return
        const topics = await subscriptions(client, userId, params)
        if (closed) return
        client.on('notification', (event) => {
          const thread = topics.get(event.channel)
          if (thread && event.payload)
            write(
              'data: ' +
                JSON.stringify({ ...JSON.parse(event.payload), thread }),
            )
        })
        if (topics.size)
          await client.query(
            Array.from(topics.keys(), (key) => 'LISTEN ' + key).join(';'),
          )
        if (closed) return
        write('retry: 400\ndata: {"event":"ready"}')
      } catch (error) {
        if (!closed)
          console.warn(
            'Live chat unavailable',
            (error as { code?: string }).code || 'connection',
          )
        stop()
      }
    },
    cancel() {
      stop()
    },
  })
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'private, no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  })
}
