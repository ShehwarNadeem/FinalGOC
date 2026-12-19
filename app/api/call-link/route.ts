import { upgradeWebSocket } from '@vercel/functions'
import { claimSeat, joinLink } from '@/lib/call-link'

export const dynamic = 'force-dynamic'
export const preferredRegion = 'sin1'
export const maxDuration = 60

export async function GET(req: Request) {
  const origin = req.headers.get('origin')
  const host = req.headers.get('host')
  if (!host || origin !== 'https://' + host)
    return new Response(null, { status: 403 })
  const seat = await claimSeat(req.headers.get('sec-websocket-protocol') || '')
  if (!seat) return new Response(null, { status: 401 })
  return upgradeWebSocket((ws) => joinLink(ws, seat), { maxPayload: 5600 })
}
