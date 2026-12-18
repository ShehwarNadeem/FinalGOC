export const stickers = ['Hello', 'Love', 'GG', 'LOL', 'Wow', 'Chill'] as const
export type Person = { id: string; name: string; imageUrl: string }
export type Thread = Person & {
  community?: boolean
  inviteCode?: string
  latest?: number
  latestMine?: boolean
}
export type ChatMessage = {
  id: number
  author: Person
  createdAt: string
  text: string
  sticker: boolean
}
export type Ring = { id: string; caller: string; video: boolean }
export type Snapshot = {
  friends: Thread[]
  incoming: Person[]
  outgoing: Person[]
  communities: Thread[]
  messages: ChatMessage[]
  ring: Ring | null
}
export async function api<T = void>(op: string, body: object = {}): Promise<T> {
  const res = await fetch('/api/social', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, ...body }),
  })
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json'))
    throw Error(
      (await res.json().catch(() => null))?.error ||
        'Connection interrupted. Please retry.',
    )
  return res.json()
}
