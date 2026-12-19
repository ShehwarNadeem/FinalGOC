import { Client } from 'pg'
import { channel } from '@/lib/events'
import { currentProfile } from '@/lib/current-profile'
import { db } from '@/lib/db'
import { z } from 'zod'

export const dynamic = 'force-dynamic'
export const preferredRegion = 'sin1'
export const maxDuration = 60
export async function GET(req: Request) {
  const me = await currentProfile()
  if (!me) return new Response(null, { status: 401 })
  const p = new URL(req.url).searchParams
  const community = p.get('community'),
    peer = p.get('peer')
  if (
    !!community === !!peer ||
    !z
      .string()
      .uuid()
      .safeParse(community || peer).success
  )
    return new Response(null, { status: 400 })
  const id = community || [me.id, peer].sort().join(':')
  const allowed = community
    ? await db.member.findFirst({ where: { serverId: id, profileId: me.id } })
    : await db.friendship.findFirst({ where: { id, accepted: true } })
  if (!allowed) return new Response(null, { status: 403 })
  const connectionString = process.env.FUZION_DATABASE_URL_UNPOOLED
  if (!connectionString) return new Response(null, { status: 503 })
  const client = new Client({ connectionString, connectionTimeoutMillis: 5000 })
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
        client.on('notification', (event) => {
          if (event.payload) write('data: ' + event.payload)
        })
        await client.query('LISTEN ' + channel(id))
        write('retry: 400\ndata: {"event":"ready"}')
      } catch {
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
