import { auth, clerkClient } from '@clerk/nextjs'
import { db } from '@/lib/db'
import { z } from 'zod'
import { currentProfile } from '@/lib/current-profile'
import { runAction } from '@/lib/actions'
import { NextResponse } from 'next/server'
// Keep message writes and membership checks near the Singapore database.
export const preferredRegion = 'sin1'

async function resolveUsername(name: string) {
  const users = await clerkClient.users.getUserList({
    username: [name],
    limit: 1,
  })
  return users.find((u) => u.username?.toLowerCase() === name)?.id ?? null
}
const updateInput = z.object({
  peer: z.string().uuid().optional(),
  community: z.string().uuid().optional(),
  initial: z.boolean().optional(),
  after: z.number().int().nonnegative(),
})
export async function POST(req: Request) {
  if (!req.headers.get('content-type')?.startsWith('application/json'))
    return new NextResponse(null, { status: 415 })
  try {
    const body = await req.json()
    if (body?.op === 'updates') {
      const { userId } = auth()
      if (!userId) return new NextResponse(null, { status: 401 })
      const args = updateInput.safeParse(body)
      if (!args.success || !!args.data.community === !!args.data.peer)
        return new NextResponse(null, { status: 400 })
      const { peer, community, after } = args.data
      const scope = community
        ? {
            communityId: community,
            community: { members: { some: { profile: { userId } } } },
          }
        : {
            friendship: {
              accepted: true,
              OR: [
                { sender: { userId }, receiverId: peer },
                { receiver: { userId }, senderId: peer },
              ],
            },
          }
      return NextResponse.json(
        await db.message
          .findMany({
            where: { ...scope, id: { gt: after } },
            orderBy: { id: args.data.initial ? 'desc' : 'asc' },
            take: 50,
            select: {
              id: true,
              clientId: true,
              text: true,
              sticker: true,
              createdAt: true,
              author: { select: { name: true, id: true, imageUrl: true } },
            },
          })
          .then((rows) => (args.data.initial ? rows.reverse() : rows)),
      )
    }
    const me = await currentProfile()
    if (!me)
      return NextResponse.json({ error: 'Sign in again.' }, { status: 401 })
    return await runAction(me.id, body, resolveUsername, {
      id: me.id,
      name: me.name,
      imageUrl: me.imageUrl,
    })
  } catch (error) {
    console.error(
      'Social request failed',
      error instanceof Error ? error.name : 'invalid request',
    )
    return NextResponse.json(
      { error: 'Could not complete this request. Please try again.' },
      { status: 500 },
    )
  }
}
