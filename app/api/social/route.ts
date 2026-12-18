import { currentProfile } from '@/lib/current-profile'
import { runAction } from '@/lib/actions'
import { NextResponse } from 'next/server'
export async function POST(req: Request) {
  if (!req.headers.get('content-type')?.startsWith('application/json'))
    return new NextResponse(null, { status: 415 })
  try {
    const me = await currentProfile()
    if (!me)
      return NextResponse.json({ error: 'Sign in again.' }, { status: 401 })
    return await runAction(me.id, await req.json())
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
