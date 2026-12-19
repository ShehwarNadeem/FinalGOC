import { deviceKey, validPacket, publish } from './events'
import { notifyDevices } from './push'
import { db } from './db'
import { topics, emojis, type Reaction } from './social'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { randomUUID } from 'crypto'

const input = z.object({
  op: z.string(),
  key: deviceKey.optional(),
  attachment: z
    .string()
    .max(2800000)
    .regex(/^[A-Za-z0-9+/]+=*$/)
    .optional(),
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
  text: z.string().trim().max(130000).optional(),
  sticker: z.boolean().optional(),
  sdp: z.string().startsWith('fz1:').max(180000).optional(),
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
  author?: { id: string; name: string; imageUrl: string },
) {
  const parsed = input.safeParse(data)
  if (!parsed.success) return fail('Check your details and try again.')
  const { op, peer, community, call, text, video, sdp, before } = parsed.data
  if ((peer && community) || (op !== 'send' && text && text.length > 2000))
    return fail()
  const now = new Date()
  if (op === 'register' && parsed.data.key) {
    const key = parsed.data.key
    const row = await db.device.upsert({
      where: { key },
      create: { key, profileId: me },
      update: {},
    })
    return row.profileId === me ? ok() : fail()
  }
  if (op === 'presence') {
    await db.profile.update({ where: { id: me }, data: { seenAt: now } })
    return ok()
  }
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
    const added = await db.friendship.createMany({
      data: [{ id, senderId: me, receiverId: other.id }],
      skipDuplicates: true,
    })
    if (added.count) {
      notifyDevices('request', me, other.id)
      return ok()
    }
    const row = await db.friendship.findUniqueOrThrow({ where: { id } })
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
    const joined = await db.member.createMany({
      data: [key],
      skipDuplicates: true,
    })
    if (joined.count) notifyDevices('joined', me, room.id)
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
      const session = await db.call.findFirst({
        where: { ...where, callee: me },
      })
      if (!session || !(await validPacket(me, sdp, session.caller)))
        return fail('Cannot verify call devices.')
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
    if (op === 'accept') {
      const accepted = await db.friendship.updateMany({
        where,
        data: { accepted: true },
      })
      if (accepted.count && peer) notifyDevices('accepted', me, peer)
    } else await db.friendship.deleteMany({ where })
    return ok()
  }
  if (op === 'dial' && peer && sdp) {
    if (!(await validPacket(me, sdp, peer)))
      return fail('Cannot verify call devices.')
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
  if (op === 'devices' && target)
    return ok(
      await db.device.findMany({
        where: community
          ? { profile: { members: { some: { serverId: community } } } }
          : { profileId: { in: [me, peer!] } },
      }),
    )
  if (op === 'typing' && target) {
    await publish(community || id, {
      event: 'typing',
      author: me,
      name: author?.name,
      active: !remove,
    })
    return ok()
  }
  if (op === 'download' && target && messageId) {
    const row = await db.message.findFirst({
      where: { ...target, id: messageId },
      select: { attachment: true },
    })
    return row?.attachment ? ok(row) : fail('File is no longer available.')
  }
  if (op === 'delete' && target && messageId) {
    const deleted = await db.message.updateMany({
      where: { ...target, id: messageId, authorId: me },
      data: { text: '', attachment: null, sticker: false },
    })
    if (!deleted.count) return fail('You can only delete your own messages.')
    await publish(community || id, { event: 'delete', id: messageId }).catch(
      () => {},
    )
    return ok()
  }
  if (op === 'send' && target && text) {
    const { clientId, attachment } = parsed.data
    if (!clientId || !(await validPacket(me, text, peer, community)))
      return fail('Device list changed. Retry with the latest app.')
    const create = {
      ...target,
      authorId: me,
      text,
      sticker: false,
      clientId,
      attachment,
    }
    const select = {
      id: true,
      createdAt: true,
      text: true,
      clientId: true,
      sticker: true,
      friendshipId: true,
      communityId: true,
    } as const
    let row
    try {
      row = await db.message.create({ data: create, select })
      notifyDevices(community ? 'community' : 'message', me, community || peer!)
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error
      row = await db.message.findUniqueOrThrow({
        where: { authorId_clientId: { authorId: me, clientId } },
        select,
      })
    }
    if (
      row.communityId !== (community ?? null) ||
      row.friendshipId !==
        ('friendshipId' in target ? target.friendshipId : null)
    )
      return fail()
    const message = {
      id: row.id,
      createdAt: row.createdAt,
      clientId: row.clientId,
      text: row.text,
      sticker: row.sticker,
    }
    await publish(
      community || id,
      author
        ? { event: 'message', message: { ...message, author } }
        : { event: 'refresh' },
    ).catch(() => {})
    return ok(message)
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
  const details = {
    ...person,
    seenAt: true,
    activity: true,
    activityUntil: true,
  } as const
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
    if (m?.text === '') return 'Message deleted'
    if (m?.text.startsWith('fz1:'))
      return (m.authorId === me ? 'You · ' : '') + 'Encrypted message'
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
    removed:
      target && firstId
        ? (
            await db.message.findMany({
              where: { ...target, text: '', id: { gte: firstId } },
              select: { id: true },
            })
          ).map((m) => m.id)
        : [],
    reactions: Array.from(reactions.values()),
    messages,
    ring,
    friends: edges
      .filter((e) => e.accepted)
      .map((e) => ({
        ...identity(e.senderId === me ? e.receiver : e.sender),
        seenAt: (e.senderId === me ? e.receiver : e.sender).seenAt,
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
