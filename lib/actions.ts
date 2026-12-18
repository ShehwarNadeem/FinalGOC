import { db } from './db'
import { stickers } from './social'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { randomUUID } from 'crypto'

const input = z.object({
  op: z.string(),
  icon: z
    .string()
    .max(35000)
    .regex(/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/)
    .optional(),
  after: z.number().int().positive().optional(),
  peer: z.string().uuid().optional(),
  community: z.string().uuid().optional(),
  call: z.string().uuid().optional(),
  video: z.boolean().optional(),
  text: z.string().trim().max(2000).optional(),
  sticker: z.boolean().optional(),
  sdp: z.string().startsWith('v=0').max(64000).optional(),
  before: z.number().int().positive().optional(),
})
const person = { id: true, name: true, imageUrl: true } as const
const latest = {
  orderBy: { id: 'desc' },
  take: 1,
  select: { id: true, authorId: true },
} as const
const ok = (v: unknown = {}) => NextResponse.json(v)
const fail = (error = 'That action is unavailable.') =>
  NextResponse.json({ error }, { status: 400 })
export async function runAction(me: string, data: unknown) {
  const parsed = input.safeParse(data)
  if (!parsed.success) return fail('Check your details and try again.')
  const { op, peer, community, call, text, video, sdp, sticker, before } =
    parsed.data
  const now = new Date()
  if (op === 'request' && text) {
    const other = await db.profile.findFirst({
      where: z.string().uuid().safeParse(text).success
        ? { id: text }
        : { email: { equals: text, mode: 'insensitive' }, NOT: { email: '' } },
      select: { id: true },
    })
    if (!other || other.id === me)
      return fail('No other member found. Ask for their FuZion ID.')
    const id = [me, other.id].sort().join(':')
    const row = await db.friendship.upsert({
      where: { id },
      update: {},
      create: { id, senderId: me, receiverId: other.id },
    })
    if (row.accepted) return fail('You are already friends.')
    if (row.receiverId === me)
      return fail('You already have a request from this person.')
    return ok()
  }
  if (op === 'create' && text && text.length <= 48) {
    return ok(
      await db.server.create({
        data: {
          profileId: me,
          name: text,
          imageUrl: parsed.data.icon || '',
          inviteCode: randomUUID(),
          members: { create: { profileId: me, role: 'ADMIN' } },
          channels: { create: { profileId: me, name: 'general' } },
        },
        select: { id: true },
      }),
    )
  }
  if (op === 'join' && text) {
    const room = await db.server.findFirst({
      where: { inviteCode: text },
      select: { id: true },
    })
    if (!room) return fail('Invalid community invite code.')
    const key = { profileId: me, serverId: room.id }
    await db.member.upsert({
      where: { profileId_serverId: key },
      create: key,
      update: {},
    })
    return ok(room)
  }
  if (op === 'ice') {
    const servers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]
    const { TURN_URL, TURN_USERNAME, TURN_CREDENTIAL } = process.env
    if (TURN_URL && TURN_USERNAME && TURN_CREDENTIAL)
      servers.push({
        urls: TURN_URL,
        username: TURN_USERNAME,
        credential: TURN_CREDENTIAL,
      })
    return ok(servers)
  }
  if (call) {
    const where = {
      id: call,
      OR: [{ caller: me }, { callee: me }],
      expires: { gt: now },
    }
    if (op === 'end') {
      await db.call.deleteMany({ where: { id: call, OR: where.OR } })
      return ok()
    }
    if (op === 'answer' && sdp) {
      const saved = await db.call.updateMany({
        where: { ...where, callee: me, answer: null },
        data: { answer: sdp, offer: '', expires: new Date(Date.now() + 60000) },
      })
      return saved.count ? ok() : fail('Call expired.')
    }
    if (op === 'status') {
      const row = await db.call.findFirst({ where })
      if (!row) return ok(null)
      return ok({ sdp: row.caller === me ? row.answer : row.offer })
    }
  }
  const id = [me, peer].sort().join(':')
  if (op === 'accept' || op === 'dismiss') {
    const where = {
      id,
      accepted: false,
      ...(op === 'accept' ? { receiverId: me } : {}),
    }
    if (op === 'accept')
      await db.friendship.updateMany({ where, data: { accepted: true } })
    else await db.friendship.deleteMany({ where })
    return ok()
  }
  if (op === 'dial' && peer && sdp) {
    if (!(await db.friendship.findFirst({ where: { id, accepted: true } })))
      return fail()
    await db.call.deleteMany({
      where: { OR: [{ expires: { lt: now } }, { caller: me }] },
    })
    return ok(
      await db.call.create({
        data: {
          caller: me,
          callee: peer,
          friendshipId: id,
          video: !!video,
          offer: sdp,
          expires: new Date(Date.now() + 45000),
        },
        select: { id: true },
      }),
    )
  }
  const target = community
    ? { communityId: community }
    : peer
      ? { friendshipId: id }
      : null
  if (target) {
    const allowed = community
      ? await db.member.findFirst({
          where: { profileId: me, serverId: community },
        })
      : await db.friendship.findFirst({ where: { id, accepted: true } })
    if (!allowed) return fail('Conversation unavailable.')
  }
  if (op === 'send' && target && text) {
    if (sticker && !stickers.some((s) => s === text)) return fail()
    await db.message.create({
      data: { ...target, authorId: me, text, sticker },
    })
    return ok()
  }
  if (op !== 'sync' && op !== 'history') return fail()
  const read = () =>
    target
      ? db.message
          .findMany({
            where: {
              ...target,
              ...(before
                ? { id: { lt: before } }
                : parsed.data.after
                  ? { id: { gt: parsed.data.after } }
                  : {}),
            },
            orderBy: { id: parsed.data.after && !before ? 'asc' : 'desc' },
            take: 50,
            select: {
              id: true,
              text: true,
              sticker: true,
              createdAt: true,
              author: { select: person },
            },
          })
          .then((rows) =>
            parsed.data.after && !before ? rows : rows.reverse(),
          )
      : Promise.resolve([])
  if (op === 'history') return ok(await read())
  const [edges, rooms, ring, messages] = await Promise.all([
    db.friendship.findMany({
      where: { OR: [{ senderId: me }, { receiverId: me }] },
      include: {
        sender: { select: person },
        receiver: { select: person },
        messages: latest,
      },
    }),
    db.server.findMany({
      where: { members: { some: { profileId: me } } },
      select: { ...person, inviteCode: true, messages: latest },
    }),
    db.call.findFirst({
      where: { callee: me, answer: null, expires: { gt: now } },
      select: { id: true, caller: true, video: true },
      orderBy: { expires: 'desc' },
    }),
    read(),
  ])
  return ok({
    messages,
    ring,
    friends: edges
      .filter((e) => e.accepted)
      .map((e) => ({
        ...(e.senderId === me ? e.receiver : e.sender),
        latest: e.messages[0]?.id,
        latestMine: e.messages[0]?.authorId === me,
      })),
    incoming: edges
      .filter((e) => !e.accepted && e.receiverId === me)
      .map((e) => e.sender),
    outgoing: edges
      .filter((e) => !e.accepted && e.senderId === me)
      .map((e) => e.receiver),
    communities: rooms.map(({ messages, ...room }) => ({
      ...room,
      community: true,
      latest: messages[0]?.id,
      latestMine: messages[0]?.authorId === me,
    })),
  })
}
