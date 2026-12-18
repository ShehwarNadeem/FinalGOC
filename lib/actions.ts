import { db } from './db'
import { topics, emojis, stickers, type Reaction } from './social'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { randomUUID } from 'crypto'

const input = z.object({
  op: z.string(),
  topic: z.enum(topics).optional(),
  clientId: z.string().uuid().optional(),
  duration: z.union([z.literal(1), z.literal(4), z.literal(12)]).optional(),
  messageId: z.number().int().positive().optional(),
  emoji: z.enum(emojis).optional(),
  remove: z.boolean().optional(),
  firstId: z.number().int().positive().optional(),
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
  select: { id: true, authorId: true, text: true, sticker: true },
} as const
const ok = (v: unknown = {}) => NextResponse.json(v)
const fail = (error = 'That action is unavailable.') =>
  NextResponse.json({ error }, { status: 400 })
export async function runAction(
  me: string,
  data: unknown,
  resolveUsername: (name: string) => Promise<string | null>,
) {
  const parsed = input.safeParse(data)
  if (!parsed.success) return fail('Check your details and try again.')
  const { op, peer, community, call, text, video, sdp, sticker, before } =
    parsed.data
  const now = new Date()
  const { duration, messageId, emoji, remove, firstId } = parsed.data
  if (
    op === 'activity' &&
    text !== undefined &&
    text.length <= 58 &&
    duration
  ) {
    await db.profile.update({
      where: { id: me },
      data: {
        activity: text || null,
        activityUntil: text
          ? new Date(now.getTime() + duration * 3600000)
          : null,
      },
    })
    return ok()
  }
  if (op === 'request' && text) {
    const legacy = z.string().uuid().safeParse(text).success
    const username = text.replace(/^@/, '').toLowerCase()
    if (!legacy && !/^[a-z0-9_.-]{1,64}$/.test(username))
      return fail('Enter a username like @nova.')
    const userId = legacy ? null : await resolveUsername(username)
    if (!legacy && !userId) return fail('Check the username and try again.')
    const other = await db.profile.findFirst({
      where: userId ? { userId } : { id: text },
      select: { id: true },
    })
    if (!other || other.id === me)
      return fail('No other member found. Check their username.')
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
  if (op === 'discover') {
    return ok(
      await db.server.findMany({
        where: {
          topic: parsed.data.topic ?? { not: null },
          ...(text
            ? {
                name: {
                  contains: text.replace(/[\\%_]/g, '\\$&'),
                  mode: 'insensitive',
                },
              }
            : {}),
        },
        select: {
          id: true,
          name: true,
          topic: true,
          _count: { select: { members: true } },
        },
        orderBy: [{ members: { _count: 'desc' } }, { name: 'asc' }],
        take: 50,
      }),
    )
  }
  if (op === 'create' && text && text.length <= 48) {
    return ok(
      await db.server.create({
        data: {
          profileId: me,
          name: text,
          topic: parsed.data.topic,
          imageUrl: parsed.data.icon || '',
          inviteCode: randomUUID(),
          members: { create: { profileId: me, role: 'ADMIN' } },
          channels: { create: { profileId: me, name: 'general' } },
        },
        select: { id: true },
      }),
    )
  }
  if ((op === 'join' && text) || (op === 'joinPublic' && community)) {
    const room = await db.server.findFirst({
      where:
        op === 'joinPublic'
          ? { id: community, topic: { not: null } }
          : { inviteCode: text },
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
    const { clientId } = parsed.data
    const create = { ...target, authorId: me, text, sticker, clientId }
    const row = clientId
      ? await db.message.upsert({
          where: { authorId_clientId: { authorId: me, clientId } },
          create,
          update: { clientId },
        })
      : await db.message.create({ data: create })
    if (
      row.communityId !== (community ?? null) ||
      row.friendshipId !==
        ('friendshipId' in target ? target.friendshipId : null)
    )
      return fail()
    return ok({
      id: row.id,
      createdAt: row.createdAt,
      clientId: row.clientId,
      text: row.text,
      sticker: row.sticker,
    })
  }
  if (op === 'react' && target && messageId && emoji) {
    if (
      !(await db.message.findFirst({
        where: { ...target, id: messageId },
        select: { id: true },
      }))
    )
      return fail()
    const key = { messageId, profileId: me, emoji }
    if (remove) await db.reaction.deleteMany({ where: key })
    else
      await db.reaction.upsert({
        where: { messageId_profileId_emoji: key },
        create: key,
        update: {},
      })
    return ok()
  }
  if (op === 'search' && target && text) {
    return ok(
      await db.message.findMany({
        where: {
          ...target,
          text: {
            contains: text.replace(/[\\%_]/g, '\\$&'),
            mode: 'insensitive',
          },
          ...(before ? { id: { lt: before } } : {}),
        },
        orderBy: { id: 'desc' },
        take: 25,
        select: {
          id: true,
          text: true,
          createdAt: true,
          sticker: true,
          author: { select: person },
        },
      }),
    )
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
              clientId: true,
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
  const details = { ...person, activity: true, activityUntil: true } as const
  const page = read()
  // On entry, use the page boundary. Later polls also include older messages
  // the reader has loaded, without walking through every unreacted message.
  async function readReactions() {
    if (!target) return []
    const from = firstId ?? (await page)[0]?.id
    if (!from) return []
    return db.reaction.findMany({
      where: { messageId: { gte: from }, message: target },
      select: { messageId: true, emoji: true, profileId: true },
    })
  }
  const [edges, rooms, ring, messages, profile, reactionRows] =
    await Promise.all([
      db.friendship.findMany({
        where: { OR: [{ senderId: me }, { receiverId: me }] },
        include: {
          sender: { select: details },
          receiver: { select: details },
          messages: latest,
        },
      }),
      db.server.findMany({
        where: { members: { some: { profileId: me } } },
        select: {
          ...person,
          inviteCode: true,
          topic: true,
          messages: latest,
          _count: { select: { members: true } },
        },
      }),
      db.call.findFirst({
        where: { callee: me, answer: null, expires: { gt: now } },
        select: { id: true, caller: true, video: true },
        orderBy: { expires: 'desc' },
      }),
      page,
      db.profile.findUnique({
        where: { id: me },
        select: { activity: true, activityUntil: true },
      }),
      readReactions(),
    ])
  const reactions = new Map<string, Reaction>()
  for (const r of reactionRows) {
    const key = r.messageId + ':' + r.emoji
    const entry = reactions.get(key) || {
      messageId: r.messageId,
      emoji: r.emoji,
      count: 0,
      mine: false,
    }
    entry.count++
    if (r.profileId === me) entry.mine = true
    reactions.set(key, entry)
  }
  function activity(
    p: { activity: string | null; activityUntil: Date | null } | null,
  ) {
    return p?.activityUntil && p.activityUntil > now
      ? { activity: p.activity, activityUntil: p.activityUntil }
      : { activity: null, activityUntil: null }
  }
  function preview(m?: { text: string; sticker: boolean; authorId: string }) {
    return m
      ? (m.authorId === me ? 'You · ' : '') +
          (m.sticker ? 'Sticker · ' : '') +
          m.text.slice(0, 90)
      : undefined
  }
  function identity({
    id,
    name,
    imageUrl,
  }: {
    id: string
    name: string
    imageUrl: string
  }) {
    return { id, name, imageUrl }
  }
  return ok({
    ...activity(profile),
    reactions: Array.from(reactions.values()),
    messages,
    ring,
    friends: edges
      .filter((e) => e.accepted)
      .map((e) => ({
        ...identity(e.senderId === me ? e.receiver : e.sender),
        ...activity(e.senderId === me ? e.receiver : e.sender),
        preview: preview(e.messages[0]),
        latest: e.messages[0]?.id,
        latestMine: e.messages[0]?.authorId === me,
      })),
    incoming: edges
      .filter((e) => !e.accepted && e.receiverId === me)
      .map((e) => identity(e.sender)),
    outgoing: edges
      .filter((e) => !e.accepted && e.senderId === me)
      .map((e) => identity(e.receiver)),
    communities: rooms.map(({ messages, _count, ...room }) => ({
      ...room,
      members: _count.members,
      preview: preview(messages[0]),
      community: true,
      latest: messages[0]?.id,
      latestMine: messages[0]?.authorId === me,
    })),
  })
}
