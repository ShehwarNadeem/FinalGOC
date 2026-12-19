import { createHash } from 'crypto'
import { db } from './db'
import { z } from 'zod'
export const deviceKey = z.string().regex(/^[A-Za-z0-9+/]{43}=$/)
const packet = z.object({
  s: deviceKey,
  n: z.string().length(32),
  c: z.string().min(24),
  k: z.record(deviceKey, z.string().length(152)),
})
export function parsePacket(value: string) {
  if (!value.startsWith('fz1:')) return null
  try {
    return packet.parse(JSON.parse(value.slice(4)))
  } catch {
    return null
  }
}
export async function validPacket(
  me: string,
  value: string,
  peer?: string,
  community?: string,
) {
  const envelope = parsePacket(value)
  if (!envelope || (!peer && !community)) return false
  const devices = await db.device.findMany({
    where: community
      ? { profile: { members: { some: { serverId: community } } } }
      : { profileId: { in: [me, peer!] } },
  })
  return (
    devices.some((d) => d.key === envelope.s && d.profileId === me) &&
    (!peer || devices.some((d) => d.profileId === peer)) &&
    devices.every((d) => !!envelope.k[d.key]) &&
    devices.length === Object.keys(envelope.k).length
  )
}
export function channel(id: string) {
  return 'fz_' + createHash('sha256').update(id).digest('hex').slice(0, 42)
}
export async function publish(id: string, payload: object) {
  const data = JSON.stringify(payload)
  await db.$queryRaw`SELECT 1 FROM pg_notify(${channel(id)},${Buffer.byteLength(data) < 7600 ? data : '{"event":"refresh"}'})`
}
