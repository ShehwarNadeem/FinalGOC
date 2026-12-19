import { Prisma } from '@prisma/client'
import { db } from './db'
import type { Snapshot, Thread, Person } from './social'

type Preview = {
  latest: number | null
  latestMine: boolean | null
  hint: string | null
  sticker: boolean
}
type Edge = Person &
  Preview & {
    accepted: boolean
    incoming: boolean
    seenAt?: string
    activity?: string
    activityUntil?: string
  }
type Inbox = Pick<Snapshot, 'activity' | 'ring' | 'removed' | 'reactions'> & {
  activityUntil: Date | null
  edges: Edge[]
  rooms: (Thread & Preview)[]
}

function snippet({ latest, latestMine, hint, sticker }: Preview) {
  if (!latest) return {}
  const preview = !hint
    ? 'Message deleted'
    : (latestMine ? 'You · ' : '') +
      (hint.startsWith('fz1:')
        ? 'Encrypted message'
        : (sticker ? 'Sticker · ' : '') + hint)
  return { latest, latestMine: !!latestMine, preview }
}

// The caller validates membership for the optional active conversation.
// Each sidebar row uses a single index seek, never a scan of its history.
export async function inbox(
  me: string,
  target: { communityId?: string; friendshipId?: string } | null,
  firstId?: number,
) {
  const scope = target?.communityId
    ? Prisma.sql`m."communityId"=${target.communityId}`
    : target?.friendshipId
      ? Prisma.sql`m."friendshipId"=${target.friendshipId}`
      : Prisma.sql`false`
  const bound = firstId ? Prisma.sql`m.id>=${firstId}` : Prisma.sql`true`
  const limit = firstId ? Prisma.empty : Prisma.sql`LIMIT 50`
  const preview = Prisma.sql`m.id AS latest,m."authorId"=${me} AS "latestMine",left(m.text,90) AS hint,m.sticker`
  const activity = Prisma.sql`CASE WHEN p."activityUntil">now() AT TIME ZONE 'UTC' THEN p.activity END AS activity,
    CASE WHEN p."activityUntil">now() AT TIME ZONE 'UTC' THEN p."activityUntil" AT TIME ZONE 'UTC' END AS "activityUntil"`
  const [result] = await db.$queryRaw<Inbox[]>`
    WITH visible AS (
      SELECT m.id,m.text='' AS deleted FROM "Message" m WHERE ${scope} AND ${bound} ORDER BY m.id DESC ${limit}
    )
    SELECT ${activity},
      (SELECT json_build_object('id',c.id,'caller',c.caller,'video',c.video)
        FROM "Call" c WHERE c.callee=${me} AND c.answer IS NULL AND c.expires>now() AT TIME ZONE 'UTC'
        ORDER BY c.expires DESC LIMIT 1) AS ring,
      COALESCE((SELECT json_agg(id) FROM visible WHERE deleted),'[]') AS removed,
      COALESCE((SELECT json_agg(r) FROM (
        SELECT "messageId",emoji,count(*) AS count,bool_or("profileId"=${me}) AS mine
        FROM "Reaction" JOIN visible ON visible.id="messageId" GROUP BY "messageId",emoji
      ) r),'[]') AS reactions,
      COALESCE((SELECT json_agg(e) FROM (
        SELECT p.id,p.name,p."imageUrl",p."seenAt" AT TIME ZONE 'UTC' AS "seenAt",${activity},
          f.accepted,f."receiverId"=${me} AS incoming,last.*
        FROM "Friendship" f JOIN "Profile" p ON p.id=CASE WHEN f."senderId"=${me} THEN f."receiverId" ELSE f."senderId" END
        LEFT JOIN LATERAL (SELECT ${preview} FROM "Message" m WHERE m."friendshipId"=f.id ORDER BY m.id DESC LIMIT 1) last ON TRUE
        WHERE f."senderId"=${me} OR f."receiverId"=${me}
      ) e),'[]') AS edges,
      COALESCE((SELECT json_agg(room) FROM (
        SELECT s.id,s.name,s."imageUrl",s."inviteCode",s.topic,last.*,
          (SELECT count(*) FROM "Member" WHERE "serverId"=s.id) AS members
        FROM "Member" member JOIN "Server" s ON s.id=member."serverId"
        LEFT JOIN LATERAL (SELECT ${preview} FROM "Message" m WHERE m."communityId"=s.id ORDER BY m.id DESC LIMIT 1) last ON TRUE
        WHERE member."profileId"=${me}
      ) room),'[]') AS rooms
    FROM "Profile" p WHERE p.id=${me}`
  const { edges, rooms, ...info } = result
  const identity = ({ id, name, imageUrl }: Person) => ({ id, name, imageUrl })
  return {
    ...info,
    activityUntil: info.activityUntil?.toISOString() ?? null,
    friends: edges
      .filter((e) => e.accepted)
      .map((e) => ({
        ...identity(e),
        seenAt: e.seenAt,
        activity: e.activity,
        activityUntil: e.activityUntil,
        ...snippet(e),
      })),
    incoming: edges.filter((e) => !e.accepted && e.incoming).map(identity),
    outgoing: edges.filter((e) => !e.accepted && !e.incoming).map(identity),
    communities: rooms.map((r) => ({
      ...identity(r),
      topic: r.topic,
      inviteCode: r.inviteCode,
      members: r.members,
      community: true,
      ...snippet(r),
    })),
  }
}
