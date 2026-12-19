import { auth, clerkClient } from '@clerk/nextjs'
import { readChat, submitChat } from '@/lib/chat-server'
import { z } from 'zod'
import { currentProfile } from '@/lib/current-profile'
import { input, runAction } from '@/lib/actions'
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
  directory: z.boolean().optional(),
  after: z.number().int().nonnegative().max(2147483647),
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
      const page = await readChat(
        userId,
        peer,
        community,
        !!args.data.initial,
        after,
      )
      if (!page) return new NextResponse(null, { status: 403 })
      return NextResponse.json(args.data.directory ? page : page.rows)
    }
    if (body?.op === 'send') {
      const { userId } = auth()
      if (!userId) return new NextResponse(null, { status: 401 })
      const parsed = input.safeParse(body)
      if (!parsed.success)
        return NextResponse.json(
          { error: 'Check your message.' },
          { status: 400 },
        )
      const { peer, community, clientId, text, attachment } = parsed.data
      if (!clientId || !text || !!peer === !!community)
        return new NextResponse(null, { status: 400 })
      const message = await submitChat(userId, {
        peer,
        community,
        clientId,
        text,
        attachment,
      })
      return message
        ? NextResponse.json(message)
        : NextResponse.json(
            { error: 'Device list changed. Retry with the latest app.' },
            { status: 409 },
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
