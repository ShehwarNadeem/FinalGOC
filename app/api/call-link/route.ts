import { upgradeWebSocket } from '@vercel/functions'
import { claimSeat, joinLink } from '@/lib/call-link'

export const dynamic = 'force-dynamic'
export const preferredRegion = 'sin1'
export const maxDuration = 300

export async function GET(req: Request) {
  const origin = req.headers.get('origin')
  const host = req.headers.get('host')
  if (!host || origin !== 'https://' + host)
    return new Response(null, { status: 403 })
  try {
    return await upgradeWebSocket(
      (ws) => {
        const limit = setTimeout(() => ws.close(1008), 6000)
        ws.once('close', () => clearTimeout(limit))
        ws.on('error', () => clearTimeout(limit))
        ws.once('message', async (data, binary) => {
          if (binary || !Buffer.isBuffer(data) || data.length !== 101)
            return ws.close(1008)
          try {
            const seat = await claimSeat(data.toString())
            if (!seat || ws.readyState !== 1) return ws.close(1008)
            clearTimeout(limit)
            await joinLink(ws, seat)
          } catch {
            console.warn('Call link setup failed')
            ws.close(1011)
          }
        })
      },
      { maxPayload: 5600 },
    )
  } catch (error) {
    console.warn(
      'Call link upgrade failed',
      error instanceof Error ? error.message.slice(0, 90) : 'unavailable',
    )
    return new Response(null, { status: 503 })
  }
}
